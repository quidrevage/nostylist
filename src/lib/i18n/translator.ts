import { enGB, ru as ruDate, uk as ukDate, type Locale as DateLocale } from "date-fns/locale"
import { DEFAULT_LOCALE, type Locale } from "./config"
import en, { type Dictionary } from "./dictionaries/en"
import uk from "./dictionaries/uk"
import ru from "./dictionaries/ru"

const DICTIONARIES: Record<Locale, Dictionary> = { en, uk, ru }
const DATE_LOCALES: Record<Locale, DateLocale> = { en: enGB, uk: ukDate, ru: ruDate }

type Vars = Record<string, string | number>
type Leaf = string | ((v: Vars) => string)

// "section.key" paths for every leaf that is a string or a formatter (labels excluded).
type Sections = Exclude<keyof Dictionary, "labels">
export type TKey = {
  [S in Sections]: `${S & string}.${keyof Dictionary[S] & string}`
}[Sections]

type LabelGroup = keyof Dictionary["labels"]

function titleCase(s: string) {
  return s.replace(/[-_]/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase())
}

export function capitalize(s: string) {
  return s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s
}

export function createTranslator(locale: Locale = DEFAULT_LOCALE) {
  const dict = DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE]

  function t(key: TKey, vars: Vars = {}): string {
    const [section, name] = key.split(".") as [Sections, string]
    const entry = ((dict[section] as Record<string, Leaf>)[name] ??
      (en[section] as Record<string, Leaf>)[name]) as Leaf | undefined
    if (entry === undefined) return key
    if (typeof entry === "function") return entry(vars)
    return entry.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""))
  }

  /** Translate a stored (English) enum value for display; unknown values fall back gracefully. */
  function label(group: LabelGroup, value?: string | number | null): string {
    if (value === null || value === undefined || value === "") return ""
    const raw = String(value)
    const map = dict.labels[group] as Record<string, string>
    const hit = map[raw] ?? map[raw.toLowerCase()]
    if (hit) return hit
    // Unknown values (custom text, AI-written occasions) are shown as typed; English gets title case.
    return locale === "en" ? titleCase(raw) : raw
  }

  /** Split a "|"-joined dictionary string into a list. */
  function list(key: TKey): string[] {
    return t(key).split("|")
  }

  return { t, label, list, locale, dateLocale: DATE_LOCALES[locale] }
}

export type Translator = ReturnType<typeof createTranslator>
