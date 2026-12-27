import type { AgentEvent, AgentRequest, CaseDocument, CaseFile, ClientEvent, DocType, GeneratedDoc } from "@/lib/types";
import type { RouteDecision } from "@/lib/rules/route";
import type { Reading } from "./read";
import { addDays, parseDate } from "@/lib/rules/dates";
import { maskAadhaar } from "@/lib/rules/mask";

export interface Upload {
  id: string;
  fileName: string;
  dataUrl: string;
  hint?: DocType;
  state: "waiting" | "read" | "failed";
  /** Started as soon as the photo arrives, so the agent does not wait twice. */
  reading?: Promise<Reading>;
}

/** Everything that lives for one request. Nothing outlives it. */
export interface Session {
  case: CaseFile;
  event: ClientEvent;
  upload?: Upload;
  /** Tools that finished in this request, in order. */
  ran: string[];
  /** Checks that must run again because facts or papers changed. */
  stale: { route: boolean; completeness: boolean; names: boolean; money: boolean; forms: boolean };
  changedDrafts: Set<string>;
  decision?: RouteDecision;
  /** Texts the reply may quote numbers and dates from. */
  evidence: string[];
  signal: AbortSignal;
  emit: (event: AgentEvent) => void;
}

/** `english` is the family's message in English, when they wrote in another language. */
export function startSession(request: AgentRequest, emit: Session["emit"], signal: AbortSignal, english?: string): Session {
  const session: Session = {
    case: structuredClone(request.case),
    event: request.event,
    ran: [],
    stale: { route: false, completeness: false, names: false, money: false, forms: false },
    changedDrafts: new Set(),
    evidence: [],
    signal,
    emit,
  };
  applyEvent(session, english);
  return session;
}

/** The part of an event that is a human decision, never the model's. */
function applyEvent(s: Session, english?: string): void {
  const { event, case: c } = s;
  switch (event.type) {
    case "message": {
      const text = maskAadhaar(event.text);
      s.event = { type: "message", text };
      c.history.push({ role: "family", text, ...(english && { en: maskAadhaar(english) }), at: c.now });
      s.evidence.push(text, english ?? "");
      break;
    }
    case "document":
      s.upload = {
        id: `doc_${Math.random().toString(36).slice(2, 8)}`,
        fileName: event.fileName,
        dataUrl: event.dataUrl,
        hint: event.hint,
        state: "waiting",
      };
      break;
    case "approve":
      c.drafts = c.drafts.map((d) => (event.draftIds.includes(d.id) ? { ...d, approved: true } : d));
      break;
    case "mark_submitted":
      c.submittedAt = parseDate(event.date) ?? c.now;
      break;
    case "fast_forward":
      c.now = addDays(c.now, event.days);
      break;
  }
}

/** One current paper per type. Bills and unnamed papers can be many. */
export function putDocument(s: Session, doc: CaseDocument): void {
  const many: DocType[] = ["hospital_bill", "other"];
  s.case.documents = [
    ...s.case.documents.filter((d) => many.includes(doc.type) || d.type !== doc.type),
    doc,
  ];
  dropDraft(s, `request_${doc.type}`);
  s.stale = { ...s.stale, completeness: true, names: true, forms: s.case.drafts.some((d) => d.kind === "claim_form") };
}

/** Saves a draft. A changed text loses its old approval. */
export function putDraft(s: Session, draft: Omit<GeneratedDoc, "approved">): void {
  const old = s.case.drafts.find((d) => d.id === draft.id);
  if (old && old.body === draft.body && old.title === draft.title) return;
  const next: GeneratedDoc = { ...draft, approved: false };
  s.case.drafts = old ? s.case.drafts.map((d) => (d.id === draft.id ? next : d)) : [...s.case.drafts, next];
  s.changedDrafts.add(draft.id);
}

export function dropDraft(s: Session, id: string): void {
  s.case.drafts = s.case.drafts.filter((d) => d.id !== id);
  s.changedDrafts.delete(id);
}

export function putIssues(s: Session, prefixes: string[], issues: CaseFile["issues"]): void {
  s.case.issues = [...issues, ...s.case.issues.filter((i) => !prefixes.some((p) => i.id.startsWith(p)))].sort(
    (a, b) => Number(a.severity === "warning") - Number(b.severity === "warning"),
  );
}
