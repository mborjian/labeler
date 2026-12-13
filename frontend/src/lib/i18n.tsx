"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { formatDate, formatNumber, formatPercent } from "./format";
import {
  applyDocumentLocale,
  detectLocale,
  setActiveLocale,
  storeLocale,
} from "./locale";
import { translate, type Locale, type MessageKey } from "./messages";

type Values = Record<string, string | number>;

interface I18nValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (key: MessageKey, values?: Values) => string;
  n: (value: number | string | null | undefined) => string;
  pct: (value: number) => string;
  date: (iso: string | null | undefined) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("fa");

  useEffect(() => {
    const detected = detectLocale();
    setActiveLocale(detected);
    applyDocumentLocale(detected);
    setLocaleState(detected);
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setActiveLocale(next);
    applyDocumentLocale(next);
    storeLocale(next);
    setLocaleState(next);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const toggleLocale = () => setLocale(locale === "fa" ? "en" : "fa");
    return {
      locale,
      dir: locale === "fa" ? "rtl" : "ltr",
      setLocale,
      toggleLocale,
      t: (key, values) => translate(locale, key, values),
      n: (number) => formatNumber(number, locale),
      pct: (number) => formatPercent(number, locale),
      date: (iso) => formatDate(iso, locale),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider.");
  return context;
}
