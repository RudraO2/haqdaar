// Contract between the web UI and the agent API. Change only with the lead.

import type { Lang } from "./languages";
export type { Lang };

/** Which legal route the family's case follows. */
export type Route = "unknown" | "hit_and_run" | "mact";

export type Severity = "death" | "grievous";

export type DocType =
  | "fir"
  | "death_certificate"
  | "post_mortem"
  | "discharge_summary"
  | "injury_report"
  | "hospital_bill"
  | "victim_id"
  | "claimant_id"
  | "bank_passbook"
  | "other";

export interface CaseDocument {
  id: string;
  type: DocType;
  fileName: string;
  /** Fields the agent read from the image. */
  fields: Record<string, string>;
  addedAt: string;
}

export interface Issue {
  id: string;
  severity: "blocker" | "warning";
  title: string;
  /** What the family should do, in plain words. */
  fix: string;
}

export interface Clock {
  id: string;
  title: string;
  /** Who has to act. */
  owner: string;
  dueAt: string;
  status: "running" | "met" | "overdue";
  basis: string;
}

export interface GeneratedDoc {
  id: string;
  kind: "claim_form" | "undertaking" | "cover_letter" | "checklist" | "escalation";
  title: string;
  /** Plain text / light markdown, printable. */
  body: string;
  approved: boolean;
}

export interface CaseFacts {
  victimName?: string;
  claimantName?: string;
  relation?: string;
  accidentDate?: string;
  accidentPlace?: string;
  district?: string;
  state?: string;
  severity?: Severity;
  vehicleKnown?: boolean;
  /** Registration number the family gave for the vehicle that hit them. */
  vehicleNumber?: string;
  hospitalised?: boolean;
  hoursSinceAccident?: number;
  treatmentCostPaidByScheme?: number;
  bankAccountName?: string;
  firNumber?: string;
}

export interface Money {
  gross: number;
  deduction: number;
  net: number;
  explanation: string;
}

export interface ChatTurn {
  role: "family" | "agent";
  text: string;
  /** English version, when the family uses a language other than English or Hindi. */
  en?: string;
  at: string;
}

/** The whole case lives in the browser (localStorage). The server is stateless. */
export interface CaseFile {
  id: string;
  language: Lang;
  route: Route;
  facts: CaseFacts;
  documents: CaseDocument[];
  issues: Issue[];
  clocks: Clock[];
  drafts: GeneratedDoc[];
  money?: Money;
  history: ChatTurn[];
  /** Simulated "today" for the demo's fast-forward. ISO date. */
  now: string;
  submittedAt?: string;
  /** A claim handed in before the route changed, for example before the police found the vehicle. */
  earlierClaim?: { route: Route; submittedAt: string };
}

export type ClientEvent =
  | { type: "message"; text: string }
  | { type: "document"; fileName: string; dataUrl: string; hint?: DocType }
  | { type: "approve"; draftIds: string[] }
  | { type: "mark_submitted"; date: string }
  | { type: "fast_forward"; days: number };

export interface AgentRequest {
  case: CaseFile;
  event: ClientEvent;
}

/** POST /api/agent answers with NDJSON: one AgentEvent per line. */
export type AgentEvent =
  | { type: "step"; id: string; tool: string; label: string; status: "running" | "done" | "failed"; detail?: string }
  | { type: "say"; text: string }
  | { type: "case"; case: CaseFile }
  | { type: "approval"; draftIds: string[]; title: string }
  | { type: "error"; message: string }
  | { type: "done" };

// POST /api/transcribe  multipart form: file (audio), language  -> { text: string; language: Lang }
// POST /api/speak       json { text: string; language: Lang }   -> { audioBase64: string; mime: "audio/wav" }

export function emptyCase(language: Lang = "en-IN"): CaseFile {
  return {
    id: Math.random().toString(36).slice(2, 10),
    language,
    route: "unknown",
    facts: {},
    documents: [],
    issues: [],
    clocks: [],
    drafts: [],
    history: [],
    now: new Date().toISOString().slice(0, 10),
  };
}
