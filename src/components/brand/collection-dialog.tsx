"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "./primitives"
import { useI18n } from "@/lib/i18n/client"

export function CollectionDialog({
  open,
  onOpenChange,
  initialName = "",
  title,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initialName?: string
  title: string
  onSubmit: (name: string) => Promise<void>
}) {
  const [name, setName] = useState(initialName)
  const [busy, setBusy] = useState(false)
  const { t, list } = useI18n()
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (open) setName(initialName)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!name.trim()) return
            setBusy(true)
            try {
              await onSubmit(name.trim())
              onOpenChange(false)
            } finally {
              setBusy(false)
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-normal">{title}</DialogTitle>
          </DialogHeader>
          <div>
            <FieldLabel htmlFor="collection-name">{t("outfits.collectionName")}</FieldLabel>
            <Input id="collection-name" autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            {!initialName && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {list("outfits.suggestions").map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setName(s)}
                    className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="animate-spin" />} {t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
