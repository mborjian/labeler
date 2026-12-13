const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function faNum(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}

export function percent(value: number): string {
  return `${faNum(Math.round(value))}٪`;
}

export function faDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    const formatter = new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const parts = formatter.formatToParts(new Date(iso));
    const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${pick("day")} ${pick("month")} ${pick("year")}`.trim();
  } catch {
    return iso.slice(0, 10);
  }
}

export function kappaTone(kappa: number | null | undefined): string {
  if (kappa === null || kappa === undefined) return "bg-slate-100 text-slate-600";
  if (kappa >= 0.8) return "bg-emerald-100 text-emerald-700";
  if (kappa >= 0.6) return "bg-teal-100 text-teal-700";
  if (kappa >= 0.4) return "bg-amber-100 text-amber-700";
  return "bg-rose-100 text-rose-700";
}
