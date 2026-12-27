import type { CaseFacts } from "@/lib/types";

/**
 * Who signs the claim and whose bank account is paid. After an injury it is
 * the injured person, even when a relative is doing the work. After a death it
 * is the legal representative. Source: Form I as substituted on 2 March 2026.
 */
export function victimApplies(facts: CaseFacts): boolean {
  return facts.relation === "self" || facts.severity === "grievous";
}

/** A relative is helping an injured person who has to apply in their own name. */
export function helperIsWriting(facts: CaseFacts): boolean {
  return facts.severity === "grievous" && facts.relation !== undefined && facts.relation !== "self";
}
