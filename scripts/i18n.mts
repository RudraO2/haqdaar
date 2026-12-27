/**
 * Translates the labels once and saves them in public/i18n/<language>.json.
 *
 *   node --import ./tests/register.mjs scripts/i18n.mts            all languages, new texts only
 *   node --import ./tests/register.mjs scripts/i18n.mts ta-IN bn-IN
 *   node --import ./tests/register.mjs scripts/i18n.mts --list     show the texts, call nothing
 *
 * The English and Hindi texts are read from the source code, so nothing has to
 * be kept in step by hand. Needs SARVAM_API_KEY.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { LANGUAGES, type Lang } from "@/lib/languages";
import { latinDigits } from "@/lib/rules/dates";
import { HINDI_WORDS } from "@/lib/rules/drafts";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public/i18n");
const SOURCES = [
  "lib/rules/text.ts", "lib/rules/dates.ts", "lib/rules/route.ts", "lib/rules/money.ts", "lib/rules/checklist.ts", "lib/rules/clocks.ts",
  "lib/rules/summary.ts", "lib/rules/scheme.ts", "lib/rules/drafts.ts", "lib/agent/tools.ts", "lib/agent/run.ts", "lib/client/presentation.ts",
  "components/shared.tsx", "components/workspace.tsx", "components/case-file.tsx", "components/drafts.tsx", "components/trace.tsx",
  "components/voice.tsx", "components/sample-papers.tsx", "app/page.tsx", "app/case/page.tsx",
];
/** Texts that do not appear next to a Hindi version in the code. */
const EXTRA: [string, string][] = [
  ["The driver fled. The law still owes this family {0}.", "ड्राइवर भाग गया। फिर भी इस परिवार का कानूनी हक़ है {0}।"],
  ["Please wait a few minutes before retrying.", "कुछ मिनट रुकें और फिर कोशिश करें।"],
  ["This file is too large. Choose a smaller photo.", "फ़ाइल बहुत बड़ी है। छोटी फ़ाइल चुनें।"],
  ["Something went wrong. Please try again.", "कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश करें।"],
  ...Object.entries(HINDI_WORDS),
];
const SCRIPTS: Partial<Record<Lang, string>> = {
  "bn-IN": "Bengali", "as-IN": "Bengali", "te-IN": "Telugu", "ta-IN": "Tamil", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam",
  "od-IN": "Oriya", "pa-IN": "Gurmukhi", "ur-IN": "Arabic", "ks-IN": "Arabic", "mni-IN": "Meetei_Mayek", "sat-IN": "Ol_Chiki",
};

/** The open model mixes up scripts in these, so Sarvam's own translator does them. */
const BY_TRANSLATOR: Lang[] = ["mni-IN", "sat-IN", "brx-IN"];

/** "Compensation" is the word this app is about, and the model sometimes writes "aid" or "stipend" instead. */
const COMPENSATION: Partial<Record<Lang, string>> = {
  "bn-IN": "ক্ষতিপূরণ", "as-IN": "ক্ষতিপূৰণ", "te-IN": "పరిహారం", "ta-IN": "இழப்பீடு", "gu-IN": "વળતર", "kn-IN": "ಪರಿಹಾರ", "ml-IN": "നഷ്ടപരിഹാരം",
  "mr-IN": "नुकसानभरपाई", "od-IN": "କ୍ଷତିପୂରଣ", "pa-IN": "ਮੁਆਵਜ਼ਾ", "ur-IN": "معاوضہ", "ne-IN": "क्षतिपूर्ति",
};

type Part = string | { slot: string };

/** Every wording an expression can produce, with slots where a value goes. */
function wordings(node: ts.Expression): Part[][] {
  if (ts.isParenthesizedExpression(node)) return wordings(node.expression);
  if (ts.isStringLiteralLike(node)) return [[node.text]];
  if (ts.isConditionalExpression(node)) return [...wordings(node.whenTrue), ...wordings(node.whenFalse)];
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return wordings(node.left).flatMap((l) => wordings(node.right).map((r) => [...l, ...r]));
  }
  if (ts.isTemplateExpression(node)) {
    return [[node.head.text, ...node.templateSpans.flatMap((span): Part[] => [{ slot: span.expression.getText() }, span.literal.text])]];
  }
  return [[{ slot: node.getText() }]];
}

function toKey(parts: Part[], slots: string[]): string {
  return parts
    .map((part) => {
      if (typeof part === "string") return part;
      if (!slots.includes(part.slot)) slots.push(part.slot);
      return `{${slots.indexOf(part.slot)}}`;
    })
    .join("");
}

async function texts(): Promise<Map<string, string>> {
  const found = new Map<string, string>(EXTRA);
  const add = (en: ts.Expression, hi: ts.Expression) => {
    const hindi = wordings(hi);
    wordings(en).forEach((parts, i) => {
      const slots: string[] = [];
      const key = toKey(parts, slots);
      if (/[A-Za-z]{2}/.test(key.replace(/\{\d\}/g, ""))) found.set(key, toKey(hindi[Math.min(i, hindi.length - 1)], slots));
    });
    // Words chosen inside a slot, such as "deceased" or "injured".
    const inside = (node: ts.Node) => {
      if (ts.isConditionalExpression(node)) {
        for (const parts of wordings(node)) if (parts.length === 1 && typeof parts[0] === "string" && /[A-Za-z]{2}/.test(parts[0])) found.set(parts[0], found.get(parts[0]) ?? "");
      }
      node.forEachChild(inside);
    };
    if (ts.isTemplateExpression(en)) en.templateSpans.forEach((span) => inside(span.expression));
  };
  for (const file of SOURCES) {
    const source = ts.createSourceFile(file, await readFile(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true);
    const titlesOnly = file.endsWith("drafts.ts");
    const visit = (node: ts.Node, inTitle: boolean) => {
      const wanted = !titlesOnly || inTitle;
      if (wanted && ts.isCallExpression(node) && /^(t|say)$/.test(node.expression.getText()) && !node.arguments.some(ts.isSpreadElement)) {
        const [en, hi] = node.arguments.slice(-2);
        if (hi) add(en, hi);
      } else if (wanted && ts.isArrayLiteralExpression(node) && node.elements.length === 2 && /[\u0900-\u097f]/.test(node.elements[1].getText())) {
        const [en, hi] = node.elements;
        if (!ts.isCallExpression(en) && !ts.isArrayLiteralExpression(en)) add(en, hi);
      } else if (wanted && ts.isObjectLiteralExpression(node)) {
        const prop = (name: string) => node.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer;
        const [en, hi] = [prop("en"), prop("hi")];
        if (en && hi) add(en, hi);
      }
      const isTitle = (ts.isPropertyAssignment(node) || ts.isVariableDeclaration(node)) && node.name.getText() === "title";
      node.forEachChild((child) => visit(child, inTitle || isTitle));
    };
    visit(source, false);
  }
  return found;
}

const slotsOf = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join("");
const numbersOf = (text: string) => (latinDigits(text.replace(/\{\d\}/g, "")).replace(/(?<=\d),(?=\d)/g, "").match(/\d+/g) ?? []).sort().join(" ");

function usable(lang: Lang, key: string, value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  if (slotsOf(key) !== slotsOf(value) || numbersOf(key) !== numbersOf(value)) return false;
  const script = new RegExp(`\\p{Script=${SCRIPTS[lang] ?? "Devanagari"}}`, "u");
  return script.test(value) || /^[A-Z ()/]+$/.test(key);
}

async function ask(lang: Lang, batch: [string, string][]): Promise<Record<string, string>> {
  const language = LANGUAGES.find((l) => l.code === lang)!;
  const { name } = language;
  const english = lang === "sd-IN" ? "Sindhi, written in the Devanagari script," : language.english;
  const prompt = `These are labels and short help texts of an app that helps families in India claim compensation after a road accident. Translate each "en" into ${english} (${name}), in simple everyday words that a villager understands, in the usual script. "hi" is the Hindi version, use it to understand the meaning and tone.

Rules:
- Keep {0}, {1}, {2} exactly as they are. They stand for names, dates and amounts. Put them where ${english} grammar needs them.
- Keep numbers in digits 0-9. Keep Haqdaar, FIR, IFSC, PM RAHAT, MLC, MACT, SDO, 112 and .ics as they are.
- Buttons and titles stay short.${COMPENSATION[lang] ? `\n- "Compensation" is "${COMPENSATION[lang]}" (with the right ending). Never write "aid", "help" or "stipend" for it.` : ""}
- Answer with one JSON object only: the "n" of each item as key, the translation as value.

${JSON.stringify(batch.map(([en, hi], n) => ({ n, en, ...(hi && { hi }) })))}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch("https://api.sarvam.ai/v2/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "api-subscription-key": process.env.SARVAM_API_KEY ?? "" },
      body: JSON.stringify({ model: "gemma4", reasoning_effort: "none", max_tokens: 12_000, temperature: 0.2, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(180_000),
    }).catch(() => undefined);
    if (res?.status === 429 || !res || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 4_000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Sarvam answered ${res.status}`);
    const reply = ((await res.json()) as { choices: { message: { content: string } }[] }).choices[0].message.content;
    try {
      const json = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)) as Record<string, unknown>;
      const good: Record<string, string> = {};
      batch.forEach(([en], n) => {
        const value = json[String(n)];
        if (usable(lang, en, value)) good[en] = latinDigits(value.trim());
      });
      return good;
    } catch {
      // Cut off or not JSON: ask again.
    }
  }
  return {};
}

/** Sarvam's translator takes plain text, so labels go in as lines and must come back as the same number of lines. */
async function askTranslator(lang: Lang, batch: [string, string][]): Promise<Record<string, string>> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch("https://api.sarvam.ai/translate", {
      method: "POST",
      headers: { "content-type": "application/json", "api-subscription-key": process.env.SARVAM_API_KEY ?? "" },
      body: JSON.stringify({ input: batch.map(([en]) => en).join("\n"), source_language_code: "en-IN", target_language_code: lang, model: "sarvam-translate:v1" }),
      signal: AbortSignal.timeout(60_000),
    }).catch(() => undefined);
    if (res?.status === 429 || !res || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 4_000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Sarvam answered ${res.status}`);
    const lines = ((await res.json()) as { translated_text: string }).translated_text.split("\n").map((line) => line.trim());
    if (lines.length !== batch.length) return {};
    return Object.fromEntries(batch.flatMap(([en], n) => (usable(lang, en, lines[n]) ? [[en, latinDigits(lines[n])]] : [])));
  }
  return {};
}

const all = await texts();
const args = process.argv.slice(2);
if (args.includes("--list")) {
  for (const [en, hi] of all) console.log(`${en}\n    ${hi}`);
  console.log(`${all.size} texts, ${[...all.keys()].join("").length} characters`);
  process.exit(0);
}
await mkdir(out, { recursive: true });
const wanted = LANGUAGES.map((l) => l.code).filter((c) => c !== "en-IN" && c !== "hi-IN" && (!args.length || args.includes(c)));
await Promise.all(
  wanted.map(async (lang) => {
    const file = path.join(out, `${lang}.json`);
    const old = JSON.parse(await readFile(file, "utf8").catch(() => "{}")) as Record<string, string>;
    // The stem is enough: endings change with the grammar.
    const stem = COMPENSATION[lang]?.slice(0, 4);
    const rightWord = (key: string, value: string) => !stem || !/compensation/i.test(key) || value.includes(stem);
    const done: Record<string, string> = Object.fromEntries(Object.entries(old).filter(([key, value]) => all.has(key) && rightWord(key, value)));
    const byTranslator = BY_TRANSLATOR.includes(lang);
    for (const size of byTranslator ? [12, 1] : [45, 12]) {
      const open = [...all].filter(([en]) => !done[en]);
      const batches = Array.from({ length: Math.ceil(open.length / size) }, (_, i) => open.slice(i * size, (i + 1) * size));
      for (const good of await Promise.all(batches.map((batch) => (byTranslator ? askTranslator(lang, batch) : ask(lang, batch))))) Object.assign(done, good);
      await writeFile(file, `${JSON.stringify(Object.fromEntries([...all.keys()].filter((k) => done[k]).map((k) => [k, done[k]])), null, 1)}\n`);
    }
    const left = [...all.keys()].filter((k) => !done[k]);
    console.log(lang, `${all.size - left.length} of ${all.size}`, left.length ? `left in English: ${left.slice(0, 4).join(" | ").slice(0, 200)}` : "");
  }),
);
