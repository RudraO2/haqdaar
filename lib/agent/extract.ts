import type { CaseFacts } from "@/lib/types";
import { addDays, latinDigits, parseDate } from "@/lib/rules/dates";

/**
 * Finds the obvious facts in a message without a model. Used only when no
 * model answers. It stays silent when unsure, and the agent then asks.
 */
const NAME = "([A-Z][a-z]+(?:\\s+[A-Z][a-z]+){0,3})";
const HINDI_NAME = "([\\u0900-\\u097f]+(?:\\s+[\\u0900-\\u097f]+){0,2}?)";

export function extractFacts(message: string, now: string): Partial<Record<keyof CaseFacts, unknown>> {
  const text = latinDigits(message);
  const facts: Partial<Record<keyof CaseFacts, unknown>> = {};

  const relation = text.match(/\bmy (husband|wife|son|daughter|father|mother|brother|sister|uncle|aunt)\b/i);
  const claimant =
    text.match(new RegExp(`(?:[Mm]y name is|I am|I'm)(?: (?:his|her|the|their) [a-z]+,?)? ${NAME}`)) ?? text.match(new RegExp(`मेरा नाम ${HINDI_NAME} (?:है|हूँ|हूं)`));
  const victim =
    text.match(new RegExp(`\\b[Mm]y (?:husband|wife|son|daughter|father|mother|brother|sister|uncle|aunt),? ${NAME}`)) ??
    text.match(new RegExp(`मेरे (?:पति|पिता|भाई|बेटे|चाचा) ${HINDI_NAME} (?:की|को|का|कल|आज)`)) ??
    text.match(new RegExp(`मेरी (?:पत्नी|माँ|बहन|बेटी) ${HINDI_NAME} (?:की|को|का|कल|आज)`));
  if (claimant) facts.claimantName = claimant[1];
  if (victim) facts.victimName = victim[1];

  const inverse: Record<string, string> = {
    husband: "wife", wife: "husband", son: "parent", daughter: "parent", father: "child", mother: "child",
    brother: "sibling", sister: "sibling", uncle: "relative", aunt: "relative",
  };
  if (relation) facts.relation = inverse[relation[1].toLowerCase()];
  else if (/मेरे पति/.test(text)) facts.relation = "पत्नी";
  else if (/मेरी पत्नी/.test(text)) facts.relation = "पति";

  // "My leg is broken" or "a car hit me": the injured person is the one writing.
  const self =
    /\b(?:hit|knocked|injured|struck) (?:me|my (?:scooter|bike|motorcycle|cycle|car|auto))\b|\bI (?:was|got) (?:hit|injured|hurt|knocked)|\bmy (?:leg|arm|hand|head|knee|hip|back|foot|shoulder)\b/i.test(text) ||
    /(मुझे .*(?:टक्कर|चोट)|मेरा (?:पैर|हाथ|सिर)|मेरे (?:पैर|हाथ|सिर))/.test(text);
  if (self && !relation && !facts.victimName) {
    facts.relation = "self";
    if (facts.claimantName) facts.victimName = facts.claimantName;
  }

  if (/\b(died|dead|death|passed away|killed|no more)\b/i.test(text) || /(मौत|मृत्यु|देहांत|गुज़र गए|गुजर गए|नहीं रहे)/.test(text)) facts.severity = "death";
  else if (/\b(fractur|broken|broke|surgery|operation|icu|serious|grievous|head injury)/i.test(text) || /(फ्रैक्चर|टूट|ऑपरेशन|गंभीर|आईसीयू)/.test(text)) facts.severity = "grievous";

  if (/\b(fled|ran away|drove off|drove away|did not stop|didn't stop|hit and run|unknown vehicle|no one saw|nobody (?:saw|noted))/i.test(text) || /(भाग गया|भाग गई|भाग गयी|फरार|अज्ञात|पता नहीं चला)/.test(text)) facts.vehicleKnown = false;
  else if (/\b[A-Z]{2}[\s-]?\d{1,2}[\s-]?[A-Z]{1,3}[\s-]?\d{4}\b/.test(text) || /(driver (?:was )?(?:caught|stopped|arrested)|गाड़ी का नंबर)/i.test(text)) facts.vehicleKnown = true;

  if (/\b(hospital|admitted|icu)\b/i.test(text) || /(अस्पताल|भर्ती)/.test(text)) facts.hospitalised = true;

  const date = parseDate(text);
  if (date) facts.accidentDate = date;
  else if (/\b(yesterday|last night)\b/i.test(text) || /कल/.test(text)) facts.accidentDate = addDays(now, -1);
  else if (/\b(today|just now|this morning|an hour ago|hours? ago)\b/i.test(text) || /(आज|अभी|घंटे? पहले)/.test(text)) facts.accidentDate = now;

  const place = text.match(/\b(?:near|at) ([A-Z][\w-]*(?:[\s,]+(?:[A-Z][\w-]*|on|NH-?\d+|crossing|road|chowk|highway|toll|bypass|bridge|junction|market)){0,5})/) ?? text.match(/([\u0900-\u097f]+) के पास/);
  if (place) facts.accidentPlace = place[1].replace(/[\s,]+on$/, "").trim();
  const district = text.match(/\b([A-Z][a-z]+) district\b/) ?? text.match(/ज़?जि?ला ([\u0900-\u097f]+)/);
  if (district) facts.district = district[1];
  return facts;
}
