"use client"

import { useEffect } from "react"
import { LOCALE_COOKIE, setLocaleCookie, type Locale } from "@/lib/i18n/config"

/** Keeps the locale cookie aligned with the profile language, so <html lang> and signed-out pages match. */
export function LocaleCookieSync({ locale }: { locale: Locale }) {
  useEffect(() => {
    const current = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`))?.[1]
    if (current !== locale) setLocaleCookie(locale)
  }, [locale])
  return null
}
