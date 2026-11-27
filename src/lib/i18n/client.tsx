"use client"

import { createContext, useContext, useMemo } from "react"
import { DEFAULT_LOCALE, type Locale } from "./config"
import { createTranslator, type Translator } from "./translator"

const I18nContext = createContext<Translator>(createTranslator(DEFAULT_LOCALE))

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => createTranslator(locale), [locale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** `const { t, label, dateLocale } = useI18n()` */
export function useI18n() {
  return useContext(I18nContext)
}
