import { latinDigits, parseDate } from "@/lib/rules/dates";
import type { Session } from "./session";

/**
 * The last check on the model's words. Amounts and dates in the reply must
 * exist in the case file or in a tool result, and the reply must not claim
 * that anything was filed or sent.
 */
const UNITS: [RegExp, number][] = [
  [/crore|करोड़|करोड़/i, 10_000_000],
  [/lakhs?|लाख/i, 100_000],
  [/thousand|hazaa?r|हज़ार|हजार/i, 1_000],
];

function amounts(text: string): number[] {
  const out: number[] = [];
  const pattern = /(₹|rs\.?|inr|रु\.?|रुपये|रुपए)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crore|करोड़|करोड़|lakhs?|लाख|thousand|hazaa?r|हज़ार|हजार)?/gi;
  for (const [, , digits, unit] of latinDigits(text).matchAll(pattern)) {
    const base = Number(digits.replace(/,/g, ""));
    const factor = unit ? (UNITS.find(([re]) => re.test(unit))?.[1] ?? 1) : 1;
    out.push(Math.round(base * factor));
  }
  return out;
}

const DATE = /\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z\u0900-\u097f]+,?\s+\d{4}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/g;

function dates(text: string): string[] {
  return (latinDigits(text).match(DATE) ?? []).map(parseDate).filter((d): d is string => Boolean(d));
}

const SPELLED_OUT = /(?<![\d.,]\s?)\b[a-z]+\s+(lakhs?|crores?|thousand)\b|(?<![\d.,०-९]\s?)(एक|दो|ढाई|डेढ़|तीन|चार|पाँच|पांच|दस|पचास)\s+(लाख|करोड़|हज़ार|हजार)/i;

const CLAIMS_FILING = [
  /\b(i|we)(?:'ve| have| has)?\s+(?:already\s+|now\s+|just\s+)?(filed|submitted|sent|lodged|mailed|emailed|registered|forwarded)\b/i,
  /\b(claim|application|petition|letter|form)s?\s+(?:has|have)\s+been\s+(filed|submitted|sent|lodged)\s+(?:by me|for you|on your behalf)/i,
  /(मैंने|हमने)[^।.]{0,60}(जमा कर दिया|जमा कर दी|भेज दिया|भेज दी|दाखिल कर दिया|दाखिल कर दी)/,
];

/** "A claim filed with the officer" turns into "has been filed" in translation. "Must be filed with" is fine. */
const SOUNDS_FILED = /(?<!\bbe )\b(?:filed|lodged|submitted) (?:with|to|at|before|in)\b/i;

export function findProblem(s: Session, reply: string): string | undefined {
  const known = [JSON.stringify(s.case), ...s.evidence].join("\n");
  const knownAmounts = new Set(amounts(known));
  const badAmount = amounts(reply).find((n) => n >= 1000 && !(n >= 1900 && n <= 2100) && !knownAmounts.has(n));
  if (badAmount !== undefined) return `it states the number ${badAmount}, which no tool returned`;

  if (SPELLED_OUT.test(reply)) return "it spells an amount in words. Write amounts in digits exactly as the tool gave them";

  const knownDates = new Set(dates(known));
  const badDate = dates(reply).find((d) => !knownDates.has(d));
  if (badDate) return `it states the date ${badDate}, which no tool returned`;

  if (CLAIMS_FILING.some((re) => re.test(reply))) return "it says you filed or sent something. Only the family can do that";
  if (!s.case.submittedAt && SOUNDS_FILED.test(reply)) return "it sounds as if the claim was already handed in. It was not. Say where the family has to take it";
  return undefined;
}

/** Plain speech: the reply is also read aloud. */
export function tidy(reply: string): string {
  return reply
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/\*\*|__|`|^#+\s*/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\s*—\s*/g, ", ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
