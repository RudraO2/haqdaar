import type { Lang, Route } from "@/lib/types";
import { BASIS, GI_COUNCIL, HIT_AND_RUN_AMOUNT, NO_FAULT_AMOUNT, RAHAT, type LegalBasis } from "@/lib/rules/scheme";
import { rupees, t } from "@/lib/rules/text";

/** Verified answers the agent may quote. Anything not here gets "confirm with the office". */
const RULES = {
  hit_and_run_amount: {
    en: `Death: ${rupees(HIT_AND_RUN_AMOUNT.death)}. Grievous injury: ${rupees(HIT_AND_RUN_AMOUNT.grievous)}. Since 2 March 2026 treatment cost is not deducted.`,
    hi: `मृत्यु: ${rupees(HIT_AND_RUN_AMOUNT.death)}। गंभीर चोट: ${rupees(HIT_AND_RUN_AMOUNT.grievous)}। 2 मार्च 2026 से इलाज का खर्च नहीं काटा जाता।`,
    basis: BASIS.hitAndRun,
  },
  who_can_apply: {
    en: "The injured person, or the legal representative of the person who died.",
    hi: "घायल व्यक्ति, या मृत व्यक्ति का कानूनी प्रतिनिधि।",
    basis: BASIS.hitAndRun,
  },
  where_to_submit: {
    en: "Claims Enquiry Officer (SDO or Tehsildar) of the sub-division or taluka where the accident happened. The rules also allow electronic filing, but no public self-filing link was found. Confirm with the office.",
    hi: "जहाँ दुर्घटना हुई उस उपखंड या तालुका के दावा जाँच अधिकारी (एसडीओ या तहसीलदार) के पास। नियम इलेक्ट्रॉनिक आवेदन की भी अनुमति देते हैं, पर कोई सार्वजनिक लिंक नहीं मिला। कार्यालय से पुष्टि करें।",
    basis: BASIS.hitAndRun,
  },
  hit_and_run_time_limit: {
    en: "The scheme text we read has no time limit for the family to apply. Do not rely on that. Apply soon and confirm with the office.",
    hi: "योजना के जो नियम हमने पढ़े उनमें परिवार के आवेदन की कोई समय सीमा नहीं मिली। इस पर निर्भर न रहें। जल्दी आवेदन करें और कार्यालय से पुष्टि करें।",
    basis: { ...BASIS.hitAndRun, verified: false },
  },
  office_time: {
    en: "Enquiry report: 1 month from the application. Sanction: 15 days from the report, as far as possible. Payment: 15 days from the sanction order, up to 30 days more with recorded reasons.",
    hi: "जाँच रिपोर्ट: आवेदन से 1 महीना। मंज़ूरी: रिपोर्ट से 15 दिन, जहाँ तक संभव हो। भुगतान: मंज़ूरी के आदेश से 15 दिन, कारण दर्ज करके 30 दिन तक और।",
    basis: BASIS.payment,
  },
  refund: {
    en: "If you later receive other compensation for the same accident, such as a tribunal award, the hit-and-run amount must be refunded. Form IV is that promise.",
    hi: "अगर बाद में इसी दुर्घटना के लिए कोई और मुआवज़ा मिले, जैसे अधिकरण का फैसला, तो हिट एंड रन की राशि लौटानी होती है। फॉर्म IV यही वचन है।",
    basis: BASIS.refund,
  },
  vehicle_found_later: {
    en: "If the vehicle is identified, the claim moves to the Motor Accident Claims Tribunal and the hit-and-run scheme no longer applies. Any hit-and-run money already received is refunded once other compensation is paid.",
    hi: "गाड़ी की पहचान हो जाए तो दावा मोटर दुर्घटना दावा अधिकरण में जाता है और हिट एंड रन योजना लागू नहीं रहती। हिट एंड रन का जो पैसा मिल चुका हो, वह दूसरा मुआवज़ा मिलने पर लौटाना होता है।",
    basis: BASIS.refund,
  },
  no_fault_amount: {
    en: `Owner or insurer pays a fixed amount without proof of fault. Death: ${rupees(NO_FAULT_AMOUNT.death)}. Grievous injury: ${rupees(NO_FAULT_AMOUNT.grievous)}. Confirm with a lawyer whether accepting it closes the section 166 claim.`,
    hi: `मालिक या बीमा कंपनी गलती साबित किए बिना तय राशि देती है। मृत्यु: ${rupees(NO_FAULT_AMOUNT.death)}। गंभीर चोट: ${rupees(NO_FAULT_AMOUNT.grievous)}। वकील से पुष्टि करें कि इसे लेने से धारा 166 का दावा बंद तो नहीं होता।`,
    basis: BASIS.noFault,
  },
  tribunal_where_to_file: {
    en: "The claim petition goes to the Motor Accident Claims Tribunal under section 166. Which district's tribunal you may choose depends on where the accident happened and where you live. Confirm that with the tribunal office or a lawyer.",
    hi: "दावा याचिका धारा 166 के तहत मोटर दुर्घटना दावा अधिकरण में जाती है। किस ज़िले के अधिकरण में दाखिल कर सकते हैं, यह दुर्घटना की जगह और आपके पते पर निर्भर करता है। अधिकरण कार्यालय या वकील से पुष्टि करें।",
    basis: { ...BASIS.tribunalLimit, text: "Section 166, Motor Vehicles Act 1988", verified: false },
  },
  tribunal_decision_time: {
    en: "We have no verified time limit for the tribunal to decide. Ask the tribunal office for the next hearing date.",
    hi: "अधिकरण के फैसले की कोई जाँची हुई समय सीमा हमारे पास नहीं है। अधिकरण कार्यालय से अगली सुनवाई की तारीख पूछें।",
    basis: { ...BASIS.tribunalLimit, text: "No verified time limit", verified: false },
  },
  tribunal_time_limit: {
    en: "File within 6 months of the accident. If late, file anyway and see a lawyer: up to 12 more months is allowed for good reason, and a Supreme Court interim order currently stops dismissal for delay.",
    hi: "दुर्घटना के 6 महीने के अंदर दाखिल करें। देर हो जाए तो भी दाखिल करें और वकील से मिलें: ठोस कारण होने पर 12 महीने तक और मिल सकते हैं, और सुप्रीम कोर्ट का अंतरिम आदेश अभी देरी के कारण खारिज करने से रोकता है।",
    basis: BASIS.tribunalLimit,
  },
  cashless_treatment: {
    en: `PM RAHAT: cashless treatment up to ${rupees(RAHAT.cap)} per victim for 7 days from the accident, on any road. Police must confirm the accident within 24 hours, or 48 hours if life is at risk. Dial 112 for the nearest listed hospital.`,
    hi: `PM RAHAT: किसी भी सड़क पर दुर्घटना से 7 दिन तक, हर पीड़ित को ${rupees(RAHAT.cap)} तक का कैशलेस इलाज। पुलिस को 24 घंटे में (जान का खतरा हो तो 48 घंटे में) पुष्टि करनी होती है। नज़दीकी सूचीबद्ध अस्पताल के लिए 112 डायल करें।`,
    basis: BASIS.rahat,
  },
  fir_copy: {
    en: "The victim and the person who reported the accident are entitled to a free copy of the FIR.",
    hi: "पीड़ित और रिपोर्ट लिखवाने वाले को एफआईआर की कॉपी मुफ़्त पाने का अधिकार है।",
    basis: BASIS.firCopy,
  },
  gi_council_contact: {
    en: `GI Council hit-and-run desk: ${GI_COUNCIL.email}, ${GI_COUNCIL.phone}.`,
    hi: `जीआई काउंसिल हिट एंड रन डेस्क: ${GI_COUNCIL.email}, ${GI_COUNCIL.phone}।`,
    basis: BASIS.payment,
  },
} satisfies Record<string, { en: string; hi: string; basis: LegalBasis }>;

export type RuleTopic = keyof typeof RULES;
export const RULE_TOPICS = Object.keys(RULES) as RuleTopic[];

/** On the tribunal route the hit-and-run rules do not apply, so the same question gets the tribunal answer. */
const ON_TRIBUNAL_ROUTE: Partial<Record<RuleTopic, RuleTopic>> = {
  hit_and_run_amount: "no_fault_amount",
  where_to_submit: "tribunal_where_to_file",
  office_time: "tribunal_decision_time",
  hit_and_run_time_limit: "tribunal_time_limit",
};

export function lookUpRule(asked: RuleTopic, route: Route, lang: Lang): { rule: string; source: string; confirm: boolean } {
  const topic = route === "mact" ? (ON_TRIBUNAL_ROUTE[asked] ?? asked) : asked;
  const { en, hi, basis } = RULES[topic];
  return { rule: t(lang, en, hi), source: basis.text, confirm: !basis.verified };
}
