/**
 * Every language Sarvam accepts for both speech to text (saaras:v4) and
 * translation. `speaks` marks the ones its read-aloud voice (bulbul:v3) covers.
 * Taken from the API's own validation messages on 27 December 2026.
 */
export const LANGUAGES = [
  { code: "en-IN", name: "English", english: "English", speaks: true },
  { code: "hi-IN", name: "हिन्दी", english: "Hindi", speaks: true },
  { code: "bn-IN", name: "বাংলা", english: "Bengali", speaks: true },
  { code: "te-IN", name: "తెలుగు", english: "Telugu", speaks: true },
  { code: "mr-IN", name: "मराठी", english: "Marathi", speaks: true },
  { code: "ta-IN", name: "தமிழ்", english: "Tamil", speaks: true },
  { code: "gu-IN", name: "ગુજરાતી", english: "Gujarati", speaks: true },
  { code: "kn-IN", name: "ಕನ್ನಡ", english: "Kannada", speaks: true },
  { code: "ml-IN", name: "മലയാളം", english: "Malayalam", speaks: true },
  { code: "od-IN", name: "ଓଡ଼ିଆ", english: "Odia", speaks: true },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", english: "Punjabi", speaks: true },
  { code: "as-IN", name: "অসমীয়া", english: "Assamese", speaks: false },
  { code: "ur-IN", name: "اردو", english: "Urdu", speaks: false },
  { code: "ne-IN", name: "नेपाली", english: "Nepali", speaks: false },
  { code: "mai-IN", name: "मैथिली", english: "Maithili", speaks: false },
  { code: "kok-IN", name: "कोंकणी", english: "Konkani", speaks: false },
  { code: "sd-IN", name: "सिन्धी", english: "Sindhi", speaks: false },
  { code: "doi-IN", name: "डोगरी", english: "Dogri", speaks: false },
  { code: "ks-IN", name: "کٲشُر", english: "Kashmiri", speaks: false },
  { code: "brx-IN", name: "बड़ो", english: "Bodo", speaks: false },
  { code: "mni-IN", name: "ꯃꯤꯇꯩꯂꯣꯟ", english: "Manipuri", speaks: false },
  { code: "sat-IN", name: "ᱥᱟᱱᱛᱟᱲᱤ", english: "Santali", speaks: false },
  { code: "sa-IN", name: "संस्कृतम्", english: "Sanskrit", speaks: false },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

export const languageOf = (code: Lang) => LANGUAGES.find((l) => l.code === code)!;
export const isLang = (value: unknown): value is Lang => LANGUAGES.some((l) => l.code === value);

/** The rules, forms and the agent work in English or Hindi. Every other language is translated at the edges. */
export const workingLang = (lang: Lang): "en-IN" | "hi-IN" => (lang === "hi-IN" ? "hi-IN" : "en-IN");

/** Tag for the browser. Sarvam calls Odia "od", the web calls it "or". */
export const htmlLang = (lang: Lang): string => (lang === "od-IN" ? "or-IN" : lang);
export const direction = (lang: Lang): "ltr" | "rtl" => (lang === "ur-IN" || lang === "ks-IN" ? "rtl" : "ltr");

/** In right-to-left text the browser would move the ₹ behind the number. The invisible marks keep the amount in one piece. */
export const keepAmounts = (lang: Lang, text: string): string =>
  direction(lang) === "rtl" ? text.replace(/₹\s?[\d,]+/g, "\u2066$&\u2069") : text;
