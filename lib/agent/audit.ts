import { victimApplies } from "@/lib/rules/applicant";
import { missingDocuments } from "@/lib/rules/checklist";
import { nextEscalation } from "@/lib/rules/drafts";
import { findNameConflicts, usableDocuments } from "@/lib/rules/names";
import type { DocType } from "@/lib/types";
import type { Session } from "./session";

export interface NextStep {
  tool: string;
  args: Record<string, unknown>;
  why: string;
}

/** Papers an office can be asked for by letter. */
const REQUESTABLE: DocType[] = ["post_mortem", "injury_report", "discharge_summary", "death_certificate"];

/** The FIR, both IDs and the passbook are enough to fill the forms. */
export function readyToDraft(s: Session): boolean {
  const { documents, facts, route } = s.case;
  const usable = usableDocuments(facts, documents);
  const have = (type: DocType) => usable.some((d) => d.type === type);
  return (
    route !== "unknown" &&
    Boolean(facts.severity) &&
    have("fir") &&
    have("victim_id") &&
    (victimApplies(facts) || have("claimant_id")) &&
    have("bank_passbook")
  );
}

/**
 * What a careful case worker would still do. The model plans freely. This
 * list catches what it left out, and drives the whole case if no model answers.
 */
export function openSteps(s: Session): NextStep[] {
  const { case: c, upload, stale, ran, event } = s;
  const steps: NextStep[] = [];
  const add = (tool: string, why: string, args: NextStep["args"] = {}) => steps.push({ tool, args, why });

  if (upload?.state === "waiting") add("read_document", "a new photo has not been read", { document_id: upload.id });

  const vehicle = usableDocuments(c.facts, c.documents).find((d) => d.type === "fir")?.fields.vehicleNumber;
  if (vehicle && c.facts.vehicleKnown !== true) add("record_facts", `the FIR names the vehicle ${vehicle}`, { vehicleKnown: true });

  if (stale.route || (c.route === "unknown" && c.facts.vehicleKnown !== undefined)) {
    add("decide_route", "facts that decide the route have changed");
    return steps;
  }

  if (c.route !== "unknown" && c.facts.severity) {
    if (stale.names) add("compare_names", "names on the papers have not been compared since the last change");
    if (stale.money || !c.money) add("compute_payable", "the amount has not been worked out");
    if (stale.completeness) add("check_completeness", "the checklist has not been checked since the last change");

    const drafted = c.drafts.some((d) => d.kind === "claim_form");
    if (!c.submittedAt && ((drafted && stale.forms) || (!drafted && readyToDraft(s)))) {
      add("draft_forms", drafted ? "papers changed after the forms were drafted" : "the FIR, IDs and passbook are in, so the forms can be filled");
    }
    if (!c.submittedAt && (drafted || readyToDraft(s))) {
      for (const type of missingDocuments(c.route, c.facts, c.documents)) {
        if (REQUESTABLE.includes(type) && !c.drafts.some((d) => d.id === `request_${type}`)) {
          add("request_missing_document", `the ${type} is missing and a request letter can be written`, { document_type: type });
        }
      }
      if (findNameConflicts(c.facts, c.documents).length && !c.drafts.some((d) => d.id === "same_person")) {
        add("draft_name_declaration", "names do not match and a declaration is needed");
      }
    }
  }

  if (c.submittedAt && c.route !== "unknown" && !c.clocks.some((k) => k.id === "enquiry" || k.id === "tribunal_follow_up")) {
    add("start_clocks", "the claim was handed in and its clocks are not running");
  }
  if (event.type === "fast_forward" && c.clocks.length && !ran.includes("check_clocks")) {
    add("check_clocks", "time has passed and the clocks have not been checked");
  }
  for (const clock of c.clocks) {
    const step = nextEscalation(c, clock);
    if (step) add("draft_escalation", `${clock.title} is overdue and needs a letter`, { clock_id: clock.id });
  }
  return steps;
}
