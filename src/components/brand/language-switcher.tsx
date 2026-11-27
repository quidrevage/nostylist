"use client"

import { useRouter } from "next/navigation"
import { Globe } from "lucide-react"
import { LOCALES, LOCALE_LABELS, setLocaleCookie, type Locale } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { cn } from "@/lib/utils"

/** Compact interface-language switcher for signed-out pages. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const router = useRouter()
  const { locale, t } = useI18n()
  return (
    <label className={cn("relative inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <Globe className="size-3.5" />
      <span className="sr-only">{t("auth.language")}</span>
      <select
        value={locale}
        onChange={(e) => {
          setLocaleCookie(e.target.value as Locale)
          router.refresh()
        }}
        className="cursor-pointer appearance-none bg-transparent pr-1 outline-none hover:text-foreground"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {LOCALE_LABELS[l]}
          </option>
        ))}
      </select>
    </label>
  )
}
