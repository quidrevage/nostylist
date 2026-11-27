"use client"

import { useEffect } from "react"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n/client"

/** Reload as soon as the connection comes back, or on demand. */
export function RetryButton() {
  const { t } = useI18n()
  useEffect(() => {
    const back = () => window.location.reload()
    window.addEventListener("online", back)
    return () => window.removeEventListener("online", back)
  }, [])
  return (
    <Button size="lg" onClick={() => window.location.reload()}>
      <RefreshCw /> {t("pwa.retry")}
    </Button>
  )
}
