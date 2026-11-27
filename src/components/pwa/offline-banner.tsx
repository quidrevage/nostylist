"use client"

import { WifiOff } from "lucide-react"
import { useOffline } from "next/offline"
import { useI18n } from "@/lib/i18n/client"

/**
 * Slim notice shown while the connection is down. Next.js keeps failed navigations pending and
 * retries them automatically (experimental.useOffline); AI, search and uploads simply won't work
 * until the network is back, and we say so instead of pretending.
 */
export function OfflineBanner() {
  const offline = useOffline()
  const { t } = useI18n()
  if (!offline) return null
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-primary px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 text-center text-xs text-primary-foreground"
    >
      <WifiOff className="size-3.5 shrink-0" />
      <span>{t("pwa.offlineBanner")}</span>
    </div>
  )
}
