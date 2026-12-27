import { keepAmounts, languageOf, type Lang } from "@/lib/languages";
import { latinDigits } from "@/lib/rules/dates";
import { translateByModel, translateText } from "./sarvam";

/**
 * The agent works in English, so that its amounts, dates and claims can be
 * checked. For a family that uses another language, their words are translated
 * on the way in and the checked reply on the way out.
 */

/** Languages the open models write badly. Sarvam's own translator goes first for these. */
const SMALLER: Lang[] = ["mai-IN", "kok-IN", "sd-IN", "doi-IN", "ks-IN", "brx-IN", "mni-IN", "sat-IN", "sa-IN"];

const numbers = (text: string) => (latinDigits(text).replace(/(?<=\d),(?=\d)/g, "").match(/\d+/g) ?? []).map(Number);

/** Every number must survive, and no new amount or year may appear. "Two papers" may become "2 papers". */
export function sameNumbers(before: string, after: string): boolean {
  const [had, has] = [numbers(before), numbers(after)];
  return had.every((n) => has.includes(n)) && has.every((n) => n <= 12 || had.includes(n));
}

/** Sarvam writes Sindhi in Devanagari. The open model would pick the other script. */
const inWords = (lang: Lang) => (lang === "sd-IN" ? "Sindhi (Devanagari script)" : languageOf(lang).english);

async function translate(text: string, from: Lang, to: Lang, signal?: AbortSignal): Promise<string> {
  const smaller = SMALLER.includes(from) || SMALLER.includes(to);
  const byModel = () => translateByModel(text, inWords(from), inWords(to), signal);
  const byTranslator = () => translateText(text, from, to, signal);
  let failure: unknown;
  for (const run of smaller ? [byTranslator, byModel] : [byModel, byTranslator]) {
    try {
      const out = (await run()).trim();
      // A translation that changes an amount or a date is worse than none.
      if (out && sameNumbers(text, out)) return latinDigits(out);
    } catch (error) {
      failure = error;
      if (signal?.aborted) break;
    }
  }
  throw failure ?? new Error("The translation changed a number");
}

export const toEnglish = (text: string, from: Lang, signal?: AbortSignal) => translate(text, from, "en-IN", signal);
export const fromEnglish = async (text: string, to: Lang, signal?: AbortSignal) => keepAmounts(to, await translate(text, "en-IN", to, signal));
