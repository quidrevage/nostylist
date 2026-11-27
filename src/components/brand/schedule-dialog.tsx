"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { addDays, format, parseISO } from "date-fns"
import { Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { scheduleOutfit } from "@/lib/client/outfits"
import { toISODate } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "./primitives"
import { useI18n } from "@/lib/i18n/client"

export function ScheduleDialog({
  outfitId,
  outfitTitle,
  defaultOccasion,
  defaultDate,
  onOpenChange,
  onScheduled,
}: {
  outfitId: string | null
  outfitTitle?: string
  defaultOccasion?: string | null
  defaultDate?: string
  onOpenChange: (o: boolean) => void
  onScheduled?: () => void
}) {
  const router = useRouter()
  const { t, dateLocale } = useI18n()
  const [date, setDate] = useState(defaultDate ?? toISODate(addDays(new Date(), 1)))
  const [occasion, setOccasion] = useState(defaultOccasion ?? "")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)
  const [prevId, setPrevId] = useState(outfitId)
  if (prevId !== outfitId) {
    setPrevId(outfitId)
    if (outfitId) {
      setDate(defaultDate ?? toISODate(addDays(new Date(), 1)))
      setOccasion(defaultOccasion ?? "")
      setNotes("")
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!outfitId || !date) return
    setSaving(true)
    try {
      await scheduleOutfit(createClient(), outfitId, date, occasion, notes)
      toast.success(t("schedule.planned", { date: format(parseISO(date), "EEEE, d MMMM", { locale: dateLocale }) }), {
        action: { label: t("schedule.calendar"), onClick: () => router.push(`/calendar?date=${date}`) },
      })
      onScheduled?.()
      onOpenChange(false)
      router.refresh()
    } catch {
      toast.error(t("schedule.error"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!outfitId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-normal">{t("schedule.title")}</DialogTitle>
            {outfitTitle && <DialogDescription>{outfitTitle}</DialogDescription>}
          </DialogHeader>
          <div>
            <FieldLabel htmlFor="plan-date">{t("schedule.date")}</FieldLabel>
            <Input id="plan-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="plan-occasion">{t("schedule.occasion")}</FieldLabel>
            <Input id="plan-occasion" maxLength={80} value={occasion} onChange={(e) => setOccasion(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="plan-notes">{t("schedule.notes")}</FieldLabel>
            <Input id="plan-notes" maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {t("schedule.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
