import "server-only"
import { cookies, headers } from "next/headers"
import { LOCALE_COOKIE, localeFromAcceptLanguage, resolveLocale, type Locale } from "./config"
import { createTranslator } from "./translator"

/** Locale for requests without a signed-in profile: cookie, then Accept-Language. */
export async function getRequestLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value
  if (c) return resolveLocale(c)
  return localeFromAcceptLanguage((await headers()).get("accept-language"))
}

export async function getServerT(locale?: string | null) {
  return createTranslator(locale ? resolveLocale(locale) : await getRequestLocale())
}
