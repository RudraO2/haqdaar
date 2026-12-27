import { latinDigits } from "./dates";

/**
 * Aadhaar numbers are 12 digits, usually printed 4-4-4. Only the last four may
 * be shown. Longer digit runs (bank accounts) are not touched here.
 */
const AADHAAR = /(?<![\d०-९])([\d०-९]{4})[\s-]?([\d०-९]{4})[\s-]?([\d०-९]{4})(?![\s-]?[\d०-९])/g;

export function maskAadhaar(text: string): string {
  return text.replace(AADHAAR, (_all, _a, _b, last: string) => `XXXX XXXX ${latinDigits(last)}`);
}

/** Keep the last four digits of an account number. */
export function maskAccount(text: string): string {
  const digits = latinDigits(text).replace(/\D/g, "");
  return digits.length > 4 ? `${"X".repeat(digits.length - 4)}${digits.slice(-4)}` : text;
}
