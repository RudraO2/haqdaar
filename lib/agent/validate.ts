import type {
  AgentRequest, CaseDocument, CaseFacts, CaseFile, ChatTurn, ClientEvent, Clock, GeneratedDoc, Issue, Money,
} from "@/lib/types";
import { LANGUAGES } from "@/lib/languages";
import { parseDate } from "@/lib/rules/dates";
import { maskAadhaar } from "@/lib/rules/mask";
import { DOC_TYPES } from "@/lib/rules/text";

/** The case file comes from the browser, so every field is checked and cut to size. */
export class BadRequest extends Error {}

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const list = (v: unknown, max: number): Raw[] => (Array.isArray(v) ? v.filter(isObject).slice(0, max) : []);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.find((o) => o === v) ?? fallback;
const amount = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(v, 1e9)) : 0);

function facts(raw: unknown): CaseFacts {
  if (!isObject(raw)) return {};
  const out: CaseFacts = {};
  for (const key of ["victimName", "claimantName", "relation", "accidentPlace", "district", "state", "bankAccountName", "firNumber", "vehicleNumber"] as const) {
    const value = maskAadhaar(text(raw[key], 160)).trim();
    if (value) out[key] = value;
  }
  const date = parseDate(raw.accidentDate);
  if (date) out.accidentDate = date;
  if (raw.severity === "death" || raw.severity === "grievous") out.severity = raw.severity;
  if (typeof raw.vehicleKnown === "boolean") out.vehicleKnown = raw.vehicleKnown;
  if (typeof raw.hospitalised === "boolean") out.hospitalised = raw.hospitalised;
  if (typeof raw.hoursSinceAccident === "number") out.hoursSinceAccident = amount(raw.hoursSinceAccident);
  if (typeof raw.treatmentCostPaidByScheme === "number") out.treatmentCostPaidByScheme = amount(raw.treatmentCostPaidByScheme);
  return out;
}

function caseFile(raw: unknown): CaseFile {
  if (!isObject(raw)) throw new BadRequest("case is missing");
  const money: Money | undefined = isObject(raw.money)
    ? { gross: amount(raw.money.gross), deduction: amount(raw.money.deduction), net: amount(raw.money.net), explanation: text(raw.money.explanation, 800) }
    : undefined;
  const earlierRaw = isObject(raw.earlierClaim) ? raw.earlierClaim : undefined;
  const earlier = parseDate(earlierRaw?.submittedAt);
  return {
    id: text(raw.id, 40) || "case",
    language: oneOf(raw.language, LANGUAGES.map((l) => l.code), "en-IN"),
    route: oneOf(raw.route, ["unknown", "hit_and_run", "mact"], "unknown"),
    facts: facts(raw.facts),
    documents: list(raw.documents, 20).map((d): CaseDocument => ({
      id: text(d.id, 40),
      type: oneOf(d.type, DOC_TYPES, "other"),
      fileName: text(d.fileName, 120),
      fields: Object.fromEntries(
        Object.entries(isObject(d.fields) ? d.fields : {}).slice(0, 20).map(([k, v]) => [k.slice(0, 40), maskAadhaar(text(v, 300))]),
      ),
      addedAt: text(d.addedAt, 40),
    })),
    issues: list(raw.issues, 40).map((i): Issue => ({
      id: text(i.id, 60), severity: oneOf(i.severity, ["blocker", "warning"], "warning"), title: text(i.title, 300), fix: text(i.fix, 600),
    })),
    clocks: list(raw.clocks, 12).flatMap((k): Clock[] => {
      const dueAt = parseDate(k.dueAt);
      return dueAt
        ? [{ id: text(k.id, 40), title: text(k.title, 160), owner: text(k.owner, 160), dueAt, status: oneOf(k.status, ["running", "met", "overdue"], "running"), basis: text(k.basis, 300) }]
        : [];
    }),
    drafts: list(raw.drafts, 20).map((d): GeneratedDoc => ({
      id: text(d.id, 60),
      kind: oneOf(d.kind, ["claim_form", "undertaking", "cover_letter", "checklist", "escalation"], "checklist"),
      title: text(d.title, 200),
      body: text(d.body, 12_000),
      approved: d.approved === true,
    })),
    money,
    history: list(raw.history, 200).slice(-40).map((h): ChatTurn => ({
      role: oneOf(h.role, ["family", "agent"], "family"),
      text: maskAadhaar(text(h.text, 2_000)),
      ...(typeof h.en === "string" && { en: maskAadhaar(text(h.en, 2_000)) }),
      at: text(h.at, 40),
    })),
    now: parseDate(raw.now) ?? new Date().toISOString().slice(0, 10),
    submittedAt: parseDate(raw.submittedAt),
    ...(earlier && { earlierClaim: { route: oneOf(earlierRaw?.route, ["unknown", "hit_and_run", "mact"], "unknown"), submittedAt: earlier } }),
  };
}

const IMAGE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+=*$/;

function clientEvent(raw: unknown): ClientEvent {
  if (!isObject(raw)) throw new BadRequest("event is missing");
  switch (raw.type) {
    case "message": {
      const message = text(raw.text, 4_000).trim();
      if (!message) throw new BadRequest("The message is empty");
      return { type: "message", text: message };
    }
    case "document": {
      if (typeof raw.dataUrl !== "string" || !IMAGE.test(raw.dataUrl)) throw new BadRequest("Send a PNG, JPEG or WebP photo");
      return {
        type: "document",
        fileName: text(raw.fileName, 120) || "photo",
        dataUrl: raw.dataUrl,
        hint: DOC_TYPES.find((d) => d === raw.hint),
      };
    }
    case "approve": {
      const draftIds = Array.isArray(raw.draftIds) ? raw.draftIds.filter((d): d is string => typeof d === "string").slice(0, 20) : [];
      if (!draftIds.length) throw new BadRequest("No drafts were chosen");
      return { type: "approve", draftIds };
    }
    case "mark_submitted": {
      const date = parseDate(raw.date);
      if (!date) throw new BadRequest("The date is not valid");
      return { type: "mark_submitted", date };
    }
    case "fast_forward": {
      const days = Number(raw.days);
      if (!Number.isInteger(days) || days < 1 || days > 730) throw new BadRequest("Days must be between 1 and 730");
      return { type: "fast_forward", days };
    }
    default:
      throw new BadRequest("Unknown event");
  }
}

export function parseRequest(body: unknown): AgentRequest {
  if (!isObject(body)) throw new BadRequest("Send a JSON object");
  return { case: caseFile(body.case), event: clientEvent(body.event) };
}
