import type { Locale } from "./messages";

export function formatNumber(
  value: number | string | null | undefined,
  locale: Locale,
): string {
  if (value === null || value === undefined) return "—";
  const number = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(number)) return String(value);
  return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US").format(number);
}

export function formatPercent(value: number, locale: Locale): string {
  return `${formatNumber(Math.round(value), locale)}${locale === "fa" ? "٪" : "%"}`;
}

export function formatDate(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(parsed);
}

export function kappaTone(kappa: number | null | undefined): string {
  if (kappa === null || kappa === undefined) return "bg-slate-100 text-slate-600";
  if (kappa >= 0.8) return "bg-emerald-100 text-emerald-700";
  if (kappa >= 0.6) return "bg-teal-100 text-teal-700";
  if (kappa >= 0.4) return "bg-amber-100 text-amber-700";
  return "bg-rose-100 text-rose-700";
}
