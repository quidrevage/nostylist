"use client"

import { useEffect } from "react"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n/client"

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n()
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
      <h1 className="font-display text-4xl">{t("appError.title")}</h1>
      <p className="mt-3 max-w-sm text-sm text-muted-foreground">{t("appError.body")}</p>
      <Button className="mt-6" onClick={reset}>
        <RefreshCw /> {t("common.tryAgain")}
      </Button>
    </div>
  )
}
