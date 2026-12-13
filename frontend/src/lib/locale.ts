import type { Locale } from "./messages";

const STORAGE_KEY = "labeler_locale";
let activeLocale: Locale = "fa";

export function setActiveLocale(locale: Locale) {
  activeLocale = locale;
}

export function getActiveLocale(): Locale {
  return activeLocale;
}

export function detectLocale(): Locale {
  if (typeof window === "undefined") return "fa";
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "fa" || saved === "en") return saved;
  return window.navigator.language?.toLowerCase().startsWith("fa") ? "fa" : "en";
}

export function storeLocale(locale: Locale) {
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, locale);
}

export function applyDocumentLocale(locale: Locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "fa" ? "rtl" : "ltr";
}
