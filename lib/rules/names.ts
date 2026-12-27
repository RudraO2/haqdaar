import type { CaseDocument, CaseFacts, DocType } from "@/lib/types";

export type NameVerdict = "match" | "spelling" | "mismatch";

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

/** Rough Devanagari to Latin, enough to compare names across scripts. */
export function toLatin(text: string): string {
  const chars = [...text.normalize("NFC").replace(/\u093c/g, "")];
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
  if (key(left.map(soundKey)) === key(right.map(soundKey))) return "spelling";
  return "mismatch";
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
  // An injured person who claims for themselves is both, so the passbook is checked against the same ID.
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
      seen.push({ person: claimant, where: doc.type, name: fields.accountHolder, documentId: doc.id });
    }
  }
  return seen;
}

export interface NameConflict {
  person: "victim" | "claimant";
  verdict: Exclude<NameVerdict, "match">;
  reference: NameSeen;
  other: NameSeen;
}

/**
 * The ID card is the reference when there is one, because offices check every
 * other paper against it. Otherwise the first name seen is.
 */
export function findNameConflicts(facts: CaseFacts, documents: CaseDocument[]): NameConflict[] {
  const seen = namesSeen(facts, documents);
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
      if (verdict !== "match") conflicts.push({ person, verdict, reference, other });
    }
  }
  return conflicts;
}
