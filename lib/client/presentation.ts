import type { CaseFile, Lang } from "@/lib/types";
import { localise } from "./i18n";
import { checkClocks, familyClocks, officeClocks } from "@/lib/rules/clocks";
import { completenessIssues, nameIssues } from "@/lib/rules/checklist";
import { computePayable } from "@/lib/rules/money";
import { t } from "@/lib/rules/text";

const fields: Record<string, [string, string]> = {
  firNumber: ["FIR number", "एफआईआर नंबर"],
  firDate: ["FIR date", "एफआईआर की तारीख"],
  policeStation: ["Police station", "थाना"],
  district: ["District", "ज़िला"],
  state: ["State", "राज्य"],
  accidentDate: ["Accident date", "हादसे की तारीख"],
  accidentTime: ["Time", "समय"],
  accidentPlace: ["Place", "स्थान"],
  victimName: ["Affected person", "पीड़ित"],
  parentOrSpouse: ["Parent or spouse", "माता-पिता या जीवनसाथी"],
  informantName: ["Reported by", "सूचना देने वाले"],
  vehicleNumber: ["Vehicle number", "वाहन नंबर"],
  insurer: ["Insurer", "बीमा कंपनी"],
  gender: ["Gender", "लिंग"],
  dateOfDeath: ["Date of death", "मृत्यु की तारीख"],
  placeOfDeath: ["Place of death", "मृत्यु का स्थान"],
  registrationNumber: ["Registration number", "पंजीकरण संख्या"],
  address: ["Address", "पता"],
  hospital: ["Hospital", "अस्पताल"],
  reportNumber: ["Report number", "रिपोर्ट नंबर"],
  reportDate: ["Report date", "रिपोर्ट की तारीख"],
  injuries: ["Injuries", "चोटें"],
  causeOfDeath: ["Cause of death", "मृत्यु का कारण"],
  admissionDate: ["Admission", "भर्ती की तारीख"],
  dischargeDate: ["Discharge", "छुट्टी की तारीख"],
  treatment: ["Treatment", "इलाज"],
  natureOfInjury: ["Injury type", "चोट का प्रकार"],
  billNumber: ["Bill number", "बिल नंबर"],
  billDate: ["Bill date", "बिल की तारीख"],
  totalAmount: ["Total amount", "कुल राशि"],
  paidByScheme: ["Paid by scheme", "योजना से भुगतान"],
  paidByFamily: ["Paid by family", "परिवार ने चुकाया"],
  name: ["Name", "नाम"],
  dateOfBirth: ["Birth date", "जन्म की तारीख"],
  idType: ["ID type", "पहचान पत्र का प्रकार"],
  idNumber: ["ID number", "पहचान संख्या"],
  accountHolder: ["Account holder", "खाताधारक"],
  bankName: ["Bank", "बैंक"],
  branch: ["Branch", "शाखा"],
  accountNumber: ["Account number", "खाता संख्या"],
  ifsc: ["IFSC", "आईएफ़एससी"],
  description: ["Description", "विवरण"],
  names: ["Names", "नाम"],
};

export function fieldTitle(key: string, lang: Lang) {
  const [en, hi] = fields[key] ?? [];
  return en && hi ? t(lang, en, hi) : key.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

// Localize labels without rewriting evidence, signed text, amounts or due dates.
export function presentCase(file: CaseFile, lang: Lang): CaseFile {
  const { facts, documents, route, now, submittedAt } = file;
  const clocks = checkClocks(file.clocks, now);
  const timeline = [
    ...familyClocks(route, facts, now, lang),
    ...(submittedAt ? officeClocks(route, submittedAt, lang) : []),
  ];
  const issues = [
    ...completenessIssues(route, facts, documents, lang),
    ...nameIssues(facts, documents, lang),
  ];
  const estimate = file.money && computePayable(route, facts, lang);
  const sameAmounts =
    estimate &&
    file.money &&
    estimate.net === file.money.net &&
    estimate.gross === file.money.gross &&
    estimate.deduction === file.money.deduction;
  return {
    ...file,
    language: lang,
    money: sameAmounts ? estimate : file.money,
    issues: file.issues.map(
      (issue) =>
        issues.find((local) => local.id === issue.id) ?? {
          ...issue,
          title: localise(lang, issue.title),
          fix: localise(lang, issue.fix),
        },
    ),
    clocks: clocks.map((clock) => {
      const local = timeline.find((item) => item.id === clock.id);
      return local
        ? { ...clock, title: local.title, owner: local.owner, basis: local.basis }
        : { ...clock, title: localise(lang, clock.title), owner: localise(lang, clock.owner), basis: localise(lang, clock.basis) };
    }),
    drafts: file.drafts
      .filter((doc) => !documents.some((paper) => doc.id === "request_" + paper.type))
      .map((doc) => ({ ...doc, title: localise(lang, doc.title) })),
  };
}
