"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {

  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,

  startOfMonth,
  startOfWeek,
} from "date-fns"
import { CalendarDays, Check, ChevronLeft, ChevronRight, Loader2, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { CalendarEntry, OutfitView } from "@/lib/types"
import { cn, parseISODate, toISODate } from "@/lib/utils"
import { capitalize } from "@/lib/i18n/translator"
import { markOutfitWorn } from "@/lib/client/outfits"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Chip, EmptyState, FieldLabel, ItemImage, PageHeader } from "@/components/brand/primitives"
import { OutfitBoard } from "@/components/brand/outfit-board"
import { useI18n } from "@/lib/i18n/client"

const WEEK_OPTS = { weekStartsOn: 1 as const }

function MiniOutfit({ outfit, worn, className }: { outfit?: OutfitView; worn?: boolean; className?: string }) {
  if (!outfit) return null
  const thumbs = outfit.items.filter((i) => i.category !== "accessories").slice(0, 3)
  return (
    <div className={cn("relative flex gap-0.5 overflow-hidden rounded-md bg-canvas p-0.5", className)} title={outfit.title}>
      {thumbs.map((i) => (
        <ItemImage key={i.id} src={i.thumb_url} alt="" className="aspect-[3/4] min-w-0 flex-1 rounded-sm bg-transparent" imgClassName="p-0.5" />
      ))}
      {worn && (
        <span className="absolute right-0.5 bottom-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      )}
    </div>
  )
}

export function CalendarView({
  entries: initial,
  outfits,
  initialDate,
}: {
  entries: CalendarEntry[]
  outfits: OutfitView[]
  initialDate?: string
}) {
  const router = useRouter()
  const supabase = createClient()
  const { t, list, dateLocale } = useI18n()
  const fmt = (d: Date | string, f: string) => format(typeof d === "string" ? parseISODate(d) : d, f, { locale: dateLocale })
  const [entries, setEntries] = useState(initial)
  const [mode, setMode] = useState<"month" | "week">("month")
  const [cursor, setCursor] = useState(initialDate ? parseISODate(initialDate) : new Date())
  const [selected, setSelected] = useState<string | null>(initialDate ?? null)
  const [picking, setPicking] = useState<{ replace?: CalendarEntry } | null>(null)
  const [occasion, setOccasion] = useState("")
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState<string | null>(null)

  const [prev_initial, setPrev_initial] = useState(initial)
  if (prev_initial !== initial) {
    setPrev_initial(initial)
    setEntries(initial)
  }

  const outfitsById = useMemo(() => new Map(outfits.map((o) => [o.id, o])), [outfits])
  const byDate = useMemo(() => {
    const m = new Map<string, CalendarEntry[]>()
    for (const e of entries) {
      if (!outfitsById.has(e.outfit_id)) continue
      m.set(e.scheduled_date, [...(m.get(e.scheduled_date) ?? []), e])
    }
    return m
  }, [entries, outfitsById])

  const today = toISODate()
  const days =
    mode === "month"
      ? eachDayOfInterval({ start: startOfWeek(startOfMonth(cursor), WEEK_OPTS), end: endOfWeek(endOfMonth(cursor), WEEK_OPTS) })
      : eachDayOfInterval({ start: startOfWeek(cursor, WEEK_OPTS), end: endOfWeek(cursor, WEEK_OPTS) })

  const upcoming = entries
    .filter((e) => e.scheduled_date >= today && e.status === "planned" && outfitsById.has(e.outfit_id))
    .slice(0, 6)

  function move(dir: 1 | -1) {
    setCursor((c) => (mode === "month" ? addMonths(c, dir) : addWeeks(c, dir)))
  }

  async function plan(outfitId: string) {
    if (!selected) return
    setBusy(outfitId)
    try {
      if (picking?.replace) {
        const { data, error } = await supabase
          .from("outfit_calendar")
          .update({ outfit_id: outfitId, status: "planned" })
          .eq("id", picking.replace.id)
          .select("*")
          .single()
        if (error) throw error
        setEntries((l) => l.map((e) => (e.id === data.id ? (data as CalendarEntry) : e)))
        toast.success(t("calendar.planUpdated"))
      } else {
        const { data: auth } = await supabase.auth.getUser()
        const { data, error } = await supabase
          .from("outfit_calendar")
          .insert({ user_id: auth.user!.id, outfit_id: outfitId, scheduled_date: selected, occasion: occasion || null, notes: notes || null })
          .select("*")
          .single()
        if (error) throw error
        setEntries((l) => [...l, data as CalendarEntry])
        toast.success(t("calendar.plannedFor", { date: fmt(selected, "EEEE, d MMMM") }))
      }
      setPicking(null)
      setOccasion("")
      setNotes("")
      router.refresh()
    } catch {
      toast.error(t("calendar.updateError"))
    } finally {
      setBusy(null)
    }
  }

  async function removeEntry(e: CalendarEntry) {
    setBusy(e.id)
    const { error } = await supabase.from("outfit_calendar").delete().eq("id", e.id)
    setBusy(null)
    if (error) return void toast.error(t("calendar.removeError"))
    setEntries((l) => l.filter((x) => x.id !== e.id))
    toast.success(t("calendar.removed"))
    router.refresh()
  }

  async function wear(e: CalendarEntry) {
    setBusy(e.id)
    try {
      await markOutfitWorn(supabase, e.outfit_id, e.scheduled_date)
      setEntries((l) => l.map((x) => (x.id === e.id ? { ...x, status: "worn" } : x)))
      toast.success(t("calendar.markedWorn"))
      router.refresh()
    } catch {
      toast.error(t("calendar.wornError"))
    } finally {
      setBusy(null)
    }
  }

  const selectedEntries = selected ? byDate.get(selected) ?? [] : []

  return (
    <>
      <PageHeader
        eyebrow={t("calendar.eyebrow")}
        title={mode === "month" ? capitalize(fmt(cursor, "LLLL yyyy")) : t("calendar.weekOf", { date: fmt(startOfWeek(cursor, WEEK_OPTS), "d MMM") })}
        actions={
          <>
            <div className="flex rounded-lg border border-border bg-card p-0.5">
              {(["month", "week"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={cn("rounded-md px-3 py-1.5 text-sm capitalize", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
                >
                  {m === "month" ? t("calendar.month") : t("calendar.week")}
                </button>
              ))}
            </div>
            <Button variant="outline" onClick={() => { setCursor(new Date()); setSelected(today) }}>
              {t("calendar.today")}
            </Button>
            <Button variant="outline" size="icon" aria-label={t("calendar.previous")} onClick={() => move(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" aria-label={t("calendar.next")} onClick={() => move(1)}>
              <ChevronRight />
            </Button>
          </>
        }
      />

      {!entries.length && (
        <p className="mb-6 rounded-xl bg-card px-4 py-3 text-sm text-muted-foreground">
          {t("calendar.empty")}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="grid grid-cols-7 border-b border-border">
          {list("calendar.weekdays").map((d) => (
            <div key={d} className="py-2.5 text-center text-[11px] tracking-wider text-muted-foreground uppercase">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const iso = toISODate(day)
            const dayEntries = byDate.get(iso) ?? []
            const inMonth = mode === "week" || isSameMonth(day, cursor)
            const isToday = iso === today
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelected(iso)}
                aria-label={t("calendar.dayAria", { date: fmt(day, "EEEE d MMMM"), n: dayEntries.length })}
                className={cn(
                  "flex flex-col gap-1 border-r border-b border-border p-1 text-left transition-colors last:border-r-0 hover:bg-muted/50 sm:p-1.5 [&:nth-child(7n)]:border-r-0",
                  mode === "month" ? "min-h-20 sm:min-h-28" : "min-h-56 sm:min-h-80",
                  !inMonth && "bg-background/60 text-muted-foreground/50",
                  selected === iso && "bg-accent"
                )}
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs",
                    isToday && "bg-primary text-primary-foreground"
                  )}
                >
                  {format(day, "d")}
                </span>
                {mode === "month"
                  ? dayEntries.slice(0, 1).map((e) => (
                      <MiniOutfit key={e.id} outfit={outfitsById.get(e.outfit_id)} worn={e.status === "worn"} className="w-full" />
                    ))
                  : dayEntries.map((e) => (
                      <div key={e.id} className="w-full">
                        <OutfitBoard items={outfitsById.get(e.outfit_id)?.items ?? []} compact className="rounded-lg" />
                        <p className="mt-1 hidden truncate text-[11px] sm:block">{outfitsById.get(e.outfit_id)?.title}</p>
                      </div>
                    ))}
                {mode === "month" && dayEntries.length > 1 && <span className="text-[10px] text-muted-foreground">+{dayEntries.length - 1}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <section className="mt-12">
        <p className="eyebrow">{t("calendar.comingUp")}</p>
        <h2 className="mt-2 font-display text-3xl">{t("calendar.upcoming")}</h2>
        {upcoming.length ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((e) => {
              const o = outfitsById.get(e.outfit_id)!
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCursor(parseISODate(e.scheduled_date))
                      setSelected(e.scheduled_date)
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-2.5 text-left hover:border-foreground/20"
                  >
                    <MiniOutfit outfit={o} className="w-20 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-xs text-muted-foreground">{fmt(e.scheduled_date, "EEE, d MMM")}</span>
                      <span className="block truncate text-sm">{o.title}</span>
                      {e.occasion && <span className="block truncate text-xs text-muted-foreground">{e.occasion}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">{t("calendar.nothing")}</p>
        )}
      </section>

      <Sheet open={!!selected} onOpenChange={(o) => { if (!o) { setSelected(null); setPicking(null) } }}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-lg">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="font-display text-3xl font-normal">{capitalize(fmt(selected, "EEEE, d MMMM"))}</SheetTitle>
                <SheetDescription>
                  {selected === today ? t("calendar.todayLabel") : selected < today ? t("calendar.pastDay") : t("calendar.upcomingDay")}
                  {selectedEntries.length ? ` · ${t("calendar.plannedCount", { n: selectedEntries.length })}` : ""}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6">
                {!picking && (
                  <>
                    {selectedEntries.map((e) => {
                      const o = outfitsById.get(e.outfit_id)!
                      return (
                        <div key={e.id} className="rounded-2xl border border-border p-3">
                          <Link href={`/outfits/${o.id}`}>
                            <OutfitBoard items={o.items} compact className="max-h-80" />
                          </Link>
                          <div className="mt-3 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link href={`/outfits/${o.id}`} className="block truncate font-display text-xl hover:underline">
                                {o.title}
                              </Link>
                              <p className="text-xs text-muted-foreground">
                                {e.status === "worn" ? t("calendar.stWorn") : e.status === "skipped" ? t("calendar.stSkipped") : t("calendar.stPlanned")}
                                {e.occasion && ` · ${e.occasion}`}
                              </p>
                              {e.notes && <p className="mt-1 text-xs text-muted-foreground">{e.notes}</p>}
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {e.status !== "worn" && selected <= today && (
                              <Button size="sm" onClick={() => wear(e)} disabled={busy === e.id}>
                                {busy === e.id ? <Loader2 className="animate-spin" /> : <Check />} {t("calendar.markWorn")}
                              </Button>
                            )}
                            {e.status !== "worn" && (
                              <Button size="sm" variant="outline" onClick={() => setPicking({ replace: e })}>
                                <RefreshCw /> {t("common.change")}
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => removeEntry(e)} disabled={busy === e.id}>
                              <Trash2 /> {t("common.remove")}
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                    {!selectedEntries.length && (
                      <div className="rounded-2xl border border-dashed border-border px-4 py-10 text-center">
                        <CalendarDays className="mx-auto size-8 text-muted-foreground" strokeWidth={1} />
                        <p className="mt-3 text-sm text-muted-foreground">{t("calendar.nothingDay")}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => setPicking({})}>
                        <Plus /> {t("calendar.planSaved")}
                      </Button>
                      <Link href="/studio" className={buttonVariants({ variant: "outline" })}>
                        <Sparkles /> {t("calendar.createNew")}
                      </Link>
                    </div>
                  </>
                )}

                {picking && (
                  <div className="space-y-4">
                    {!picking.replace && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <FieldLabel htmlFor="cal-occ">{t("calendar.occasion")}</FieldLabel>
                          <Input id="cal-occ" maxLength={80} value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder={t("common.optional")} />
                        </div>
                        <div>
                          <FieldLabel htmlFor="cal-notes">{t("calendar.notes")}</FieldLabel>
                          <Input id="cal-notes" maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("common.optional")} />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <p className="eyebrow">{picking.replace ? t("calendar.chooseReplacement") : t("calendar.chooseOutfit")}</p>
                      <Chip size="sm" onClick={() => setPicking(null)}>
                        {t("common.cancel")}
                      </Chip>
                    </div>
                    {outfits.length ? (
                      <div className="grid grid-cols-2 gap-3">
                        {outfits.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => plan(o.id)}
                            disabled={!!busy}
                            className="group relative text-left"
                          >
                            <OutfitBoard items={o.items} compact className="transition-shadow group-hover:ring-2 group-hover:ring-primary" />
                            <p className="mt-1.5 truncate text-sm">{o.title}</p>
                            {busy === o.id && (
                              <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-card/60">
                                <Loader2 className="animate-spin" />
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        title={t("calendar.noSavedTitle")}
                        description={t("calendar.noSavedBody")}
                        action={
                          <Link href="/studio" className={buttonVariants()}>
                            <Sparkles /> {t("calendar.openStudio")}
                          </Link>
                        }
                      />
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}

