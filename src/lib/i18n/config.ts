export const LOCALES = ["en", "uk", "ru"] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = "en"
export const LOCALE_COOKIE = "ns_locale"

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  uk: "Українська",
  ru: "Русский",
}

export function resolveLocale(value?: string | null): Locale {
  if (!value) return DEFAULT_LOCALE
  const v = value.toLowerCase().slice(0, 2)
  return (LOCALES as readonly string[]).includes(v) ? (v as Locale) : DEFAULT_LOCALE
}

/** Pick the best supported locale from an Accept-Language header. */
export function localeFromAcceptLanguage(header?: string | null): Locale {
  if (!header) return DEFAULT_LOCALE
  for (const part of header.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase()
    if ((LOCALES as readonly string[]).includes(code)) return code as Locale
  }
  return DEFAULT_LOCALE
}

/** Persist the interface language for signed-out pages (and across sessions). */
export function setLocaleCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`
}

/** Slavic plural forms: one (1, 21…), few (2–4, 22–24…), many (rest). */
export function slavicPlural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
