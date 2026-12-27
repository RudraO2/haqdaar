import type { CaseDocument, CaseFacts, DocType } from "@/lib/types";
import { victimApplies } from "./applicant";

/** partial: every word of the shorter name is in the longer one, as in Imran Ansari and Mohd Imran Ansari. */
export type NameVerdict = "match" | "spelling" | "partial" | "mismatch";

const HONORIFICS = new Set([
  "mr", "mrs", "ms", "miss", "shri", "shree", "sri", "sh", "smt", "km", "kumari", "dr", "late", "lt",
  "श्री", "श्रीमती", "स्व", "स्वर्गीय", "डॉ", "कुमारी", "सुश्री",
]);

/** Short forms that appear on Indian papers for the same word. */
const SAME_WORD: Record<string, string> = {
  mohd: "mohammad", md: "mohammad", mohammed: "mohammad", mohamad: "mohammad", muhammad: "mohammad",
  mohammad: "mohammad", muhammed: "mohammad", kr: "kumar", kum: "kumar", pd: "prasad", chd: "chand",
};

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th",
  ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh",
  म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", ळ: "l",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};
const SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
};

/** Bengali, Punjabi, Gujarati, Telugu and the other Indian scripts sit in Unicode in the same order as Devanagari. */
const toDevanagari = (text: string) =>
  text.replace(/[\u0980-\u0d7f]/g, (ch) => String.fromCharCode(0x0900 + (ch.charCodeAt(0) % 0x80)));

/** Rough Indian script to Latin, enough to compare names across scripts. */
export function toLatin(text: string): string {
  const chars = [...toDevanagari(text.normalize("NFC")).replace(/\u093c/g, "")];
  let out = "";
  chars.forEach((ch, i) => {
    const next = chars[i + 1];
    if (CONSONANTS[ch]) {
      out += CONSONANTS[ch];
      const wordEnds = !next || !/[\u0900-\u097f]/.test(next);
      if (!wordEnds && next !== "\u094d" && !SIGNS[next]) out += "a";
    } else if (VOWELS[ch]) out += VOWELS[ch];
    else if (SIGNS[ch]) out += SIGNS[ch];
    else if (ch === "ं" || ch === "ँ") out += "n";
    else if (ch !== "\u094d" && ch !== "ः") out += ch;
  });
  return out;
}

/** The person's own name: honorifics dropped, "S/o ..." cut off. */
export function nameWords(name: string): string[] {
  const own = name
    .toLowerCase()
    .replace(/\b(s\/o|d\/o|w\/o|c\/o|son of|daughter of|wife of|alias)\b.*$/u, " ")
    .replace(/(पुत्र|पुत्री|पत्नी)\s.*$/u, " ")
    .replace(/[^\p{L}\p{M}\s]/gu, " ");
  return own
    .split(/\s+/)
    .filter((w) => w && !HONORIFICS.has(w))
    .map(toLatin)
    .map((w) => SAME_WORD[w] ?? w);
}

/** In Latin letters, because nameWords writes Hindi words that way. */
const RELATIONS = new Set([
  "father", "dad", "papa", "mother", "mom", "mummy", "husband", "wife", "son", "daughter", "brother", "sister", "uncle", "aunt", "cousin", "friend",
  "child", "boy", "girl", "man", "woman", "person", "victim", "claimant", "self", "me", "my", "his", "her", "the", "a",
  "pita", "pitaji", "mata", "mataji", "pati", "patni", "beta", "bete", "beti", "bhai", "bhaiya", "bahan", "chacha", "chachi", "dada", "dadi",
  "mera", "mere", "meri",
]);

/** "My father" says who someone is to the family. It is not a name to put on a form. */
export const isOnlyRelation = (name: string): boolean => nameWords(name).every((word) => RELATIONS.has(word));

/** Collapses the usual spelling choices: Meena/Mina, Suneeta/Sunita, Wasim/Vasim. */
function soundKey(word: string): string {
  return word
    .replace(/ee|ea|ii|y$/g, "i").replace(/oo|ou/g, "u").replace(/aa/g, "a").replace(/w/g, "v")
    .replace(/ph/g, "f").replace(/sh/g, "s").replace(/th/g, "t").replace(/dh/g, "d").replace(/bh/g, "b")
    .replace(/z/g, "j").replace(/(.)\1+/g, "$1").replace(/(?<=.)a(?=.)/g, "").replace(/a$/g, "");
}

export function compareNames(a: string, b: string): NameVerdict {
  const left = nameWords(a);
  const right = nameWords(b);
  if (!left.length || !right.length) return "match";
  const key = (words: string[]) => [...words].sort().join(" ");
  if (key(left) === key(right)) return "match";
  const [l, r] = [left.map(soundKey), right.map(soundKey)];
  if (key(l) === key(r)) return "spelling";
  const [short, long] = l.length < r.length ? [l, r] : [r, l];
  return short.length < long.length && short.every((word) => long.includes(word)) ? "partial" : "mismatch";
}

export interface NameSeen {
  person: "victim" | "claimant";
  where: DocType | "family";
  name: string;
  documentId?: string;
}

const VICTIM_DOCS: DocType[] = [
  "fir", "death_certificate", "post_mortem", "discharge_summary", "injury_report", "hospital_bill", "victim_id",
];

/** Every place a victim or claimant name was read. */
export function namesSeen(facts: CaseFacts, documents: CaseDocument[]): NameSeen[] {
  const seen: NameSeen[] = [];
  // An injured person applies in their own name, so the passbook must be theirs.
  const payee = victimApplies(facts) ? "victim" : "claimant";
  const claimant = facts.relation === "self" ? "victim" : "claimant";
  if (facts.victimName) seen.push({ person: "victim", where: "family", name: facts.victimName });
  if (facts.claimantName) seen.push({ person: claimant, where: "family", name: facts.claimantName });
  for (const doc of documents) {
    const { fields } = doc;
    if (VICTIM_DOCS.includes(doc.type)) {
      const name = fields.victimName ?? (doc.type === "victim_id" ? fields.name : undefined);
      if (name) seen.push({ person: "victim", where: doc.type, name, documentId: doc.id });
    }
    if (doc.type === "claimant_id" && fields.name) {
      seen.push({ person: "claimant", where: doc.type, name: fields.name, documentId: doc.id });
    }
    if (doc.type === "bank_passbook" && fields.accountHolder) {
      seen.push({ person: payee, where: doc.type, name: fields.accountHolder, documentId: doc.id });
    }
  }
  return seen;
}

export interface NameConflict {
  person: "victim" | "claimant";
  verdict: Exclude<NameVerdict, "match">;
  reference: NameSeen;
  /** The other spelling, and every paper that carries it. */
  name: string;
  where: DocType[];
}

/**
 * Papers whose name shares no word with the person the family named. That is
 * usually the wrong photo, not a spelling problem.
 */
export function papersOfSomeoneElse(facts: CaseFacts, documents: CaseDocument[]): NameSeen[] {
  const seen = namesSeen(facts, documents);
  return (["victim", "claimant"] as const).flatMap((person) => {
    const said = seen.find((s) => s.person === person && s.where === "family");
    if (!said) return [];
    const known = nameWords(said.name).map(soundKey);
    return seen.filter((s) => s.person === person && s.where !== "family" && !nameWords(s.name).some((w) => known.includes(soundKey(w))));
  });
}

/** Papers that belong to this case. A paper about somebody else is kept in view but never used. */
export function usableDocuments(facts: CaseFacts, documents: CaseDocument[]): CaseDocument[] {
  const strangers = new Set(papersOfSomeoneElse(facts, documents).map((s) => s.documentId));
  return documents.filter((d) => !strangers.has(d.id));
}

/**
 * The ID card is the reference when there is one, because offices check every
 * other paper against it. Otherwise the first name seen is.
 */
export function findNameConflicts(facts: CaseFacts, documents: CaseDocument[]): NameConflict[] {
  const seen = namesSeen(facts, usableDocuments(facts, documents));
  const conflicts: NameConflict[] = [];
  for (const person of ["victim", "claimant"] as const) {
    const all = seen.filter((s) => s.person === person);
    const idType = person === "victim" ? "victim_id" : "claimant_id";
    const papers = all.filter((s) => s.where !== "family");
    const reference = all.find((s) => s.where === idType) ?? papers[0];
    if (!reference) continue;
    for (const other of papers) {
      if (other === reference) continue;
      const verdict = compareNames(reference.name, other.name);
      if (verdict === "match") continue;
      const same = conflicts.find((c) => c.person === person && compareNames(c.name, other.name) === "match");
      if (same) same.where.push(other.where as DocType);
      else conflicts.push({ person, verdict, reference, name: other.name, where: [other.where as DocType] });
    }
  }
  return conflicts;
}
