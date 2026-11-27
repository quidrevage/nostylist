"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { addDays, format } from "date-fns"
import {
  ArrowRight,
  BookmarkCheck,
  CalendarPlus,
  Check,
  Droplets,
  Eye,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Shirt,
  Sparkles,
  Wand2,
  Wind,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { CalendarEntry, OutfitDraft, OutfitView, Profile, WardrobeItemView } from "@/lib/types"
import { api, errorMessage } from "@/lib/client/api"
import { markOutfitWorn, saveOutfitDraft } from "@/lib/client/outfits"
import { toISODate } from "@/lib/utils"
import { capitalize } from "@/lib/i18n/translator"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { ItemImage, Stat, Weaving } from "@/components/brand/primitives"
import { OutfitBoard } from "@/components/brand/outfit-board"
import { DraftOutfitCard } from "@/components/brand/draft-outfit"
import { useWeather, WeatherIcon } from "@/components/brand/weather-chip"
import { ItemPicker } from "@/components/brand/item-picker"
import { useI18n } from "@/lib/i18n/client"

function greetingKey(h: number) {
  if (h < 5) return "home.night" as const
  if (h < 12) return "home.morning" as const
  if (h < 18) return "home.afternoon" as const
  return "home.evening" as const
}

function readCache(key: string): OutfitDraft | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as OutfitDraft) : null
  } catch {
    return null
  }
}
function writeCache(key: string, d: OutfitDraft | null) {
  try {
    if (d) localStorage.setItem(key, JSON.stringify(d))
    else localStorage.removeItem(key)
  } catch {
    /* storage unavailable */
  }
}

export function HomeView({
  profile,
  wardrobe,
  outfitCount,
  plans,
  plannedOutfits,
  stats,
}: {
  profile: Profile
  wardrobe: WardrobeItemView[]
  outfitCount: number
  plans: CalendarEntry[]
  plannedOutfits: OutfitView[]
  stats: { total: number; mostUsedCategory: string | null; favorites: number }
}) {
  const router = useRouter()
  const supabase = createClient()
  const { t, label, dateLocale } = useI18n()
  const { weather, reason, loading: weatherLoading } = useWeather()
  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const [now, setNow] = useState<Date | null>(null)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- local time is only known on the client
  useEffect(() => setNow(new Date()), [])

  const today = now ? toISODate(now) : null
  const tomorrow = now ? toISODate(addDays(now, 1)) : null
  const todaysPlan = plans.find((p) => p.scheduled_date === today)
  const plannedOutfit = todaysPlan ? plannedOutfits.find((o) => o.id === todaysPlan.outfit_id) : undefined
  const tomorrowPlanned = plans.some((p) => p.scheduled_date === tomorrow)
  const enoughItems = wardrobe.length >= 2 && new Set(wardrobe.map((i) => i.category)).size >= 2
  const autoDaily = profile.ai_preferences?.autoDailyOutfit !== false

  const [draft, setDraft] = useState<OutfitDraft | null>(null)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [details, setDetails] = useState(false)
  const [stylePicker, setStylePicker] = useState(false)
  const cacheKey = today ? `ns.ootd.${profile.id}.${today}` : null

  async function generate() {
    if (!cacheKey) return
    setGenerating(true)
    setError(null)
    try {
      const { outfits } = await api<{ outfits: OutfitDraft[] }>("/api/ai/outfits", {
        occasion: profile.preferred_occasions?.[0]?.replace(" / school", "") || "Everyday",
        weatherMode: "current",
        count: 1,
      })
      setDraft(outfits[0])
      writeCache(cacheKey, outfits[0])
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  // Load or create today's suggestion once per day.
  useEffect(() => {
    if (!cacheKey || plannedOutfit || !enoughItems || weatherLoading) return
    const cached = readCache(cacheKey)
    const valid = cached && cached.itemIds.every((id) => itemsById.has(id))
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring today's cached suggestion
    if (valid) setDraft(cached)
    else if (autoDaily) generate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, plannedOutfit, enoughItems, weatherLoading])

  function updateDraft(d: OutfitDraft) {
    setDraft(d)
    if (cacheKey) writeCache(cacheKey, d)
  }

  async function ensureSaved(d: OutfitDraft) {
    if (d.savedId) return d.savedId
    const id = await saveOutfitDraft(supabase, d, itemsById, "ai")
    updateDraft({ ...d, savedId: id })
    return id
  }

  async function wear() {
    if (!draft || !today) return
    setBusy("wear")
    try {
      const id = await ensureSaved(draft)
      await markOutfitWorn(supabase, id, today)
      toast.success(t("home.enjoy"))
      router.refresh()
    } catch {
      toast.error(t("home.logError"))
    } finally {
      setBusy(null)
    }
  }

  async function save() {
    if (!draft) return
    setBusy("save")
    try {
      const id = await ensureSaved(draft)
      toast.success(t("outfit.savedToast"), { action: { label: t("common.view"), onClick: () => router.push(`/outfits/${id}`) } })
    } catch {
      toast.error(t("outfit.saveError"))
    } finally {
      setBusy(null)
    }
  }

  async function replace(item: WardrobeItemView) {
    if (!draft) return
    setBusy(item.id)
    try {
      const { outfit } = await api<{ outfit: OutfitDraft }>("/api/ai/replace", { outfit: draft, itemId: item.id })
      updateDraft(outfit)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const items = draft ? (draft.itemIds.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]) : []
  const recent = wardrobe.slice(0, 6)
  const name = profile.display_name?.split(" ")[0]
  const unit = profile.temperature_unit ?? "C"
  const showReminder = now && profile.notification_prefs?.planTomorrowReminder !== false && now.getHours() >= 17 && !tomorrowPlanned && outfitCount > 0

  return (
    <div className="space-y-12">
      {/* Greeting */}
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">{now ? format(now, "EEEE, d MMMM", { locale: dateLocale }) : " "}</p>
          <h1 className="mt-3 font-display text-5xl leading-[1.02] sm:text-6xl">
            {now ? t(greetingKey(now.getHours())) : t("home.hello")}
            {name && <span className="text-muted-foreground"> {name}.</span>}
          </h1>
          <p className="mt-2 text-muted-foreground">{t("home.findOutfit")}</p>
        </div>

        {/* Weather */}
        <div className="w-full rounded-2xl border border-border bg-card p-5 md:w-80">
          {weatherLoading ? (
            <div className="space-y-2">
              <div className="shimmer h-8 w-24 rounded" />
              <div className="shimmer h-3 w-40 rounded" />
            </div>
          ) : weather ? (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-display text-5xl leading-none">
                    {Math.round(weather.current.temperature)}°<span className="text-2xl text-muted-foreground">{unit}</span>
                  </p>
                  <p className="mt-1.5 text-sm">{capitalize(label("weather", weather.current.code))}</p>
                  <p className="text-xs text-muted-foreground">{t("home.feelsLike", { t: Math.round(weather.current.feelsLike) })}</p>
                </div>
                <WeatherIcon code={weather.current.code} isDay={weather.current.isDay} className="size-10 text-muted-foreground" />
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <MapPin className="size-3" /> {weather.location.split(",")[0]}
                </span>
                <span>
                  ↑ {Math.round(weather.today.high)}° · ↓ {Math.round(weather.today.low)}°
                </span>
                {weather.today.rainProbability !== null && (
                  <span className="flex items-center gap-1">
                    <Droplets className="size-3" /> {weather.today.rainProbability}%
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Wind className="size-3" /> {Math.round(weather.current.windSpeed)} {t("home.kmh")}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-1 border-t border-border pt-3">
                {weather.daily.filter((d) => !today || d.date > today).slice(0, 4).map((d) => (
                  <div key={d.date} className="text-center text-[11px] text-muted-foreground">
                    <p>{format(new Date(d.date + "T12:00:00"), "EEE", { locale: dateLocale })}</p>
                    <WeatherIcon code={d.code} className="mx-auto my-1 size-4" />
                    <p className="text-foreground">{Math.round(d.high)}°</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-sm">
              <p className="font-medium">{reason === "no_location" ? t("home.addCity") : t("home.weatherUnavailable")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {reason === "no_location" ? t("home.setLocation") : t("home.keepSuggesting")}
              </p>
              <Link href="/settings" className={buttonVariants({ variant: "outline", size: "sm", className: "mt-3" })}>
                <MapPin /> {reason === "no_location" ? t("home.chooseCity") : t("home.checkLocation")}
              </Link>
            </div>
          )}
        </div>
      </header>

      {showReminder && (
        <Link
          href={`/calendar?date=${tomorrow}`}
          className="flex items-center justify-between gap-4 rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition-opacity hover:opacity-95"
        >
          <span className="flex items-center gap-3 text-sm">
            <CalendarPlus className="size-5" strokeWidth={1.5} /> {t("home.reminder")}
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      {/* Outfit of the day */}
      <section aria-labelledby="ootd">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{plannedOutfit ? t("home.plannedToday") : t("home.ootd")}</p>
            <h2 id="ootd" className="mt-2 font-display text-4xl">
              {plannedOutfit?.title ?? draft?.title ?? t("home.todaysLook")}
            </h2>
          </div>
        </div>

        {!enoughItems ? (
          <div className="grid items-center gap-8 overflow-hidden rounded-2xl border border-border bg-card p-8 md:grid-cols-2">
            <div>
              <p className="font-display text-3xl">{t("home.startTitle")}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("home.startBody")}
              </p>
              <Link href="/wardrobe/new" className={buttonVariants({ size: "lg", className: "mt-6" })}>
                <Plus /> {t("nav.addClothing")}
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 opacity-60" aria-hidden>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex aspect-[4/5] items-center justify-center rounded-xl bg-canvas">
                  <Shirt className="size-6 text-muted-foreground/40" strokeWidth={1} />
                </div>
              ))}
            </div>
          </div>
        ) : plannedOutfit ? (
          <div className="grid gap-6 rounded-2xl border border-border bg-card p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <OutfitBoard items={plannedOutfit.items} />
            <div className="flex flex-col p-3 md:p-5">
              {plannedOutfit.description && <p className="text-sm text-muted-foreground">{plannedOutfit.description}</p>}
              <ul className="mt-4 space-y-1 text-sm">
                {plannedOutfit.items.map((i) => (
                  <li key={i.id}>{i.name}</li>
                ))}
              </ul>
              <div className="mt-auto flex flex-wrap gap-2 pt-6">
                {todaysPlan?.status === "worn" ? (
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="size-4" /> {t("home.wornToday")}
                  </span>
                ) : (
                  <Button
                    disabled={busy === "plan"}
                    onClick={async () => {
                      setBusy("plan")
                      try {
                        await markOutfitWorn(supabase, plannedOutfit.id, today!)
                        toast.success(t("home.logged"))
                        router.refresh()
                      } catch {
                        toast.error(t("home.logError"))
                      } finally {
                        setBusy(null)
                      }
                    }}
                  >
                    {busy === "plan" ? <Loader2 className="animate-spin" /> : <Check />} {t("home.wearThis")}
                  </Button>
                )}
                <Link href={`/outfits/${plannedOutfit.id}`} className={buttonVariants({ variant: "outline" })}>
                  <Eye /> {t("home.viewDetails")}
                </Link>
              </div>
            </div>
          </div>
        ) : generating ? (
          <div className="flex min-h-96 items-center justify-center rounded-2xl border border-border bg-card">
            <Weaving label={weather ? t("home.dressingFor", { temp: Math.round(weather.current.temperature), condition: label("weather", weather.current.code).toLowerCase() }) : t("home.composingToday")} />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" className="mt-4" onClick={generate}>
              <RefreshCw /> {t("common.tryAgain")}
            </Button>
          </div>
        ) : draft ? (
          <div className="grid gap-6 rounded-2xl border border-border bg-card p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="relative">
              <OutfitBoard items={items} onItemClick={busy ? undefined : replace} highlightId={busy} />
              {busy && busy !== "save" && busy !== "wear" && (
                <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-card/50">
                  <Loader2 className="size-6 animate-spin" />
                </div>
              )}
            </div>
            <div className="flex flex-col p-3 md:p-5">
              <p className="text-sm leading-relaxed text-muted-foreground">{draft.description}</p>
              {draft.weatherNotes && <p className="mt-3 text-xs text-muted-foreground">{draft.weatherNotes}</p>}
              <ul className="mt-5 divide-y divide-border">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2">
                    <ItemImage src={i.thumb_url} alt="" className="size-11 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{i.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.subcategory ? label("subcategories", i.subcategory) : label("categories", i.category)}
                        {i.primary_color && ` · ${label("colors", i.primary_color)}`}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => replace(i)} disabled={!!busy} aria-label={t("home.changeAria", { name: i.name })}>
                      <RefreshCw /> <span className="hidden sm:inline">{t("common.change")}</span>
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex flex-wrap gap-2 pt-6">
                <Button onClick={wear} disabled={!!busy}>
                  {busy === "wear" ? <Loader2 className="animate-spin" /> : <Check />} {t("home.wearThis")}
                </Button>
                <Button variant="outline" onClick={save} disabled={!!busy || !!draft.savedId}>
                  {busy === "save" ? <Loader2 className="animate-spin" /> : <BookmarkCheck />} {draft.savedId ? t("outfit.saved") : t("home.saveOutfit")}
                </Button>
                <Button variant="outline" onClick={generate} disabled={!!busy}>
                  <RefreshCw /> {t("home.regenerate")}
                </Button>
                <Button variant="ghost" onClick={() => setDetails(true)}>
                  <Eye /> {t("home.viewDetails")}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
            <Wand2 className="size-8 text-muted-foreground" strokeWidth={1} />
            <p className="mt-4 font-display text-3xl">{t("home.ready")}</p>
            <Button className="mt-5" onClick={generate}>
              <Sparkles /> {t("home.suggest")}
            </Button>
          </div>
        )}
      </section>

      {/* Quick actions */}
      <section aria-label={t("home.quickAria")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStylePicker(true)}
          disabled={!wardrobe.length}
          className="group order-3 flex flex-col justify-between gap-8 rounded-2xl border border-border bg-card p-5 text-left transition-transform hover:-translate-y-0.5 disabled:opacity-50"
        >
          <Wand2 className="size-5" strokeWidth={1.5} />
          <span className="flex items-center justify-between text-sm font-medium">
            {t("home.quickStyle")} <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
          </span>
        </button>
        {[
          { href: "/studio", label: t("home.quickCreate"), icon: Sparkles, primary: true, order: "order-1" },
          { href: "/wardrobe/new", label: t("home.quickAdd"), icon: Plus, order: "order-2" },
          { href: tomorrow ? `/calendar?date=${tomorrow}` : "/calendar", label: t("home.quickPlan"), icon: CalendarPlus, order: "order-4" },
        ].map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className={
              (a.primary
                ? "group flex flex-col justify-between gap-8 rounded-2xl bg-primary p-5 text-primary-foreground transition-transform hover:-translate-y-0.5 "
                : "group flex flex-col justify-between gap-8 rounded-2xl border border-border bg-card p-5 transition-transform hover:-translate-y-0.5 ") + a.order
            }
          >
            <a.icon className="size-5" strokeWidth={1.5} />
            <span className="flex items-center justify-between text-sm font-medium">
              {a.label} <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
          </Link>
        ))}
      </section>

      {/* Stats */}
      <section aria-label={t("home.statsAria")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("home.statPieces")} value={stats.total} hint={stats.favorites ? t("home.statFavs", { n: stats.favorites }) : undefined} />
        <Stat label={t("home.statOutfits")} value={outfitCount} />
        <Stat label={t("home.statMostWorn")} value={<span className="text-3xl">{stats.mostUsedCategory ? label("categories", stats.mostUsedCategory) : "—"}</span>} hint={t("home.statCategory")} />
        <Stat label={t("home.statPlanned")} value={plans.filter((p) => today && p.scheduled_date >= today && p.status === "planned").length} hint={t("home.statNextDays")} />
      </section>

      {recent.length > 0 && (
        <section>
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p className="eyebrow">{t("home.recent")}</p>
              <h2 className="mt-2 font-display text-3xl">{t("home.newIn")}</h2>
            </div>
            <Link href="/wardrobe" className="text-sm text-muted-foreground hover:text-foreground">
              {t("common.viewAll")}
            </Link>
          </div>
          <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-6 sm:px-0">
            {recent.map((i) => (
              <Link key={i.id} href={`/wardrobe/${i.id}`} className="w-32 shrink-0 sm:w-auto">
                <ItemImage src={i.thumb_url} alt={i.name} className="aspect-[4/5] rounded-xl" />
                <p className="mt-2 truncate text-xs text-muted-foreground">{i.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <ItemPicker
        open={stylePicker}
        onOpenChange={setStylePicker}
        items={wardrobe}
        selected={[]}
        max={1}
        title={t("home.styleTitle")}
        description={t("home.styleDesc")}
        onConfirm={(ids) => ids[0] && router.push(`/wardrobe/${ids[0]}?advice=1`)}
      />

      <Dialog open={details && !!draft} onOpenChange={setDetails}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto p-0 sm:max-w-3xl">
          <DialogTitle className="sr-only">{draft?.title}</DialogTitle>
          {draft && <DraftOutfitCard draft={draft} itemsById={itemsById} className="border-0" />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
