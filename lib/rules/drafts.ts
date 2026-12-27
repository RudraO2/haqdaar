import type { CaseFile, Clock, DocType, GeneratedDoc } from "@/lib/types";
import { helperIsWriting, victimApplies } from "./applicant";
import { joinNames, missingDocuments, requirements } from "./checklist";
import { daysBetween, formatDate } from "./dates";
import { findNameConflicts, usableDocuments } from "./names";
import { GI_COUNCIL, HIT_AND_RUN_AMOUNT, NO_FAULT_AMOUNT } from "./scheme";
import { docName, rupees, t } from "./text";

/**
 * Drafts are templates filled from the case. Nothing here comes from a model,
 * and a blank stays a visible blank so nobody signs a guess.
 */
const BLANK = "____________";

type Draft = Omit<GeneratedDoc, "approved">;

/** A value the readers disagreed on is treated as unread until the family confirms it. */
const isDoubtful = (c: CaseFile, type: DocType, key: string) => c.issues.some((i) => i.id === `check:${type}:${key}`);

function field(c: CaseFile, key: string, ...types: DocType[]): string | undefined {
  const documents = usableDocuments(c.facts, c.documents);
  for (const type of types) {
    if (isDoubtful(c, type, key)) continue;
    const value = documents.find((d) => d.type === type)?.fields[key];
    if (value) return value;
  }
  return undefined;
}

/** Offices print their names in capitals. In a letter that reads like shouting. */
function calm(name: string | undefined): string | undefined {
  if (!name || name !== name.toUpperCase() || !/[A-Z]{4}/.test(name)) return name;
  return name.toLowerCase().replace(/(?<![\p{L}\p{M}])\p{L}/gu, (letter) => letter.toUpperCase());
}

/** Common words from papers and the family, for the Hindi drafts. */
export const HINDI_WORDS: Record<string, string> = {
  male: "पुरुष", female: "महिला", wife: "पत्नी", husband: "पति", son: "पुत्र", daughter: "पुत्री", father: "पिता", mother: "माता",
  self: "स्वयं", brother: "भाई", sister: "बहन", parent: "माता या पिता", child: "संतान", sibling: "भाई या बहन", relative: "रिश्तेदार",
};
export const commonWord = (lang: CaseFile["language"], word: string) => {
  const hindi = HINDI_WORDS[word.toLowerCase()];
  return hindi ? t(lang, word, hindi) : word;
};

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

function values(c: CaseFile) {
  const { facts, language: lang } = c;
  const victimDocs: DocType[] = ["victim_id", "fir", "post_mortem", "death_certificate", "injury_report", "discharge_summary"];
  const own = victimApplies(facts);
  const claimantDocs: DocType[] = own ? ["victim_id"] : ["claimant_id"];
  const placeOfDeath = field(c, "placeOfDeath", "death_certificate");
  const bill = Number((field(c, "totalAmount", "hospital_bill") ?? "").replace(/[^\d.]/g, ""));
  const place = [field(c, "accidentPlace", "fir") ?? facts.accidentPlace, facts.district, facts.state]
    .filter((part, i, all): part is string => Boolean(part) && !all.slice(0, i).some((p) => p?.includes(part as string)))
    .join(", ");
  return {
    lang,
    own,
    death: facts.severity === "death",
    victim: field(c, "name", "victim_id") ?? field(c, "victimName", ...victimDocs) ?? facts.victimName ?? BLANK,
    victimParent: field(c, "parentOrSpouse", ...victimDocs) ?? BLANK,
    victimAddress: field(c, "address", ...victimDocs) ?? BLANK,
    victimBirth: formatDate(field(c, "dateOfBirth", "victim_id"), lang) || BLANK,
    victimGender: commonWord(lang, field(c, "gender", ...victimDocs) ?? BLANK),
    claimant: field(c, "name", ...claimantDocs) ?? facts.claimantName ?? BLANK,
    claimantParent: field(c, "parentOrSpouse", ...claimantDocs) ?? BLANK,
    claimantAddress: field(c, "address", ...claimantDocs) ?? BLANK,
    claimantAadhaar: field(c, "idNumber", ...claimantDocs)?.startsWith("XXXX")
      ? `${field(c, "idNumber", ...claimantDocs)} ${t(lang, "(write the full number by hand)", "(पूरा नंबर हाथ से लिखें)")}`
      : BLANK,
    relation: own ? t(lang, "Self", "स्वयं") : commonWord(lang, facts.relation ?? BLANK),
    bank: calm(field(c, "bankName", "bank_passbook")) ?? BLANK,
    account: field(c, "accountNumber", "bank_passbook")
      ? `${field(c, "accountNumber", "bank_passbook")} ${t(lang, "(write the full number by hand)", "(पूरा नंबर हाथ से लिखें)")}`
      : BLANK,
    ifsc: field(c, "ifsc", "bank_passbook") ?? BLANK,
    accidentDate: formatDate(facts.accidentDate, lang) || BLANK,
    accidentTime: field(c, "accidentTime", "fir") ?? BLANK,
    place: place || BLANK,
    district: facts.district ?? BLANK,
    station: calm(field(c, "policeStation", "fir")) ?? BLANK,
    fir: field(c, "firNumber", "fir") ?? facts.firNumber ?? BLANK,
    firDate: field(c, "firDate", "fir") ?? BLANK,
    hospital: calm(field(c, "hospital", "post_mortem", "injury_report", "discharge_summary", "hospital_bill") ?? (/hospital|medical|clinic|अस्पताल|चिकित्सा/i.test(placeOfDeath ?? "") ? placeOfDeath : undefined)) ?? BLANK,
    injury: field(c, "injuries", "post_mortem", "injury_report", "discharge_summary") ?? BLANK,
    vehicle: field(c, "vehicleNumber", "fir") ?? c.facts.vehicleNumber ?? BLANK,
    insurer: field(c, "insurer", "fir") ?? BLANK,
    bill: bill ? rupees(bill) : BLANK,
    today: formatDate(c.now, lang),
  };
}

const has = (c: CaseFile, type: DocType) => usableDocuments(c.facts, c.documents).some((d) => d.type === type);

function attachLine(c: CaseFile, type: DocType): string {
  return `${has(c, type) ? "[x]" : "[ ]"} ${docName(type, c.language)}`;
}

function formI(c: CaseFile): Draft {
  const v = values(c);
  const { lang } = v;
  const opening = v.death
    ? t(
        lang,
        `I, ${v.claimant}, son / daughter / spouse of ${v.claimantParent}, residing at ${v.claimantAddress}, as a legal representative of ${v.victim}, who died in a hit and run motor vehicle accident on ${v.accidentDate} at ${v.place}, hereby apply for the grant of compensation on account of death from the Motor Vehicle Accident Fund. Necessary particulars are given below.`,
        `मैं, ${v.claimant}, पुत्र / पुत्री / पति / पत्नी ${v.claimantParent}, निवासी ${v.claimantAddress}, ${v.victim} का/की कानूनी प्रतिनिधि, जिनकी ${v.accidentDate} को ${v.place} में हिट एंड रन दुर्घटना में मृत्यु हुई, मोटर वाहन दुर्घटना निधि से मृत्यु के मुआवज़े के लिए आवेदन करता/करती हूँ। ज़रूरी विवरण नीचे हैं।`,
      )
    : t(
        lang,
        `I, ${v.victim}, son / daughter / spouse of ${v.victimParent}, residing at ${v.victimAddress}, having been grievously injured in a hit and run motor vehicle accident on ${v.accidentDate} at ${v.place}, hereby apply for grant of compensation from the Central Government's Motor Vehicle Accident Fund. Necessary particulars are given below.`,
        `मैं, ${v.victim}, पुत्र / पुत्री / पति / पत्नी ${v.victimParent}, निवासी ${v.victimAddress}, ${v.accidentDate} को ${v.place} में हिट एंड रन दुर्घटना में गंभीर रूप से घायल हुआ/हुई, केंद्र सरकार की मोटर वाहन दुर्घटना निधि से मुआवज़े के लिए आवेदन करता/करती हूँ। ज़रूरी विवरण नीचे हैं।`,
      );
  const rows: [string, string, string][] = [
    ["Name and father's name of the person injured / dead (husband's name for a married woman or widow)", "घायल / मृत व्यक्ति का नाम और पिता का नाम (विवाहित महिला या विधवा के लिए पति का नाम)", t(lang, `${v.victim}. Father / husband: ${v.victimParent}`, `${v.victim}। पिता / पति: ${v.victimParent}`)],
    ["Address of the person injured / dead", "घायल / मृत व्यक्ति का पता", v.victimAddress],
    ["Date of birth of the person injured / dead", "घायल / मृत व्यक्ति की जन्म तिथि", v.victimBirth],
    ["Gender of the person injured / dead", "घायल / मृत व्यक्ति का लिंग", v.victimGender],
    ["Aadhaar number of the claimant", "दावेदार का आधार नंबर", v.claimantAadhaar],
    ["Contact details of the claimant (mobile, email)", "दावेदार का संपर्क (मोबाइल, ईमेल)", BLANK],
    ["Bank account details", "बैंक खाते का विवरण", t(lang, `${v.bank}. Account: ${v.account}. IFSC: ${v.ifsc}`, `${v.bank}। खाता: ${v.account}। IFSC: ${v.ifsc}`)],
    ["Place, date and time of the accident", "दुर्घटना की जगह, तारीख और समय", `${v.place}, ${v.accidentDate}, ${v.accidentTime}`],
    ["Nature of injuries sustained", "चोटों का विवरण", v.injury],
    ["Copy of death certificate", "मृत्यु प्रमाण पत्र की कॉपी", v.death ? (has(c, "death_certificate") ? t(lang, "Attached", "संलग्न") : t(lang, "NOT YET ATTACHED", "अभी संलग्न नहीं")) : t(lang, "Not applicable", "लागू नहीं")],
    ["Police station where the accident took place or was registered", "थाना जहाँ दुर्घटना हुई या दर्ज हुई", `${v.station}. FIR ${v.fir}`],
    ["Hospital or doctor who attended on the injured / dead", "इलाज करने वाला अस्पताल या डॉक्टर", v.hospital],
    ["Name and address of the claimant", "दावेदार का नाम और पता", v.own ? `${v.victim}, ${v.victimAddress}` : `${v.claimant}, ${v.claimantAddress}`],
    ["Relationship with the deceased", "मृतक से रिश्ता", v.death ? v.relation : t(lang, "Not applicable", "लागू नहीं")],
    ["Any other helpful information", "अन्य उपयोगी जानकारी", t(lang, "The vehicle fled and has not been identified.", "गाड़ी भाग गई और उसकी पहचान नहीं हुई है।")],
  ];
  return {
    id: "form_i",
    kind: "claim_form",
    title: t(lang, "Form I: application for compensation", "फॉर्म I: मुआवज़े का आवेदन"),
    body: [
      "FORM I",
      t(lang, "[Paragraph 20 (1)]", "[पैरा 20 (1)]"),
      t(lang, "Compensation to Victims of Hit and Run Motor Accidents Scheme, 2022", "हिट एंड रन मोटर दुर्घटना पीड़ित मुआवज़ा योजना, 2022"),
      "",
      opening,
      "",
      ...rows.map(([en, hi, value], i) => `${i + 1}. ${t(lang, en, hi)}: ${value}`),
      "",
      t(lang, "I hereby swear and affirm that all the facts noted above are true to the best of my knowledge and belief.", "मैं शपथ लेकर कहता/कहती हूँ कि ऊपर दी गई सभी बातें मेरी जानकारी और विश्वास के अनुसार सही हैं।"),
      "",
      `${t(lang, "Date", "तारीख")}: ${BLANK}`,
      `${t(lang, "Place", "स्थान")}: ${BLANK}`,
      `${t(lang, "Signature of the claimant", "दावेदार के हस्ताक्षर")}: ${BLANK}`,
      "",
      t(lang, "Strike out whichever is not applicable.", "जो लागू न हो उसे काट दें।"),
      ...(lang === "hi-IN" ? ["", "यह फॉर्म I का हिंदी रूप है। कार्यालय अंग्रेज़ी या राज्य की भाषा का फॉर्म माँग सकता है।"] : []),
    ].join("\n"),
  };
}

function formIV(c: CaseFile): Draft {
  const v = values(c);
  const { lang } = v;
  const signer = v.own ? v.victim : v.claimant;
  const role = v.own
    ? t(lang, "the person injured", "घायल व्यक्ति")
    : t(lang, `as legal representative of the ${v.death ? "deceased" : "injured"} ${v.victim}`, `${v.victim} (${v.death ? "मृतक" : "घायल"}) का/की कानूनी प्रतिनिधि`);
  return {
    id: "form_iv",
    kind: "undertaking",
    title: t(lang, "Form IV: undertaking to refund", "फॉर्म IV: राशि लौटाने का वचन"),
    body: [
      "FORM IV",
      t(lang, "[Paragraph 20 (1)]", "[पैरा 20 (1)]"),
      t(lang, "UNDERTAKING FOR REFUND OF CLAIM", "दावा राशि लौटाने का वचन पत्र"),
      t(lang, "(Under section 163 of the Motor Vehicles Act, 1988)", "(मोटर वाहन अधिनियम, 1988 की धारा 163 के तहत)"),
      "",
      t(
        lang,
        `I, ${signer}, ${role}, hereby give undertaking that I shall refund the amount of compensation that may be awarded to me under section 161 of the Act, to the Hit and Run Compensation Fund of the Motor Vehicle Accident Fund, in case I am awarded any other compensation or amount in lieu of or by way of satisfaction of a claim for compensation in respect of death or grievous hurt to ${v.victim} under any other provisions of the Motor Vehicles Act, 1988 or any other law for the time being in force or otherwise.`,
        `मैं, ${signer}, ${role}, यह वचन देता/देती हूँ कि यदि ${v.victim} की मृत्यु या गंभीर चोट के लिए मुझे मोटर वाहन अधिनियम, 1988 या किसी अन्य कानून के तहत कोई और मुआवज़ा मिलता है, तो मैं अधिनियम की धारा 161 के तहत मिली राशि मोटर वाहन दुर्घटना निधि के हिट एंड रन मुआवज़ा कोष में लौटा दूँगा/दूँगी।`,
      ),
      "",
      `${v.own ? t(lang, "Signature of the injured person", "घायल व्यक्ति के हस्ताक्षर") : t(lang, "Signature of the legal representative", "कानूनी प्रतिनिधि के हस्ताक्षर")}: ${BLANK}`,
      `${t(lang, "Date", "तारीख")}: ${BLANK}`,
    ].join("\n"),
  };
}

function petition(c: CaseFile): Draft {
  const v = values(c);
  const { lang } = v;
  const noFault = c.facts.severity ? rupees(NO_FAULT_AMOUNT[c.facts.severity]) : BLANK;
  return {
    id: "petition",
    kind: "claim_form",
    title: t(lang, "Claim petition for the tribunal (draft)", "अधिकरण के लिए दावा याचिका (ड्राफ्ट)"),
    body: [
      t(lang, `BEFORE THE MOTOR ACCIDENT CLAIMS TRIBUNAL, ${v.district.toUpperCase()}`, `मोटर दुर्घटना दावा अधिकरण, ${v.district} के समक्ष`),
      t(lang, "Application for compensation under section 166 of the Motor Vehicles Act, 1988", "मोटर वाहन अधिनियम, 1988 की धारा 166 के तहत मुआवज़े का आवेदन"),
      "",
      `${t(lang, "Applicant", "आवेदक")}: ${v.own ? v.victim : v.claimant}, ${v.own ? v.victimAddress : v.claimantAddress}`,
      `${t(lang, "Injured / deceased person", "घायल / मृत व्यक्ति")}: ${v.victim} (${t(lang, "applicant's relation", "आवेदक का रिश्ता")}: ${v.relation})`,
      `${t(lang, "Vehicle", "गाड़ी")}: ${v.vehicle}`,
      `${t(lang, "Owner and driver", "मालिक और चालक")}: ${BLANK}`,
      `${t(lang, "Insurance company", "बीमा कंपनी")}: ${v.insurer}`,
      "",
      t(
        lang,
        `1. On ${v.accidentDate}, time ${v.accidentTime}, at ${v.place}, ${v.victim} was hit by vehicle ${v.vehicle}.`,
        `1. ${v.accidentDate}, समय ${v.accidentTime}, ${v.place} में ${v.victim} को गाड़ी ${v.vehicle} ने टक्कर मारी।`,
      ),
      t(lang, `2. The accident is recorded as FIR ${v.fir} at ${v.station}.`, `2. दुर्घटना ${v.station} में एफआईआर ${v.fir} के रूप में दर्ज है।`),
      t(lang, `3. Injuries: ${v.injury}. Treated at ${v.hospital}.`, `3. चोटें: ${v.injury}। इलाज: ${v.hospital}।`),
      `4. ${t(lang, "Treatment cost shown on the bill", "बिल में दिखा इलाज का खर्च")}: ${v.bill}`,
      `5. ${t(lang, "Work and monthly income before the accident", "दुर्घटना से पहले का काम और मासिक आमदनी")}: ${BLANK}`,
      `6. ${t(lang, "Amount claimed (decide with a lawyer)", "माँगी गई राशि (वकील के साथ तय करें)")}: ${BLANK}`,
      "",
      t(
        lang,
        `Note for the lawyer: section 164 gives a fixed ${noFault} without proving fault. Decide with the family whether to use section 164 or section 166 before signing anything from the insurer.`,
        `वकील के लिए नोट: धारा 164 में गलती साबित किए बिना ${noFault} तय है। बीमा कंपनी के किसी भी कागज़ पर साइन करने से पहले परिवार के साथ तय करें कि धारा 164 लेनी है या धारा 166।`,
      ),
      "",
      `${t(lang, "Signature of the applicant", "आवेदक के हस्ताक्षर")}: ${BLANK}    ${t(lang, "Date", "तारीख")}: ${BLANK}`,
      "",
      t(lang, "Each tribunal has its own printed format. Confirm it with the tribunal office.", "हर अधिकरण का अपना छपा हुआ फॉर्मेट होता है। अधिकरण कार्यालय से पुष्टि करें।"),
    ].join("\n"),
  };
}

function coverLetter(c: CaseFile): Draft {
  const v = values(c);
  const { lang } = v;
  const hit = c.route === "hit_and_run";
  const missing = missingDocuments(c.route, c.facts, c.documents);
  const amount = c.facts.severity ? rupees(HIT_AND_RUN_AMOUNT[c.facts.severity]) : BLANK;
  // The insurer is only asked for the policy details, so it gets the FIR and nothing private.
  const attached = hit ? requirements(c.route, c.facts).map((r) => attachLine(c, r.type)) : [attachLine(c, "fir")];
  return {
    id: "cover_letter",
    kind: "cover_letter",
    title: hit
      ? t(lang, "Cover letter to the Claims Enquiry Officer", "दावा जाँच अधिकारी के नाम पत्र")
      : t(lang, "Letter to the insurance company", "बीमा कंपनी के नाम पत्र"),
    body: [
      `${t(lang, "To", "सेवा में")},`,
      hit
        ? t(lang, `The Claims Enquiry Officer (SDO / Tehsildar)\nFor the place of the accident: ${v.place}`, `दावा जाँच अधिकारी (एसडीओ / तहसीलदार)\nदुर्घटना की जगह: ${v.place}`)
        : t(lang, `The Claims Manager\n${v.insurer}`, `दावा प्रबंधक\n${v.insurer}`),
      "",
      `${t(lang, "Date", "तारीख")}: ${v.today}`,
      `${t(lang, "Subject", "विषय")}: ${
        hit
          ? t(lang, `Claim under the Hit and Run Scheme, 2022 for ${v.victim}, FIR ${v.fir}`, `हिट एंड रन योजना, 2022 के तहत ${v.victim} का दावा, एफआईआर ${v.fir}`)
          : t(lang, `Accident of ${v.accidentDate}, vehicle ${v.vehicle}, FIR ${v.fir}`, `${v.accidentDate} की दुर्घटना, गाड़ी ${v.vehicle}, एफआईआर ${v.fir}`)
      }`,
      "",
      `${t(lang, "Sir / Madam", "महोदय / महोदया")},`,
      "",
      hit
        ? t(
            lang,
            `${v.victim} was hit by an unidentified vehicle on ${v.accidentDate} at ${v.place}. I am submitting Form I and Form IV for the compensation of ${amount} fixed under section 161 of the Motor Vehicles Act, 1988.\n\nUnder paragraph 21 of the scheme, the enquiry report is due within one month of this application. Please give me a dated receipt with the application number.`,
            `${v.accidentDate} को ${v.place} में ${v.victim} को एक अज्ञात गाड़ी ने टक्कर मारी। मोटर वाहन अधिनियम, 1988 की धारा 161 के तहत तय ${amount} के मुआवज़े के लिए मैं फॉर्म I और फॉर्म IV जमा कर रहा/रही हूँ।\n\nयोजना के पैरा 21 के अनुसार जाँच रिपोर्ट इस आवेदन के एक महीने के अंदर देनी होती है। कृपया आवेदन संख्या के साथ तारीख वाली रसीद दें।`,
          )
        : t(
            lang,
            `${v.victim} was injured by the vehicle insured with you. Please confirm the policy number, the claim reference and the name of the officer handling this accident. This letter does not accept any settlement and does not give up any right under section 164 or section 166 of the Motor Vehicles Act, 1988.`,
            `आपके यहाँ बीमित गाड़ी से ${v.victim} घायल हुए/हुईं। कृपया पॉलिसी नंबर, दावा संख्या और इस दुर्घटना को देखने वाले अधिकारी का नाम बताएँ। यह पत्र किसी समझौते को स्वीकार नहीं करता और मोटर वाहन अधिनियम, 1988 की धारा 164 या 166 का कोई अधिकार नहीं छोड़ता।`,
          ),
      "",
      `${t(lang, "Papers attached", "संलग्न कागज़")}:`,
      ...attached,
      ...(hit && missing.length
        ? ["", t(lang, `To follow: ${missing.map((m) => docName(m, lang)).join(", ")}. I do not have it yet and will submit it when I receive it.`, `बाद में देंगे: ${missing.map((m) => docName(m, lang)).join(", ")}। यह अभी मेरे पास नहीं है, मिलते ही जमा करूँगा/करूँगी।`)]
        : []),
      "",
      `${v.own ? v.victim : v.claimant}`,
      `${t(lang, "Mobile", "मोबाइल")}: ${BLANK}    ${t(lang, "Signature", "हस्ताक्षर")}: ${BLANK}`,
    ].join("\n"),
  };
}

function checklist(c: CaseFile): Draft {
  const { language: lang } = c;
  const hit = c.route === "hit_and_run";
  const rows = requirements(c.route, c.facts).map((r) => attachLine(c, r.type));
  return {
    id: "checklist",
    kind: "checklist",
    title: t(lang, "Checklist to carry", "साथ ले जाने की सूची"),
    body: [
      t(lang, "Carry originals and two photocopies of each paper.", "हर कागज़ की मूल प्रति और दो फोटोकॉपी ले जाएँ।"),
      ...(helperIsWriting(c.facts)
        ? [t(lang, `${values(c).victim} signs the forms. If they are a child or cannot sign, ask the office who may sign for them.`, `फॉर्म पर ${values(c).victim} के हस्ताक्षर होंगे। अगर वे बच्चे हैं या साइन नहीं कर सकते, तो कार्यालय से पूछें कि उनकी जगह कौन साइन कर सकता है।`)]
        : []),
      "",
      ...(hit
        ? [t(lang, "[ ] Form I, signed", "[ ] फॉर्म I, हस्ताक्षर के साथ"), t(lang, "[ ] Form IV, signed", "[ ] फॉर्म IV, हस्ताक्षर के साथ")]
        : [t(lang, "[ ] Claim petition, checked by a lawyer", "[ ] दावा याचिका, वकील से जाँची हुई")]),
      ...rows,
      "",
      t(lang, "At the office", "कार्यालय में"),
      t(lang, "1. Hand in the file yourself. Haqdaar does not submit anything.", "1. फाइल खुद जमा करें। हक़दार कुछ भी जमा नहीं करता।"),
      t(lang, "2. Ask for a receipt with the date and the application number.", "2. तारीख और आवेदन संख्या वाली रसीद माँगें।"),
      t(lang, "3. Come back here and tell me the date. I will start the clocks.", "3. यहाँ लौटकर तारीख बताएँ। मैं समय गिनना शुरू करूँगा।"),
    ].join("\n"),
  };
}

/** The vehicle was found after a hit-and-run claim was handed in. The office has to know. */
function informOffice(c: CaseFile, submittedAt: string): Draft {
  const v = values(c);
  const { lang } = v;
  const filed = formatDate(submittedAt, lang);
  return {
    id: "inform_office",
    kind: "cover_letter",
    title: t(lang, "Letter to the claims office: the vehicle has been found", "दावा कार्यालय को पत्र: गाड़ी मिल गई है"),
    body: [
      `${t(lang, "To", "सेवा में")},`,
      t(lang, `The Claims Enquiry Officer (SDO / Tehsildar)\nFor the place of the accident: ${v.place}`, `दावा जाँच अधिकारी (एसडीओ / तहसीलदार)\nदुर्घटना की जगह: ${v.place}`),
      "",
      `${t(lang, "Date", "तारीख")}: ${v.today}`,
      `${t(lang, "Subject", "विषय")}: ${t(lang, `Vehicle identified, hit-and-run claim of ${v.victim}, FIR ${v.fir}`, `गाड़ी की पहचान हुई, ${v.victim} का हिट एंड रन दावा, एफआईआर ${v.fir}`)}`,
      "",
      `${t(lang, "Sir / Madam", "महोदय / महोदया")},`,
      "",
      t(
        lang,
        `On ${filed} I submitted a claim under the Hit and Run Scheme, 2022 for ${v.victim}. The vehicle in the accident of ${v.accidentDate} at ${v.place} has now been identified. Its number is ${v.vehicle}. I am preparing a claim before the Motor Accident Claims Tribunal.`,
        `मैंने ${filed} को ${v.victim} के लिए हिट एंड रन योजना, 2022 के तहत दावा जमा किया था। ${v.accidentDate} को ${v.place} में हुई दुर्घटना की गाड़ी की अब पहचान हो गई है। उसका नंबर ${v.vehicle} है। मैं मोटर दुर्घटना दावा अधिकरण के लिए दावा तैयार कर रहा/रही हूँ।`,
      ),
      "",
      t(
        lang,
        "Please record this on my application and tell me in writing what happens to it. As I undertook in Form IV, I will return any amount paid under the scheme if I am awarded other compensation.",
        "कृपया इसे मेरे आवेदन में दर्ज करें और लिखकर बताएँ कि आवेदन का आगे क्या होगा। फॉर्म IV में दिए वचन के अनुसार, कोई और मुआवज़ा मिलने पर मैं योजना से मिली राशि लौटा दूँगा/दूँगी।",
      ),
      "",
      `${v.own ? v.victim : v.claimant}`,
      `${t(lang, "Application number", "आवेदन संख्या")}: ${BLANK}    ${t(lang, "Mobile", "मोबाइल")}: ${BLANK}    ${t(lang, "Signature", "हस्ताक्षर")}: ${BLANK}`,
    ].join("\n"),
  };
}

export function formDrafts(c: CaseFile): Draft[] {
  if (c.route === "hit_and_run") return [formI(c), formIV(c), coverLetter(c), checklist(c)];
  if (c.route === "mact") {
    const changed = c.earlierClaim?.route === "hit_and_run" ? [informOffice(c, c.earlierClaim.submittedAt)] : [];
    return [petition(c), coverLetter(c), checklist(c), ...changed];
  }
  return [];
}

/** Letter asking an office for a paper the family does not have. */
export function requestLetter(c: CaseFile, type: DocType): Draft {
  const v = values(c);
  const { lang } = v;
  const fromPolice = type === "fir" || (type === "post_mortem" && v.hospital === BLANK);
  const to = fromPolice
    ? t(lang, `The Station House Officer\n${v.station}`, `थाना प्रभारी\n${v.station}`)
    : t(lang, `The Medical Superintendent\n${v.hospital}`, `चिकित्सा अधीक्षक\n${v.hospital}`) +
      (type === "post_mortem" ? t(lang, `\n\nCopy to: Station House Officer, ${v.station}`, `\n\nप्रतिलिपि: थाना प्रभारी, ${v.station}`) : "");
  const what = v.death
    ? t(lang, "died after a road accident", "की मृत्यु सड़क दुर्घटना के बाद हुई")
    : t(lang, "was injured in a road accident", "सड़क दुर्घटना में घायल हुए/हुईं");
  const who = v.own ? t(lang, "I am the injured person.", "मैं ही घायल व्यक्ति हूँ।") : t(lang, `I am the claimant (relation: ${v.relation}).`, `मैं दावेदार हूँ (रिश्ता: ${v.relation})।`);
  const name = docName(type, lang);
  return {
    id: `request_${type}`,
    kind: "cover_letter",
    title: t(lang, `Request for the missing paper: ${name}`, `छूटे हुए कागज़ का अनुरोध: ${name}`),
    body: [
      `${t(lang, "To", "सेवा में")},`,
      to,
      "",
      `${t(lang, "Date", "तारीख")}: ${v.today}`,
      `${t(lang, "Subject", "विषय")}: ${t(lang, `Copy of ${name}, ${v.victim}, FIR ${v.fir}`, `${name} की कॉपी, ${v.victim}, एफआईआर ${v.fir}`)}`,
      "",
      `${t(lang, "Sir / Madam", "महोदय / महोदया")},`,
      "",
      t(
        lang,
        `${v.victim} ${what} of ${v.accidentDate} at ${v.place}. The case is recorded as FIR ${v.fir} at ${v.station}. ${who}\n\nI need a certified copy of the ${name} to complete a compensation claim under the Motor Vehicles Act, 1988. Please issue the copy, or tell me in writing which office holds it.`,
        `${v.victim} ${what}। दुर्घटना की तारीख ${v.accidentDate}, जगह ${v.place}। मामला ${v.station} में एफआईआर ${v.fir} के रूप में दर्ज है। ${who}\n\nमोटर वाहन अधिनियम, 1988 के तहत मुआवज़े का दावा पूरा करने के लिए मुझे ${name} की प्रमाणित कॉपी चाहिए। कृपया कॉपी जारी करें, या लिखकर बताएँ कि यह किस कार्यालय के पास है।`,
      ),
      "",
      v.own ? v.victim : v.claimant,
      `${t(lang, "Mobile", "मोबाइल")}: ${BLANK}    ${t(lang, "Signature", "हस्ताक्षर")}: ${BLANK}`,
    ].join("\n"),
  };
}

/** One declaration covering every spelling found for each person. */
export function samePersonDeclaration(c: CaseFile): Draft | undefined {
  const conflicts = findNameConflicts(c.facts, c.documents);
  if (!conflicts.length) return undefined;
  const v = values(c);
  const { lang } = v;
  const people = (["victim", "claimant"] as const).flatMap((person) => {
    const own = conflicts.filter((x) => x.person === person);
    if (!own.length) return [];
    const { reference } = own[0];
    const all = [
      `"${reference.name}" (${docName(reference.where as DocType, lang)})`,
      ...own.map((x) => `"${x.name}" (${joinNames(x.where, lang)})`),
    ];
    return [
      t(
        lang,
        `${all.join(" and ")} are the names of one and the same person, the ${person === "victim" ? "victim of the accident" : "claimant"}.`,
        `${all.join(" और ")} एक ही व्यक्ति के नाम हैं, जो ${person === "victim" ? "दुर्घटना का पीड़ित" : "दावेदार"} है।`,
      ),
    ];
  });
  return {
    id: "same_person",
    kind: "undertaking",
    title: t(lang, "Same-person declaration for the name mismatch", "नाम के अंतर के लिए 'एक ही व्यक्ति' घोषणा पत्र"),
    body: [
      t(lang, "DECLARATION OF ONE AND THE SAME PERSON", "एक ही व्यक्ति होने का घोषणा पत्र"),
      "",
      t(lang, `I, ${v.own ? v.victim : v.claimant}, residing at ${v.claimantAddress}, solemnly declare:`, `मैं, ${v.own ? v.victim : v.claimant}, निवासी ${v.claimantAddress}, सत्यनिष्ठा से घोषणा करता/करती हूँ:`),
      "",
      ...people.map((line, i) => `${i + 1}. ${line}`),
      `${people.length + 1}. ${t(lang, "I make this declaration to support a road accident compensation claim.", "यह घोषणा सड़क दुर्घटना मुआवज़े के दावे के लिए है।")}`,
      "",
      `${t(lang, "Signature", "हस्ताक्षर")}: ${BLANK}    ${t(lang, "Date", "तारीख")}: ${BLANK}`,
      "",
      t(lang, "Sign this only before a notary. Confirm with the office whether it wants this on stamp paper.", "इस पर केवल नोटरी के सामने साइन करें। कार्यालय से पुष्टि करें कि क्या यह स्टाम्प पेपर पर चाहिए।"),
    ].join("\n"),
  };
}

const LETTER = /^escalation:([a-z_]+):(\d):(\d{4}-\d{2}-\d{2})$/;

/** Days to wait after the first letter before writing to the state body. Our own pacing, not a legal limit. */
const SECOND_LETTER_AFTER_DAYS = 15;

export interface EscalationStep {
  level: 1 | 2;
  id: string;
  /** An older letter that this one replaces, because it was never approved. */
  replaces?: string;
}

/** Which letter a late step needs today, if any. */
export function nextEscalation(c: CaseFile, clock: Clock): EscalationStep | undefined {
  if (clock.status !== "overdue" || clock.id === "file_petition") return undefined;
  const letters = c.drafts.flatMap((d) => {
    const [, clockId, level, date] = d.id.match(LETTER) ?? [];
    return clockId === clock.id ? [{ draft: d, level: Number(level), date }] : [];
  });
  const id = (level: 1 | 2) => `escalation:${clock.id}:${level}:${c.now}`;
  const last = letters.at(-1);
  if (!last) return { level: 1, id: id(1) };
  if (last.date === c.now) return undefined;
  if (!last.draft.approved) return { level: last.level as 1 | 2, id: id(last.level as 1 | 2), replaces: last.draft.id };
  const waited = daysBetween(last.date, c.now) >= SECOND_LETTER_AFTER_DAYS;
  const canGoUp = clock.id === "enquiry" || clock.id === "sanction";
  return last.level === 1 && waited && canGoUp ? { level: 2, id: id(2) } : undefined;
}

/** Letter about a step that has passed its date. */
export function escalationLetter(c: CaseFile, clock: Clock, step: EscalationStep): Draft {
  const v = values(c);
  const { lang } = v;
  const late = daysBetween(clock.dueAt, c.now);
  const due = formatDate(clock.dueAt, lang);
  const filed = formatDate(c.submittedAt, lang) || BLANK;
  const second = step.level === 2;
  const tribunal = clock.id === "tribunal_follow_up";

  const commissioner = t(
    lang,
    `The Claims Settlement Commissioner (District Magistrate / Collector)\nDistrict ${v.district}\n\nCopy to: Member-Secretary, District Road Safety Committee`,
    `दावा निपटान आयुक्त (ज़िला मजिस्ट्रेट / कलेक्टर)\nज़िला ${v.district}\n\nप्रतिलिपि: सदस्य सचिव, ज़िला सड़क सुरक्षा समिति`,
  );
  const state = t(
    lang,
    `The State Road Safety Council\n${c.facts.state ?? BLANK}\n\nCopy to: Claims Settlement Commissioner, District ${v.district}`,
    `राज्य सड़क सुरक्षा परिषद\n${c.facts.state ?? BLANK}\n\nप्रतिलिपि: दावा निपटान आयुक्त, ज़िला ${v.district}`,
  );
  const to =
    clock.id === "payment"
      ? t(lang, `General Insurance Council\nEmail: ${GI_COUNCIL.email}\nPhone: ${GI_COUNCIL.phone}`, `जनरल इंश्योरेंस काउंसिल\nईमेल: ${GI_COUNCIL.email}\nफोन: ${GI_COUNCIL.phone}`)
      : tribunal
        ? t(lang, `The Registrar\nMotor Accident Claims Tribunal, ${v.district}`, `रजिस्ट्रार\nमोटर दुर्घटना दावा अधिकरण, ${v.district}`)
        : second
          ? state
          : commissioner;

  const ask: Record<string, string> = {
    enquiry: t(
      lang,
      `The enquiry report was due within one month of the application (paragraph 21 of the scheme), by ${due}. It is ${days(late)} late. Please direct the Claims Enquiry Officer to send the report and tell me the date it is sent.`,
      `योजना के पैरा 21 के अनुसार जाँच रिपोर्ट आवेदन के एक महीने के अंदर, यानी ${due} तक आनी थी। इसमें ${late} दिन की देरी हो चुकी है। कृपया दावा जाँच अधिकारी को रिपोर्ट भेजने का निर्देश दें और भेजने की तारीख मुझे बताएँ।`,
    ),
    sanction: t(
      lang,
      `The sanction order was due, as far as possible, within 15 days of the enquiry report (paragraph 22(1) of the scheme), by ${due}. It is ${days(late)} late. Please issue the order in Form III, or give me the reason for the delay in writing.`,
      `योजना के पैरा 22(1) के अनुसार जाँच रिपोर्ट मिलने के 15 दिन के अंदर, जहाँ तक संभव हो, यानी ${due} तक मंज़ूरी का आदेश आना था। इसमें ${late} दिन की देरी हो चुकी है। कृपया फॉर्म III में आदेश जारी करें, या देरी का कारण लिखकर दें।`,
    ),
    payment: t(
      lang,
      `Payment was due within 15 days of the sanction order (paragraph 23(4) of the scheme), by ${due}. It is ${days(late)} late. The time can be extended by up to 30 days only with recorded reasons. Please pay the amount, or send me the recorded reasons.`,
      `योजना के पैरा 23(4) के अनुसार मंज़ूरी के आदेश के 15 दिन के अंदर, यानी ${due} तक भुगतान होना था। इसमें ${late} दिन की देरी हो चुकी है। कारण दर्ज करके ही यह समय 30 दिन तक बढ़ सकता है। कृपया भुगतान करें, या दर्ज किए गए कारण भेजें।`,
    ),
    tribunal_follow_up: t(
      lang,
      "Please tell me the case number and the next hearing date of my claim petition.",
      "कृपया मेरी दावा याचिका का केस नंबर और अगली सुनवाई की तारीख बताएँ।",
    ),
  };
  const secondAsk = t(
    lang,
    `I have already written to the Claims Settlement Commissioner. This step was due by ${due} and is ${days(late)} late. Paragraph 13A of the scheme lets the State Road Safety Council review the figures on pending claims and issue directions to district authorities. Please direct the district to finish this step and tell me the date.`,
    `मैं दावा निपटान आयुक्त को पहले ही लिख चुका/चुकी हूँ। यह चरण ${due} तक पूरा होना था और इसमें ${late} दिन की देरी है। योजना का पैरा 13A राज्य सड़क सुरक्षा परिषद को बाकी दावों के आँकड़ों की समीक्षा करने और ज़िला अधिकारियों को निर्देश देने का अधिकार देता है। कृपया ज़िले को यह चरण पूरा करने का निर्देश दें और तारीख बताएँ।`,
  );
  const title = tribunal
    ? t(lang, "Letter asking for the case number and hearing date", "केस नंबर और सुनवाई की तारीख पूछने का पत्र")
    : second
      ? t(lang, `Second letter, to the State Road Safety Council: ${clock.title}`, `दूसरा पत्र, राज्य सड़क सुरक्षा परिषद को: ${clock.title}`)
      : t(lang, `Reminder letter: ${clock.title}`, `याद दिलाने वाला पत्र: ${clock.title}`);
  const subject = tribunal
    ? t(lang, `Case number and next hearing date, claim of ${v.victim}, FIR ${v.fir}`, `केस नंबर और अगली सुनवाई की तारीख, ${v.victim} का दावा, एफआईआर ${v.fir}`)
    : t(lang, `Delay in the claim of ${v.victim}, FIR ${v.fir}, submitted on ${filed}`, `${v.victim} के दावे में देरी, एफआईआर ${v.fir}, जमा करने की तारीख ${filed}`);
  return {
    id: step.id,
    kind: "escalation",
    title,
    body: [
      `${t(lang, "To", "सेवा में")},`,
      to,
      "",
      `${t(lang, "Date", "तारीख")}: ${v.today}`,
      `${t(lang, "Subject", "विषय")}: ${subject}`,
      "",
      `${t(lang, "Sir / Madam", "महोदय / महोदया")},`,
      "",
      t(
        lang,
        `I submitted ${v.own ? "my compensation claim" : `a compensation claim for ${v.victim}`} on ${filed}. The accident happened on ${v.accidentDate} at ${v.place}.`,
        `मैंने ${filed} को ${v.own ? "अपने" : `${v.victim} के लिए`} मुआवज़े का दावा जमा किया। दुर्घटना ${v.accidentDate} को ${v.place} में हुई थी।`,
      ),
      "",
      second ? secondAsk : (ask[clock.id] ?? ""),
      "",
      v.own ? v.victim : v.claimant,
      `${t(lang, "Application number", "आवेदन संख्या")}: ${BLANK}    ${t(lang, "Mobile", "मोबाइल")}: ${BLANK}    ${t(lang, "Signature", "हस्ताक्षर")}: ${BLANK}`,
    ].join("\n"),
  };
}
