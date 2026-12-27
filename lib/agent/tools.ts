import type { CaseFacts, DocType, Lang, Severity } from "@/lib/types";
import { completenessIssues, howToGet, missingDocuments, missingFacts, nameIssues, requirements } from "@/lib/rules/checklist";
import { checkClocks, familyClocks, finishClock, officeClocks } from "@/lib/rules/clocks";
import { daysBetween, formatDate, parseDate } from "@/lib/rules/dates";
import { escalationLetter, formDrafts, requestLetter, samePersonDeclaration } from "@/lib/rules/drafts";
import { maskAadhaar } from "@/lib/rules/mask";
import { computePayable } from "@/lib/rules/money";
import { findNameConflicts, namesSeen, nameWords } from "@/lib/rules/names";
import { decideRoute } from "@/lib/rules/route";
import { DOC_TYPES, docName, rupees, t } from "@/lib/rules/text";
import { readUpload, summarise } from "./read";
import { lookUpRule, RULE_TOPICS, type RuleTopic } from "./rulebook";
import type { ToolSpec } from "./sarvam";
import { dropDraft, putDocument, putDraft, putIssues, type Session } from "./session";

export interface ToolResult {
  ok: boolean;
  /** Short line for the family's screen. */
  detail: string;
  /** What the model gets back. */
  data: unknown;
}

type Args = Record<string, unknown>;

interface Tool {
  description: string;
  parameters: Record<string, unknown>;
  label: (lang: Lang) => string;
  run: (s: Session, args: Args) => ToolResult | Promise<ToolResult>;
}

const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const NONE = object({});

const refuse = (detail: string, reason: string): ToolResult => ({ ok: false, detail, data: { error: reason } });

const str = (value: unknown, max = 120): string | undefined => {
  if (typeof value !== "string") return undefined;
  const text = maskAadhaar(value.replace(/\s+/g, " ").trim()).slice(0, max);
  return text && !/^(unknown|null|none|n\/a|not (given|stated|known))$/i.test(text) ? text : undefined;
};

/** A name must come from the family's words or from a paper, not from the model. */
function isGrounded(s: Session, name: string): boolean {
  const said = s.case.history.filter((h) => h.role === "family").map((h) => h.text);
  const read = s.case.documents.flatMap((d) => Object.values(d.fields));
  const known = new Set(nameWords([...said, ...read, ...Object.values(s.case.facts).map(String)].join(" ")));
  return nameWords(name).every((word) => known.has(word));
}

const FACT_LABELS: Partial<Record<keyof CaseFacts, [string, string]>> = {
  victimName: ["victim", "पीड़ित"],
  claimantName: ["claimant", "दावेदार"],
  accidentDate: ["date", "तारीख"],
  accidentPlace: ["place", "जगह"],
  vehicleKnown: ["vehicle identified", "गाड़ी की पहचान"],
  severity: ["injury", "चोट"],
};

function recordFacts(s: Session, args: Args): ToolResult {
  const { facts, language: lang, now } = s.case;
  const next: CaseFacts = {};
  const rejected: string[] = [];

  for (const key of ["victimName", "claimantName", "bankAccountName"] as const) {
    const name = str(args[key], 80);
    if (!name) continue;
    if (isGrounded(s, name)) next[key] = name;
    else rejected.push(`${key}: this name was not said by the family or read on a paper`);
  }
  for (const key of ["relation", "accidentPlace", "district", "state", "firNumber"] as const) {
    const value = str(args[key]);
    if (value) next[key] = value;
  }
  if (next.relation && /^(self|myself|own|victim|स्वयं|खुद)$/i.test(next.relation)) next.relation = "self";

  if (args.accidentDate !== undefined) {
    const date = parseDate(args.accidentDate);
    if (!date) rejected.push("accidentDate: use YYYY-MM-DD");
    else if (daysBetween(date, now) < 0) rejected.push("accidentDate: this date is in the future, ask the family");
    else next.accidentDate = date;
  }
  if (args.severity === "death" || args.severity === "grievous") next.severity = args.severity as Severity;
  for (const key of ["vehicleKnown", "hospitalised"] as const) {
    if (typeof args[key] === "boolean") next[key] = args[key];
  }
  if (typeof args.hoursSinceAccident === "number" && args.hoursSinceAccident >= 0 && args.hoursSinceAccident < 24 * 365 * 5) {
    next.hoursSinceAccident = Math.round(args.hoursSinceAccident);
  }

  const changed = (Object.keys(next) as (keyof CaseFacts)[]).filter((key) => facts[key] !== next[key]);
  if (!changed.length) {
    return { ok: rejected.length === 0, detail: t(lang, "Nothing new to save", "कुछ नया नहीं"), data: { saved: [], rejected, facts } };
  }
  Object.assign(facts, next);
  if (changed.some((k) => ["vehicleKnown", "severity", "accidentDate", "hospitalised", "hoursSinceAccident"].includes(k))) {
    s.stale.route = true;
    s.stale.money = true;
  }
  s.stale.completeness = true;
  if (changed.some((k) => k === "victimName" || k === "claimantName")) s.stale.names = s.case.documents.length > 0;
  if (s.case.drafts.length) s.stale.forms = true;

  const shown = changed.flatMap((key) => {
    const label = FACT_LABELS[key];
    if (!label) return [];
    const value = facts[key];
    const text =
      typeof value === "boolean" ? t(lang, value ? "yes" : "no", value ? "हाँ" : "नहीं")
      : key === "accidentDate" ? formatDate(String(value), lang)
      : key === "severity" ? t(lang, value === "death" ? "death" : "grievous injury", value === "death" ? "मृत्यु" : "गंभीर चोट")
      : String(value);
    return [`${t(lang, ...label)}: ${text}`];
  });
  return {
    ok: true,
    detail: shown.join(", ") || t(lang, "Saved", "सहेजा गया"),
    data: { saved: changed, rejected, facts, still_missing: missingFacts(facts, "en-IN").map((f) => f.key) },
  };
}

function runRoute(s: Session): ToolResult {
  const { case: c } = s;
  const decision = decideRoute(c.facts, c.now, c.language);
  s.decision = decision;
  s.stale.route = false;
  if (c.route !== decision.route) {
    c.route = decision.route;
    s.stale.completeness = true;
    s.stale.money = true;
    for (const id of ["form_i", "form_iv", "petition", "cover_letter", "checklist"]) dropDraft(s, id);
    s.stale.forms = false;
  }
  if (!c.submittedAt) {
    c.clocks = familyClocks(c.route, c.facts, c.now, c.language);
  }
  const { reason, cashless, needs, timeNote } = decision;
  if (decision.route === "unknown") {
    return { ok: true, detail: t(c.language, "One more fact is needed", "एक और जानकारी चाहिए"), data: { route: "unknown", reason, ask_family: needs, cashless } };
  }
  return {
    ok: true,
    detail:
      decision.route === "hit_and_run"
        ? t(c.language, "Hit-and-run scheme, through the SDO or Tehsildar", "हिट एंड रन योजना, एसडीओ या तहसीलदार के ज़रिए")
        : t(c.language, "Motor Accident Claims Tribunal", "मोटर दुर्घटना दावा अधिकरण"),
    data: { route: decision.route, reason, cashless, time_limit: timeNote, ask_family: needs },
  };
}

async function readDocument(s: Session, args: Args): Promise<ToolResult> {
  const { case: c, upload } = s;
  const lang = c.language;
  if (!upload || (args.document_id && args.document_id !== upload.id)) {
    return refuse(t(lang, "No new photo to read", "पढ़ने के लिए कोई नई फोटो नहीं"), "There is no unread upload with this id. Papers already read are in the case file.");
  }
  if (upload.state === "read") return { ok: true, detail: t(lang, "Already read", "पहले ही पढ़ा गया"), data: { note: "already read, see the case file" } };

  let reading;
  try {
    reading = await (upload.reading ?? readUpload(s, upload));
  } catch {
    upload.state = "failed";
    return refuse(t(lang, "The photo could not be read just now", "फोटो अभी पढ़ी नहीं जा सकी"), "The reader did not answer. Ask the family to send the photo again.");
  }
  if (!reading.legible) {
    upload.state = "failed";
    return refuse(t(lang, "The photo is not clear enough", "फोटो साफ नहीं है"), "Not legible. Ask for a new photo in daylight, flat, with all four corners visible.");
  }

  upload.state = "read";
  const doc = { id: upload.id, type: reading.type, fileName: upload.fileName, fields: reading.fields, addedAt: c.now };
  putDocument(s, doc);
  const notes = mergeFromPaper(s, reading.type, reading.fields);
  if (upload.hint && upload.hint !== reading.type) {
    notes.push(`The family called it "${docName(upload.hint, "en-IN")}" but it is a ${docName(reading.type, "en-IN")}.`);
  }
  if (reading.source === "sample") notes.push("The live reader was unavailable, so the saved reading of this sample page was used.");
  const line = summarise(doc, lang);
  return {
    ok: true,
    detail: `${docName(reading.type, lang)}: ${line}${reading.source === "sample" ? t(lang, " (saved sample reading)", " (सहेजी गई नमूना जानकारी)") : ""}`,
    data: { document_type: reading.type, fields: reading.fields, notes },
  };
}

/** Facts a paper proves. The family's own words are kept, and a clash is reported. */
function mergeFromPaper(s: Session, type: DocType, fields: Record<string, string>): string[] {
  const { facts } = s.case;
  const notes: string[] = [];
  const fill = (key: "victimName" | "claimantName" | "accidentPlace" | "district" | "state" | "firNumber" | "bankAccountName", value?: string) => {
    if (value && !facts[key]) facts[key] = value;
  };
  if (type === "fir") {
    fill("firNumber", fields.firNumber);
    fill("victimName", fields.victimName);
    fill("accidentPlace", fields.accidentPlace);
    fill("district", fields.district);
    fill("state", fields.state);
    const date = parseDate(fields.accidentDate);
    if (date && !facts.accidentDate) {
      facts.accidentDate = date;
      s.stale.route = true;
    } else if (date && facts.accidentDate !== date) {
      notes.push(`The FIR gives the accident date ${date}, the family said ${facts.accidentDate}. Offices go by the FIR. Tell the family.`);
    }
    if (fields.vehicleNumber && facts.vehicleKnown !== true) {
      notes.push(`The FIR names a vehicle: ${fields.vehicleNumber}. Record vehicleKnown true and decide the route again.`);
    }
  }
  if (type === "death_certificate" && facts.severity !== "death") {
    facts.severity = "death";
    s.stale.route = true;
    s.stale.money = true;
  }
  if (type === "victim_id") fill("victimName", fields.name);
  if (type === "claimant_id") fill("claimantName", fields.name);
  if (type === "bank_passbook") facts.bankAccountName = fields.accountHolder ?? facts.bankAccountName;
  return notes;
}

function runCompleteness(s: Session): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  if (c.route === "unknown" || !c.facts.severity) {
    return refuse(t(lang, "The route is not decided yet", "रास्ता अभी तय नहीं है"), "Decide the route first. It needs vehicleKnown and severity.");
  }
  const issues = completenessIssues(c.route, c.facts, c.documents, lang);
  putIssues(s, ["missing:", "fact:"], issues);
  s.stale.completeness = false;
  const need = requirements(c.route, c.facts).filter((r) => r.required);
  const missing = missingDocuments(c.route, c.facts, c.documents);
  return {
    ok: true,
    detail: missing.length
      ? t(lang, `${need.length - missing.length} of ${need.length} papers in. Missing: ${missing.map((m) => docName(m, lang)).join(", ")}`, `${need.length} में से ${need.length - missing.length} कागज़ मिले। बाकी: ${missing.map((m) => docName(m, lang)).join(", ")}`)
      : t(lang, `All ${need.length} papers are in`, `सभी ${need.length} कागज़ मिल गए`),
    data: {
      papers_needed: need.length,
      papers_in: need.length - missing.length,
      missing: missing.map((m) => ({ document_type: m, name: docName(m, lang), how_to_get: howToGet(m, lang) })),
      missing_facts: missingFacts(c.facts, lang).map((f) => f.label),
    },
  };
}

function runNames(s: Session): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  const issues = nameIssues(c.facts, c.documents, lang);
  putIssues(s, ["name:"], issues);
  s.stale.names = false;
  const conflicts = findNameConflicts(c.facts, c.documents);
  if (!conflicts.length) dropDraft(s, "same_person");
  const papers = namesSeen(c.facts, c.documents).filter((n) => n.where !== "family").length;
  return {
    ok: true,
    detail: conflicts.length
      ? conflicts.map((x) => `"${x.reference.name}" ≠ "${x.other.name}" (${docName(x.other.where as DocType, lang)})`).join("; ")
      : t(lang, `Names agree on ${papers} paper(s)`, `${papers} कागज़ों पर नाम एक जैसे हैं`),
    data: {
      conflicts: conflicts.map((x) => ({
        person: x.person,
        kind: x.verdict,
        name_on_id: x.reference.name,
        other_name: x.other.name,
        other_document: docName(x.other.where as DocType, lang),
      })),
      papers_compared: papers,
    },
  };
}

function runMoney(s: Session): ToolResult {
  const { case: c } = s;
  const money = computePayable(c.route, c.facts, c.language);
  if (!money) return refuse(t(c.language, "The route is not decided yet", "रास्ता अभी तय नहीं है"), "Needs a decided route and the severity.");
  c.money = money;
  s.stale.money = false;
  return {
    ok: true,
    detail: rupees(money.net),
    data: { amount: rupees(money.net), explanation: money.explanation },
  };
}

function runForms(s: Session): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  if (c.route === "unknown" || !c.facts.severity) return refuse(t(lang, "The route is not decided yet", "रास्ता अभी तय नहीं है"), "Decide the route first.");
  if (!c.documents.some((d) => d.type === "fir")) {
    return refuse(t(lang, "Waiting for the FIR", "एफआईआर का इंतज़ार"), "Too early. The forms need the FIR details. Ask for the FIR copy first.");
  }
  const drafts = formDrafts(c);
  drafts.forEach((d) => putDraft(s, d));
  s.stale.forms = false;
  const blanks = drafts[0].body.split("____________").length - 1;
  return {
    ok: true,
    detail: drafts.map((d) => d.title).join(", "),
    data: {
      drafts: drafts.map((d) => d.title),
      blanks_left_for_the_family: blanks,
      still_missing: missingDocuments(c.route, c.facts, c.documents).map((m) => docName(m, lang)),
      note: "Drafts need the family's approval. Nothing is filed.",
    },
  };
}

function runRequestLetter(s: Session, args: Args): ToolResult {
  const { case: c } = s;
  const type = DOC_TYPES.find((d) => d === args.document_type);
  const missing = missingDocuments(c.route, c.facts, c.documents);
  if (!type || !missing.includes(type)) {
    return refuse(t(c.language, "This paper is not missing", "यह कागज़ छूटा नहीं है"), `Missing papers are: ${missing.join(", ") || "none"}.`);
  }
  const draft = requestLetter(c, type);
  putDraft(s, draft);
  return { ok: true, detail: draft.title, data: { draft: draft.title, addressed_to: draft.body.split("\n")[1], note: "Needs approval. The family hands it in." } };
}

function runDeclaration(s: Session): ToolResult {
  const draft = samePersonDeclaration(s.case);
  if (!draft) return refuse(t(s.case.language, "The names already agree", "नाम पहले से एक जैसे हैं"), "No name conflict was found.");
  putDraft(s, draft);
  return { ok: true, detail: draft.title, data: { draft: draft.title, note: "Must be signed before a notary. Needs approval." } };
}

function runStartClocks(s: Session): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  if (!c.submittedAt) {
    return refuse(t(lang, "Not submitted yet", "अभी जमा नहीं हुआ"), "The clocks start on the date the family says they handed in the claim. They have not said so.");
  }
  const office = officeClocks(c.route, c.submittedAt, lang);
  if (!office.length) return refuse(t(lang, "The route is not decided yet", "रास्ता अभी तय नहीं है"), "Decide the route first.");
  const family = c.clocks.filter((k) => !office.some((o) => o.id === k.id)).map((k) => (k.id === "file_petition" ? { ...k, status: "met" as const } : k));
  c.clocks = checkClocks([...family, ...office], c.now);
  return {
    ok: true,
    detail: office.map((k) => `${k.title}: ${formatDate(k.dueAt, lang)}`).join(", "),
    data: { submitted_on: formatDate(c.submittedAt, lang), clocks: office.map((k) => ({ clock_id: k.id, title: k.title, owner: k.owner, due: formatDate(k.dueAt, lang) })) },
  };
}

function runCheckClocks(s: Session): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  if (!c.clocks.length) return refuse(t(lang, "No clocks are running", "कोई समय सीमा चालू नहीं है"), "No clocks yet.");
  c.clocks = checkClocks(c.clocks, c.now);
  const overdue = c.clocks.filter((k) => k.status === "overdue");
  const next = c.clocks.find((k) => k.status === "running");
  return {
    ok: true,
    detail: overdue.length
      ? overdue.map((k) => t(lang, `${k.title} is ${daysBetween(k.dueAt, c.now)} days late`, `${k.title} में ${daysBetween(k.dueAt, c.now)} दिन की देरी`)).join(", ")
      : next
        ? t(lang, `On time. Next: ${next.title}, ${formatDate(next.dueAt, lang)}`, `समय पर। अगला: ${next.title}, ${formatDate(next.dueAt, lang)}`)
        : t(lang, "All steps are finished", "सभी चरण पूरे हुए"),
    data: {
      today: formatDate(c.now, lang),
      overdue: overdue.map((k) => ({ clock_id: k.id, title: k.title, owner: k.owner, was_due: formatDate(k.dueAt, lang), days_late: daysBetween(k.dueAt, c.now) })),
      next: next && { title: next.title, owner: next.owner, due: formatDate(next.dueAt, lang), days_left: daysBetween(c.now, next.dueAt) },
    },
  };
}

function runProgress(s: Session, args: Args): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  const clock = c.clocks.find((k) => k.id === args.clock_id);
  const date = parseDate(args.date) ?? c.now;
  if (!clock) return refuse(t(lang, "This step was not found", "यह चरण नहीं मिला"), `Known clock ids: ${c.clocks.map((k) => k.id).join(", ") || "none"}.`);
  c.clocks = checkClocks(finishClock(c.clocks, clock.id, date), c.now);
  dropDraft(s, `escalation_${clock.id}`);
  const next = c.clocks.find((k) => k.status !== "met");
  return {
    ok: true,
    detail: t(lang, `${clock.title}: done on ${formatDate(date, lang)}`, `${clock.title}: ${formatDate(date, lang)} को पूरा`),
    data: { finished: clock.title, next: next && { title: next.title, owner: next.owner, due: formatDate(next.dueAt, lang) } },
  };
}

function runEscalation(s: Session, args: Args): ToolResult {
  const { case: c } = s;
  const lang = c.language;
  const overdue = c.clocks.filter((k) => k.status === "overdue" && k.id !== "file_petition");
  const clock = overdue.find((k) => k.id === args.clock_id) ?? (overdue.length === 1 ? overdue[0] : undefined);
  if (!clock) {
    return refuse(t(lang, "No office is late", "कोई कार्यालय देर से नहीं है"), `Only an overdue office step can be escalated. Overdue now: ${overdue.map((k) => k.id).join(", ") || "none"}.`);
  }
  const draft = escalationLetter(c, clock);
  putDraft(s, draft);
  return { ok: true, detail: draft.title, data: { draft: draft.title, addressed_to: draft.body.split("\n")[1], days_late: daysBetween(clock.dueAt, c.now), note: "Needs approval. The family sends it." } };
}

function runRule(s: Session, args: Args): ToolResult {
  const topic = RULE_TOPICS.find((r) => r === args.topic) as RuleTopic | undefined;
  if (!topic) return refuse(t(s.case.language, "No verified rule on this", "इस पर कोई जाँचा हुआ नियम नहीं"), "No verified rule. Tell the family to confirm with the office.");
  const rule = lookUpRule(topic, s.case.language);
  return { ok: true, detail: rule.source, data: { ...rule, say: rule.confirm ? "Tell the family to confirm this with the office." : undefined } };
}

const text = (description: string) => ({ type: "string", description });

export const TOOLS: Record<string, Tool> = {
  record_facts: {
    description:
      "Save facts the family stated or a paper proves. Pass only what was actually said. Copy names in the script the family used. vehicleKnown is true only when the vehicle or its number has been identified. It is false when the vehicle fled and nobody noted it.",
    parameters: object({
      victimName: text("Person who was hurt or died"),
      claimantName: text("Person who is claiming, usually the one writing"),
      relation: text("What the claimant is to the victim, for example wife, son, father. Use self when the injured person claims."),
      accidentDate: text("YYYY-MM-DD. Work out words like yesterday from today's date in the case file."),
      accidentPlace: text("Road, town or landmark"),
      district: text("District, only if the family said it"),
      state: text("State, only if the family said it"),
      severity: { type: "string", enum: ["death", "grievous"], description: "grievous covers fractures and other serious injury" },
      vehicleKnown: { type: "boolean" },
      hospitalised: { type: "boolean" },
      hoursSinceAccident: { type: "number", description: "Only for very recent accidents" },
      firNumber: text("FIR number"),
    }),
    label: (l) => t(l, "Writing down what you told me", "आपकी बताई बातें लिख रहा हूँ"),
    run: recordFacts,
  },
  decide_route: {
    description: "Decide the legal route (hit-and-run scheme or claims tribunal), check cashless treatment under PM RAHAT, and find time limits. Call it after facts are saved, and again whenever the vehicle, injury or date changes.",
    parameters: NONE,
    label: (l) => t(l, "Choosing the right legal route", "सही कानूनी रास्ता चुन रहा हूँ"),
    run: runRoute,
  },
  read_document: {
    description: "Read an uploaded photo and add it to the case file. Needed once for every new upload.",
    parameters: object({ document_id: text("Id from the upload notice") }, ["document_id"]),
    label: (l) => t(l, "Reading the photo", "फोटो पढ़ रहा हूँ"),
    run: readDocument,
  },
  check_completeness: {
    description: "List which papers and facts the claim still needs, and how to get each one. Call it after the route is decided and after every new paper.",
    parameters: NONE,
    label: (l) => t(l, "Checking which papers are missing", "देख रहा हूँ कौन से कागज़ बाकी हैं"),
    run: runCompleteness,
  },
  compare_names: {
    description: "Compare the victim's and claimant's names across all papers. Call it after every new paper that carries a name.",
    parameters: NONE,
    label: (l) => t(l, "Comparing names across papers", "कागज़ों पर नाम मिला रहा हूँ"),
    run: runNames,
  },
  compute_payable: {
    description: "Work out the amount the law fixes for this case. The only source for any rupee amount.",
    parameters: NONE,
    label: (l) => t(l, "Working out the amount", "राशि निकाल रहा हूँ"),
    run: runMoney,
  },
  draft_forms: {
    description: "Fill the claim forms, cover letter and checklist from the case file. Call it when the FIR, both IDs and the passbook are in, even if another paper is still missing. Call it again when a new paper arrives after drafting.",
    parameters: NONE,
    label: (l) => t(l, "Filling in the claim forms", "दावे के फॉर्म भर रहा हूँ"),
    run: runForms,
  },
  request_missing_document: {
    description: "Write a letter asking the police or hospital for one missing paper.",
    parameters: object({ document_type: { type: "string", enum: ["fir", "post_mortem", "death_certificate", "injury_report", "discharge_summary", "hospital_bill"] } }, ["document_type"]),
    label: (l) => t(l, "Writing a request for the missing paper", "छूटे हुए कागज़ के लिए पत्र लिख रहा हूँ"),
    run: runRequestLetter,
  },
  draft_name_declaration: {
    description: "Prepare a same-person declaration when compare_names found a conflict.",
    parameters: NONE,
    label: (l) => t(l, "Preparing a declaration for the name mismatch", "नाम के अंतर के लिए घोषणा पत्र बना रहा हूँ"),
    run: runDeclaration,
  },
  start_clocks: {
    description: "Start the statutory clocks. Only works after the family says the claim was handed in.",
    parameters: NONE,
    label: (l) => t(l, "Starting the legal clocks", "कानूनी समय सीमा गिनना शुरू कर रहा हूँ"),
    run: runStartClocks,
  },
  check_clocks: {
    description: "Compare every clock with today's date and find offices that are late.",
    parameters: NONE,
    label: (l) => t(l, "Checking if any office is late", "देख रहा हूँ कोई कार्यालय देर तो नहीं कर रहा"),
    run: runCheckClocks,
  },
  record_progress: {
    description: "Mark an office step as finished because the family said so, for example the enquiry report was sent. Restarts the next clock from that date.",
    parameters: object({ clock_id: { type: "string", enum: ["enquiry", "sanction", "payment", "file_petition", "tribunal_follow_up"] }, date: text("YYYY-MM-DD") }, ["clock_id"]),
    label: (l) => t(l, "Updating the progress of your claim", "दावे की प्रगति दर्ज कर रहा हूँ"),
    run: runProgress,
  },
  draft_escalation: {
    description: "Write a reminder letter for an office step that check_clocks found overdue.",
    parameters: object({ clock_id: { type: "string", enum: ["enquiry", "sanction", "payment", "tribunal_follow_up"] } }, ["clock_id"]),
    label: (l) => t(l, "Writing a letter about the delay", "देरी के बारे में पत्र लिख रहा हूँ"),
    run: runEscalation,
  },
  look_up_rule: {
    description: "Get the verified rule and its source before answering a question about the law, eligibility, offices or time limits.",
    parameters: object({ topic: { type: "string", enum: RULE_TOPICS } }, ["topic"]),
    label: (l) => t(l, "Checking the rule", "नियम देख रहा हूँ"),
    run: runRule,
  },
};

export const TOOL_SPECS: ToolSpec[] = Object.entries(TOOLS).map(([name, { description, parameters }]) => ({
  type: "function",
  function: { name, description, parameters },
}));

/** Runs one tool, shows it on screen, and sends the changed case. */
export async function runTool(s: Session, name: string, args: Args): Promise<ToolResult> {
  const tool = TOOLS[name];
  if (!tool) return { ok: false, detail: name, data: { error: `Unknown tool ${name}` } };
  const id = `step_${s.ran.length + 1}_${Math.random().toString(36).slice(2, 6)}`;
  const step = { type: "step" as const, id, tool: name, label: tool.label(s.case.language) };
  s.emit({ ...step, status: "running" });
  let result: ToolResult;
  try {
    result = await tool.run(s, args);
  } catch {
    result = refuse(t(s.case.language, "This step did not work", "यह चरण नहीं हो पाया"), "The tool failed. Try another way.");
  }
  s.ran.push(name);
  s.evidence.push(JSON.stringify(result.data));
  s.emit({ ...step, status: result.ok ? "done" : "failed", detail: result.detail });
  s.emit({ type: "case", case: s.case });
  return result;
}
