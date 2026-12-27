import type { CaseDocument, CaseFacts, DocType, Issue, Lang, Route } from "@/lib/types";
import { findNameConflicts, type NameConflict } from "./names";
import { docName, t } from "./text";

export interface Requirement {
  type: DocType;
  /** Any of these also satisfies it. */
  or?: DocType[];
  required: boolean;
}

/** Papers named in the 2026 Form I, or needed for a tribunal petition. */
export function requirements(route: Route, facts: CaseFacts): Requirement[] {
  if (route === "unknown" || !facts.severity) return [];
  const own = facts.relation === "self";
  const list: Requirement[] = [{ type: "fir", required: true }];
  if (facts.severity === "death") {
    list.push({ type: "post_mortem", required: true }, { type: "death_certificate", required: true });
  } else {
    list.push({ type: "injury_report", required: true });
    if (route === "mact") list.push({ type: "discharge_summary", required: true });
  }
  if (route === "mact") list.push({ type: "hospital_bill", required: facts.severity === "grievous" });
  list.push({ type: "victim_id", required: true });
  if (!own) list.push({ type: "claimant_id", required: true });
  list.push({ type: "bank_passbook", required: true });
  return list;
}

export function missingDocuments(route: Route, facts: CaseFacts, documents: CaseDocument[]): DocType[] {
  const have = new Set(documents.map((d) => d.type));
  return requirements(route, facts)
    .filter((r) => r.required && !have.has(r.type) && !r.or?.some((o) => have.has(o)))
    .map((r) => r.type);
}

/** How a family gets each paper, in plain words. */
export function howToGet(type: DocType, lang: Lang): string {
  const text: Record<DocType, [string, string]> = {
    fir: ["Ask the police station that recorded the accident for a copy of the FIR.", "जिस थाने में दुर्घटना दर्ज हुई, वहाँ से एफआईआर की कॉपी माँगें।"],
    post_mortem: ["Ask the investigating officer or the hospital that did the post-mortem for a copy. I can write the request letter.", "जाँच अधिकारी या पोस्टमार्टम करने वाले अस्पताल से कॉपी माँगें। मैं इसके लिए पत्र लिख सकता हूँ।"],
    death_certificate: ["Get it from the municipal office, gram panchayat or hospital where the death was registered.", "जहाँ मृत्यु दर्ज हुई, उस नगर निगम, ग्राम पंचायत या अस्पताल से लें।"],
    injury_report: ["Ask the hospital emergency department for the injury report (MLC) from the day of admission. I can write the request letter.", "अस्पताल के इमरजेंसी विभाग से भर्ती के दिन की चोट की रिपोर्ट (एमएलसी) माँगें। मैं इसके लिए पत्र लिख सकता हूँ।"],
    discharge_summary: ["Ask the hospital ward or records room for the discharge summary.", "अस्पताल के वार्ड या रिकॉर्ड रूम से डिस्चार्ज समरी माँगें।"],
    hospital_bill: ["Ask the hospital billing desk for the final bill with receipts.", "अस्पताल के बिलिंग काउंटर से रसीदों के साथ अंतिम बिल माँगें।"],
    victim_id: ["Photograph any government ID of the victim: Aadhaar, voter ID, driving licence or PAN.", "पीड़ित के किसी भी सरकारी पहचान पत्र की फोटो लें: आधार, वोटर आईडी, ड्राइविंग लाइसेंस या पैन।"],
    claimant_id: ["Photograph your own government ID. The form also asks for your Aadhaar number.", "अपने सरकारी पहचान पत्र की फोटो लें। फॉर्म में आपका आधार नंबर भी माँगा जाता है।"],
    bank_passbook: ["Photograph the first page of your passbook. It must show your name, the IFSC and the branch.", "अपनी पासबुक के पहले पन्ने की फोटो लें। उस पर आपका नाम, IFSC और शाखा दिखनी चाहिए।"],
    other: ["Add the paper as a clear photo.", "कागज़ की साफ फोटो जोड़ें।"],
  };
  const [en, hi] = text[type];
  return t(lang, en, hi);
}

const NEEDED_FACTS: { key: keyof CaseFacts; en: string; hi: string }[] = [
  { key: "victimName", en: "name of the person who was hurt or died", hi: "घायल या मृत व्यक्ति का नाम" },
  { key: "claimantName", en: "your full name", hi: "आपका पूरा नाम" },
  { key: "relation", en: "your relation to the victim", hi: "पीड़ित से आपका रिश्ता" },
  { key: "accidentDate", en: "date of the accident", hi: "दुर्घटना की तारीख" },
  { key: "accidentPlace", en: "place of the accident", hi: "दुर्घटना की जगह" },
  { key: "district", en: "district where it happened", hi: "ज़िला जहाँ दुर्घटना हुई" },
];

export function missingFacts(facts: CaseFacts, lang: Lang): { key: keyof CaseFacts; label: string }[] {
  return NEEDED_FACTS.filter(({ key }) => !facts[key]).map(({ key, en, hi }) => ({ key, label: t(lang, en, hi) }));
}

export function completenessIssues(route: Route, facts: CaseFacts, documents: CaseDocument[], lang: Lang): Issue[] {
  const papers: Issue[] = missingDocuments(route, facts, documents).map((type) => ({
    id: `missing:${type}`,
    severity: "blocker",
    title: t(lang, `${docName(type, lang)} is missing`, `${docName(type, lang)} नहीं मिली`),
    fix: howToGet(type, lang),
  }));
  const details: Issue[] = missingFacts(facts, lang).map(({ key, label }) => ({
    id: `fact:${key}`,
    severity: "warning",
    title: t(lang, `The form needs the ${label}`, `फॉर्म के लिए चाहिए: ${label}`),
    fix: t(lang, "Tell me here and I will add it to the form.", "मुझे यहाँ बताएँ, मैं फॉर्म में जोड़ दूँगा।"),
  }));
  return [...papers, ...details];
}

function place(where: NameConflict["other"]["where"], lang: Lang): string {
  return where === "family" ? t(lang, "what you told me", "आपकी बताई जानकारी") : docName(where, lang);
}

export function nameIssues(facts: CaseFacts, documents: CaseDocument[], lang: Lang): Issue[] {
  return findNameConflicts(facts, documents).map((conflict) => {
    const { reference, other, verdict } = conflict;
    const bank = other.where === "bank_passbook";
    return {
      id: `name:${other.where}`,
      severity: verdict === "mismatch" ? "blocker" : "warning",
      title: t(
        lang,
        `Names do not match: "${reference.name}" on the ${place(reference.where, lang)}, "${other.name}" on the ${place(other.where, lang)}`,
        `नाम मेल नहीं खाते: ${place(reference.where, lang)} पर "${reference.name}", ${place(other.where, lang)} पर "${other.name}"`,
      ),
      fix: bank
        ? t(
            lang,
            "Ask the bank to correct the name, or attach a same-person declaration signed before a notary. I have a draft ready to prepare. Money can bounce if the names differ.",
            "बैंक से नाम ठीक करवाएँ, या नोटरी के सामने साइन किया हुआ 'एक ही व्यक्ति' घोषणा पत्र लगाएँ। मैं इसका ड्राफ्ट बना सकता हूँ। नाम अलग होने पर पैसा वापस लौट सकता है।",
          )
        : t(
            lang,
            "Attach a same-person declaration signed before a notary, or ask the issuing office to correct the name. I can prepare the draft.",
            "नोटरी के सामने साइन किया हुआ 'एक ही व्यक्ति' घोषणा पत्र लगाएँ, या जारी करने वाले कार्यालय से नाम ठीक करवाएँ। मैं ड्राफ्ट बना सकता हूँ।",
          ),
    };
  });
}
