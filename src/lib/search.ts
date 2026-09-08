/**
 * সার্বজনীন সার্চ নরমালাইজার
 * - বাংলা/আরবি-ইন্ডিক সংখ্যা → ইংরেজি সংখ্যা (০১২৩ ≡ 0123)
 * - ইউনিকোড NFKC + lowercase
 * - স্পেস/যতিচিহ্ন উপেক্ষা (যেমন "01712-345678" ≡ "01712345678")
 */

const DIGIT_MAP: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

export function normalizeSearch(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  try {
    s = s.normalize("NFKC");
  } catch {
    /* ignore */
  }
  s = s.replace(/[০-৯٠-٩۰-۹]/g, (d) => DIGIT_MAP[d] ?? d);
  s = s.toLowerCase();
  // স্পেস, হাইফেন, যতিচিহ্ন বাদ — টাইপিং ভিন্নতায়ও ম্যাচ করবে
  s = s.replace(/[\s\-_.,/\\()[\]{}#:;'"|+*?!]/g, "");
  return s;
}

/** query খালি হলে সব সারি ম্যাচ করবে */
export function matchesSearch(query: string, ...fields: unknown[]): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  return fields.some((f) => normalizeSearch(f).includes(q));
}
