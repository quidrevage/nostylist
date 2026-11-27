"use client"

import { useEffect, useState } from "react"
import { Download, PlusSquare, Share, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"
import { usePwa } from "./pwa-provider"

const DISMISSED_KEY = "ns-install-dismissed"
const SHOW_AFTER_MS = 12_000

function wasDismissed() {
  try {
    return !!localStorage.getItem(DISMISSED_KEY)
  } catch {
    return true // storage blocked: never nag
  }
}

function rememberDismissal() {
  try {
    localStorage.setItem(DISMISSED_KEY, new Date().toISOString())
  } catch {
    /* ignore */
  }
}

/** Steps for installing from iPhone/iPad Safari (no native prompt exists there). */
export function IOSInstallSteps({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <ol className={cn("space-y-2 text-sm", className)}>
      <li className="flex items-center gap-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-canvas">
          <Share className="size-4" strokeWidth={1.8} />
        </span>
        {t("pwa.iosStep1")}
      </li>
      <li className="flex items-center gap-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-canvas">
          <PlusSquare className="size-4" strokeWidth={1.8} />
        </span>
        {t("pwa.iosStep2")}
      </li>
      <li className="flex items-center gap-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-canvas font-display text-base leading-none">3</span>
        {t("pwa.iosStep3")}
      </li>
    </ol>
  )
}

/**
 * A quiet, one-time invitation to install NOSTYLIST. Appears after a short delay, only when the
 * browser supports installation (or on iOS Safari), never inside the installed app, and never
 * again once dismissed. The same action stays available in Settings → App.
 */
export function InstallPrompt() {
  const { t } = useI18n()
  const { canInstall, isIOS, isStandalone, install } = usePwa()
  const [visible, setVisible] = useState(false)
  const [iosOpen, setIosOpen] = useState(false)

  const eligible = !isStandalone && (canInstall || isIOS)

  useEffect(() => {
    if (!eligible || wasDismissed()) return
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [eligible])

  if (!visible || !eligible) return null

  function dismiss() {
    rememberDismissal()
    setVisible(false)
  }

  async function onInstall() {
    if (isIOS && !canInstall) {
      setIosOpen(true)
      return
    }
    const outcome = await install()
    // Either way, the user has answered: don't ask again.
    if (outcome !== "unavailable") dismiss()
  }

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t("pwa.installTitle")}
      className="animate-rise fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-2xl border border-border bg-card p-4 shadow-[0_18px_48px_-20px_rgba(16,21,34,0.45)] lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-96"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("pwa.notNow")}
        className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>
      <div className="flex items-start gap-3 pr-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl" />
        <div className="min-w-0">
          <p className="font-display text-2xl leading-tight">{t("pwa.installTitle")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("pwa.installBody")}</p>
        </div>
      </div>
      {iosOpen ? (
        <div className="mt-4 rounded-xl bg-muted/60 p-3">
          <IOSInstallSteps />
        </div>
      ) : null}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={dismiss}>
          {t("pwa.notNow")}
        </Button>
        {!iosOpen && (
          <Button size="sm" onClick={onInstall}>
            <Download /> {isIOS && !canInstall ? t("pwa.howTo") : t("pwa.install")}
          </Button>
        )}
        {iosOpen && (
          <Button size="sm" onClick={dismiss}>
            {t("pwa.gotIt")}
          </Button>
        )}
      </div>
    </div>
  )
}
