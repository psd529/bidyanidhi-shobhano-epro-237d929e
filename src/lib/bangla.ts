/**
 * বাংলা সংখ্যা রূপান্তর ইউটিলিটি
 * English digits (0-9) → Bengali digits (০-৯)
 */

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBanglaNumber(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

/** Format currency in Bengali with ৳ symbol and Bengali digits */
export function formatBDT(amount: number, options?: { decimals?: number }): string {
  const decimals = options?.decimals ?? 2;
  const formatted = amount.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `৳ ${toBanglaNumber(formatted)}`;
}

/** Format date in Bengali (e.g. ১৫ জুলাই, ২০২৬) */
const BN_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

export function formatBanglaDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const day = toBanglaNumber(d.getDate());
  const month = BN_MONTHS[d.getMonth()];
  const year = toBanglaNumber(d.getFullYear());
  return `${day} ${month}, ${year}`;
}
