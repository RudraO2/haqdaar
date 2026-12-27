import type { Lang } from "@/lib/types";

const DAY_MS = 86_400_000;

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  जनवरी: 1, फरवरी: 2, फ़रवरी: 2, मार्च: 3, अप्रैल: 4, मई: 5, जून: 6, जुलाई: 7, अगस्त: 8,
  सितंबर: 9, सितम्बर: 9, अक्टूबर: 10, अक्तूबर: 10, नवंबर: 11, नवम्बर: 11, दिसंबर: 12, दिसम्बर: 12,
};

/** Digits of the Indian scripts, Devanagari to Malayalam. Each script has them at the same place in its block. */
export function latinDigits(text: string): string {
  return text.replace(/[\u0900-\u0d7f]/g, (ch) => {
    const digit = (ch.charCodeAt(0) % 0x80) - 0x66;
    return digit >= 0 && digit <= 9 ? String(digit) : ch;
  });
}

function build(year: number, month: number, day: number): string | undefined {
  if (year < 100) year += 2000;
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid && year >= 1900 && year <= 2100 ? date.toISOString().slice(0, 10) : undefined;
}

/** Reads ISO, 18/12/2026, 18-12-26, 18 Dec 2026, Dec 18 2026, १८ दिसंबर २०२६. Day comes first, as in Indian papers. */
export function parseDate(input: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  const text = latinDigits(input).trim().toLowerCase();

  const iso = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return build(+iso[1], +iso[2], +iso[3]);

  const numeric = text.match(/(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})(?!\d)/);
  if (numeric) return build(+numeric[3], +numeric[2], +numeric[1]);

  const dayFirst = text.match(/(\d{1,2})(?:st|nd|rd|th)?[\s\-,]+([a-z\u0900-\u097f]+)[\s\-,.]+(\d{4})/);
  if (dayFirst) {
    const month = MONTHS[dayFirst[2]] ?? MONTHS[dayFirst[2].slice(0, 3)];
    if (month) return build(+dayFirst[3], month, +dayFirst[1]);
  }

  const monthFirst = text.match(/([a-z]{3,})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (monthFirst) {
    const month = MONTHS[monthFirst[1].slice(0, 3)];
    if (month) return build(+monthFirst[3], month, +monthFirst[2]);
  }
  return undefined;
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Calendar months, clamped to the last day (31 Jan + 1 month = 28 Feb). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Whole days from a to b. Negative when b is earlier. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

export function formatDate(iso: string | undefined, lang: Lang = "en-IN"): string {
  if (!iso) return "";
  const ms = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(ms)) return iso;
  return new Intl.DateTimeFormat(lang === "hi-IN" ? "hi-IN-u-nu-latn" : "en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(ms);
}
