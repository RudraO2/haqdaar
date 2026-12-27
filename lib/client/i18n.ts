import { keepAmounts, workingLang, type Lang } from "@/lib/languages";
import { setLocaliser } from "@/lib/rules/text";

/**
 * Labels and rule texts in the languages beyond English and Hindi. The files
 * in public/i18n were translated once with scripts/i18n.mts, so nothing here
 * calls a model. Keys are the English texts; {0}, {1} stand for the values.
 */
interface Catalogue {
  exact: Record<string, string>;
  patterns: { shape: RegExp; text: string }[];
}

const loaded = new Map<Lang, Catalogue>();
const DATE = /\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\b/g;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function loadLanguage(lang: Lang): Promise<void> {
  if (workingLang(lang) === lang || loaded.has(lang)) return;
  const res = await fetch(`/i18n/${lang}.json`);
  if (!res.ok) throw new Error(`No labels for ${lang}`);
  const exact = (await res.json()) as Record<string, string>;
  const patterns = Object.entries(exact)
    .filter(([key]) => /\{\d\}/.test(key))
    // The pattern with the most fixed text is the most specific one.
    .sort(([a], [b]) => b.replace(/\{\d\}/g, "").length - a.replace(/\{\d\}/g, "").length)
    .map(([key, text]) => ({ shape: new RegExp(`^${key.split(/\{\d\}/).map(escape).join("([\\s\\S]+?)")}$`), text }));
  loaded.set(lang, { exact, patterns });
}

/** Translates a text the rules wrote in English. Names and anything unknown stay as they are. */
export function localise(lang: Lang, text: string): string {
  const labels = loaded.get(lang);
  if (!labels || !text) return text;
  if (Object.hasOwn(labels.exact, text)) return labels.exact[text];
  if (Object.hasOwn(labels.exact, text.toLowerCase())) return labels.exact[text.toLowerCase()];

  for (const { shape, text: translated } of labels.patterns) {
    const values = shape.exec(text);
    if (values) return translated.replace(/\{(\d)\}/g, (_, n: string) => localise(lang, values[Number(n) + 1] ?? ""));
  }
  const pair = /^([^:,]{3,40}): ([\s\S]+)$/.exec(text);
  if (pair && Object.hasOwn(labels.exact, pair[1])) return `${labels.exact[pair[1]]}: ${localise(lang, pair[2])}`;

  const list = text.split(/, | and /);
  if (list.length > 1 && list.some((item) => localise(lang, item) !== item)) return list.map((item) => localise(lang, item)).join(", ");
  return text
    .replace(/\(([^()]+)\)/g, (_, inner: string) => `(${localise(lang, inner)})`)
    .replace(DATE, (_, day: string, month: string, year: string) => `${day} ${labels.exact[month] ?? month} ${year}`);
}

setLocaliser((lang, english) => keepAmounts(lang, localise(lang, english)));
