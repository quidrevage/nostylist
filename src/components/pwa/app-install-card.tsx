"use client"

import { useState } from "react"
import { Check, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n/client"
import { usePwa } from "./pwa-provider"
import { IOSInstallSteps } from "./install-prompt"

/** Settings → App: install on demand, iOS instructions, or "already installed". */
export function AppInstallCard() {
  const { t } = useI18n()
  const { canInstall, isIOS, isStandalone, install } = usePwa()
  const [busy, setBusy] = useState(false)

  if (isStandalone) {
    return (
      <p className="flex items-center gap-2 text-sm">
        <Check className="size-4" /> {t("pwa.settingsInstalled")}
      </p>
    )
  }
  if (canInstall) {
    return (
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          await install()
          setBusy(false)
        }}
      >
        <Download /> {t("pwa.install")}
      </Button>
    )
  }
  if (isIOS) return <IOSInstallSteps className="max-w-sm" />
  return <p className="max-w-md text-sm text-muted-foreground">{t("pwa.settingsUnsupported")}</p>
}
