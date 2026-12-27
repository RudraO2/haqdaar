import type { DocType, Lang } from "@/lib/types";

/**
 * Rule texts are written in English and Hindi. The browser plugs in the
 * translated labels for other languages (lib/client/i18n.ts). The server does
 * not, so there every other language reads as English.
 */
let localise: (lang: Lang, english: string) => string = (_, english) => english;
export function setLocaliser(fn: typeof localise): void {
  localise = fn;
}

/** Pick the wording for the family's language. */
export function t(lang: Lang, en: string, hi: string): string {
  if (lang === "hi-IN") return hi;
  return lang === "en-IN" ? en : localise(lang, en);
}

const DOC_NAMES: Record<DocType, [en: string, hi: string]> = {
  fir: ["FIR copy", "एफआईआर की कॉपी"],
  death_certificate: ["Death certificate", "मृत्यु प्रमाण पत्र"],
  post_mortem: ["Post-mortem report", "पोस्टमार्टम रिपोर्ट"],
  discharge_summary: ["Discharge summary", "डिस्चार्ज समरी"],
  injury_report: ["Injury report (MLC)", "चोट की रिपोर्ट (एमएलसी)"],
  hospital_bill: ["Hospital bill", "अस्पताल का बिल"],
  victim_id: ["ID of the victim", "पीड़ित का पहचान पत्र"],
  claimant_id: ["ID of the claimant", "दावेदार का पहचान पत्र"],
  bank_passbook: ["Bank passbook", "बैंक पासबुक"],
  other: ["Other document", "अन्य दस्तावेज़"],
};

export function docName(type: DocType, lang: Lang): string {
  const [en, hi] = DOC_NAMES[type];
  return t(lang, en, hi);
}

export const DOC_TYPES = Object.keys(DOC_NAMES) as DocType[];

/** Rs 1,62,000 in Indian grouping. */
export function rupees(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}
