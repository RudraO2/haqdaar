import type { CaseDocument, CaseFacts, DocType, Issue, Lang, Route } from "@/lib/types";
import { helperIsWriting, victimApplies } from "./applicant";
import { formatDate, parseDate } from "./dates";
import { compareNames, findNameConflicts, papersOfSomeoneElse, usableDocuments } from "./names";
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
  const own = victimApplies(facts);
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
  const have = new Set(usableDocuments(facts, documents).map((d) => d.type));
  return requirements(route, facts)
    .filter((r) => r.required && !have.has(r.type) && !r.or?.some((o) => have.has(o)))
    .map((r) => r.type);
}

/** How a family gets each paper, in plain words. */
export function howToGet(type: DocType, lang: Lang, facts: CaseFacts = {}): string {
  if (type === "bank_passbook" && helperIsWriting(facts)) {
    return t(
      lang,
      "Photograph the first page of the injured person's own passbook. The claim is in their name and the money goes to their account.",
      "घायल व्यक्ति की अपनी पासबुक के पहले पन्ने की फोटो लें। दावा उन्हीं के नाम से होता है और पैसा उन्हीं के खाते में आता है।",
    );
  }
  const text: Record<DocType, [string, string]> = {
    fir: ["Ask the police station that recorded the accident for a copy of the FIR. The copy is free for the victim and for the person who reported it.", "जिस थाने में दुर्घटना दर्ज हुई, वहाँ से एफआईआर की कॉपी माँगें। पीड़ित और रिपोर्ट लिखवाने वाले के लिए यह कॉपी मुफ़्त है।"],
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
    title: t(lang, `${docName(type, lang)} is missing`, `अभी बाकी: ${docName(type, lang)}`),
    fix: howToGet(type, lang, facts),
  }));
  const details: Issue[] = missingFacts(facts, lang).map(({ key, label }) => ({
    id: `fact:${key}`,
    severity: "warning",
    title: t(lang, `Needed for the form: ${label}`, `फॉर्म के लिए चाहिए: ${label}`),
    fix: t(lang, "Tell me here and I will add it to the form.", "मुझे यहाँ बताएँ, मैं फॉर्म में जोड़ दूँगा।"),
  }));
  return [...papers, ...details];
}

export function joinNames(types: DocType[], lang: Lang): string {
  const names = types.map((type) => docName(type, lang));
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${t(lang, "and", "और")} ${names.at(-1)}`;
}

export function nameIssues(facts: CaseFacts, documents: CaseDocument[], lang: Lang): Issue[] {
  const wrongPaper: Issue[] = papersOfSomeoneElse(facts, documents).map((seen) => {
    const paper = docName(seen.where as DocType, lang);
    const helpersOwn =
      seen.where === "bank_passbook" && helperIsWriting(facts) && facts.claimantName !== undefined && compareNames(seen.name, facts.claimantName) !== "mismatch";
    if (helpersOwn) {
      return {
        id: `name:other:${seen.where}`,
        severity: "blocker",
        title: t(lang, `This is your passbook. The claim needs ${facts.victimName}'s`, `यह आपकी पासबुक है। दावे के लिए ${facts.victimName} की पासबुक चाहिए`),
        fix: howToGet("bank_passbook", lang, facts),
      };
    }
    const said = seen.person === "victim" ? facts.victimName : facts.claimantName;
    return {
      id: `name:other:${seen.where}`,
      severity: "blocker",
      title: t(lang, `The ${paper} names "${seen.name}", but you told me "${said}"`, `${paper} पर "${seen.name}" लिखा है, पर आपने "${said}" बताया था`),
      fix: t(
        lang,
        "This may be a paper from another case. Check it and send the right photo. If it is the same person, tell me.",
        "हो सकता है यह किसी और मामले का कागज़ हो। देखकर सही फोटो भेजें। अगर यह वही व्यक्ति है, तो मुझे बताएँ।",
      ),
    };
  });
  const spelling = findNameConflicts(facts, documents).map((conflict): Issue => {
    const { reference, name, where, verdict } = conflict;
    const bank = where.includes("bank_passbook");
    const first = docName(reference.where as DocType, lang);
    return {
      id: `name:${where[0]}`,
      severity: verdict === "mismatch" || bank ? "blocker" : "warning",
      title: t(
        lang,
        `Names do not match: "${reference.name}" on the ${first}, "${name}" on the ${joinNames(where, lang)}`,
        `नाम मेल नहीं खाते: ${first} पर "${reference.name}", ${joinNames(where, lang)} पर "${name}"`,
      ),
      fix: bank
        ? t(
            lang,
            "Ask the bank to correct the name, or attach a same-person declaration signed before a notary. The payment can fail if the names differ.",
            "बैंक से नाम ठीक करवाएँ, या नोटरी के सामने साइन किया हुआ 'एक ही व्यक्ति' घोषणा पत्र लगाएँ। नाम अलग होने पर भुगतान अटक सकता है।",
          )
        : t(
            lang,
            "The office may question this. Attach a same-person declaration signed before a notary, or ask the issuing office to correct the name.",
            "कार्यालय इस पर सवाल कर सकता है। नोटरी के सामने साइन किया हुआ 'एक ही व्यक्ति' घोषणा पत्र लगाएँ, या जारी करने वाले कार्यालय से नाम ठीक करवाएँ।",
          ),
    };
  });
  return [...wrongPaper, ...spelling];
}

/** The FIR and the family give different accident dates. Offices go by the FIR. */
export function dateIssues(facts: CaseFacts, documents: CaseDocument[], lang: Lang): Issue[] {
  const onFir = parseDate(usableDocuments(facts, documents).find((d) => d.type === "fir")?.fields.accidentDate);
  if (!onFir || !facts.accidentDate || onFir === facts.accidentDate) return [];
  return [
    {
      id: "date:fir",
      severity: "blocker",
      title: t(
        lang,
        `The FIR says ${formatDate(onFir, lang)}, but you told me ${formatDate(facts.accidentDate, lang)}`,
        `एफआईआर में ${formatDate(onFir, lang)} है, पर आपने ${formatDate(facts.accidentDate, lang)} बताया था`,
      ),
      fix: t(
        lang,
        "Tell me which date is right. If the FIR is wrong, ask the police station to correct it before you hand in the claim.",
        "मुझे बताएँ कौन सी तारीख सही है। अगर एफआईआर गलत है, तो दावा जमा करने से पहले थाने से ठीक करवाएँ।",
      ),
    },
  ];
}

const FIELD_NAMES: Record<string, [string, string]> = {
  firNumber: ["FIR number", "एफआईआर नंबर"],
  accidentDate: ["accident date", "दुर्घटना की तारीख"],
  dateOfDeath: ["date of death", "मृत्यु की तारीख"],
  victimName: ["victim's name", "पीड़ित का नाम"],
  name: ["name", "नाम"],
  accountHolder: ["account holder's name", "खाताधारक का नाम"],
  accountNumber: ["account number", "खाता नंबर"],
  ifsc: ["IFSC", "IFSC"],
  vehicleNumber: ["vehicle number", "गाड़ी का नंबर"],
  idNumber: ["ID number", "पहचान पत्र का नंबर"],
  totalAmount: ["total amount", "कुल राशि"],
};

/** Two readers saw different text. The form stays blank until the family confirms. */
export function doubtIssue(type: DocType, key: string, readings: [string, string], lang: Lang): Issue {
  const label = t(lang, ...(FIELD_NAMES[key] ?? [key, key]));
  const [a, b] = /date/i.test(key) ? readings.map((r) => formatDate(parseDate(r), lang) || r) : readings;
  return {
    id: `check:${type}:${key}`,
    severity: "blocker",
    title: t(lang, `Check the ${label} on the ${docName(type, lang)}: "${a}" or "${b}"?`, `${docName(type, lang)} पर ${label} देखें: "${a}" या "${b}"?`),
    fix: t(
      lang,
      "I could not read this with certainty. Look at the paper and type the right one here. I will leave it blank on the form until then.",
      "मैं इसे पक्का नहीं पढ़ पाया। कागज़ देखकर सही लिखें। तब तक मैं फॉर्म में यह जगह खाली छोड़ूँगा।",
    ),
  };
}
