"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  CalendarPlus,
  ChevronDown,
  Flame,
  Footprints,
  Layers,
  Plus,
  RefreshCw,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  Wand2,
  X,
} from "lucide-react"
import type { OutfitDraft, Profile, WardrobeItemView } from "@/lib/types"
import { SEASONS, STUDIO_MOODS, STUDIO_OCCASIONS, STUDIO_STYLES } from "@/lib/constants"
import { cn } from "@/lib/utils"
import type { TKey } from "@/lib/i18n/translator"
import { api, errorMessage } from "@/lib/client/api"
import { useSaveDraft } from "@/lib/client/use-save-draft"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Chip, ChipGroup, EmptyState, FieldLabel, ItemImage, NativeSelect, PageHeader, Weaving } from "@/components/brand/primitives"
import { ColorPicker } from "@/components/brand/color-picker"
import { ItemPicker } from "@/components/brand/item-picker"
import { DraftOutfitCard, DraftOutfitSkeleton } from "@/components/brand/draft-outfit"
import { useWeather, WeatherIcon } from "@/components/brand/weather-chip"
import { ScheduleDialog } from "@/components/brand/schedule-dialog"
import { useI18n } from "@/lib/i18n/client"

type AdjustKind = "add-layer" | "change-shoes" | "more-casual" | "more-formal" | "warmer" | "lighter" | "another"

const ADJUST: { kind: AdjustKind; label: TKey; icon: React.ComponentType<{ className?: string }> }[] = [
  { kind: "another", label: "studio.another", icon: RefreshCw },
  { kind: "add-layer", label: "studio.addLayer", icon: Layers },
  { kind: "change-shoes", label: "studio.changeShoes", icon: Footprints },
  { kind: "more-casual", label: "studio.moreCasual", icon: Shirt },
  { kind: "more-formal", label: "studio.moreFormal", icon: Sparkles },
  { kind: "warmer", label: "studio.warmer", icon: Snowflake },
  { kind: "lighter", label: "studio.lighter", icon: Sun },
]

function SingleChoice({
  label,
  options,
  value,
  onChange,
  group,
}: {
  label: string
  options: string[]
  value: string
  onChange: (v: string) => void
  group: "occasions" | "styles" | "moods"
}) {
  const { t, label: tl } = useI18n()
  const isCustom = value !== "" && !options.includes(value)
  const [custom, setCustom] = useState(isCustom)
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <Chip
            key={o}
            size="sm"
            selected={value === o}
            onClick={() => {
              setCustom(false)
              onChange(value === o ? "" : o)
            }}
          >
            {tl(group, o)}
          </Chip>
        ))}
        <Chip
          size="sm"
          selected={custom}
          onClick={() => {
            setCustom(!custom)
            if (custom) onChange("")
          }}
        >
          <Plus className="size-3" /> {t("studio.custom")}
        </Chip>
      </div>
      {custom && (
        <Input
          autoFocus
          className="mt-2"
          maxLength={60}
          placeholder={t("studio.customPh")}
          value={isCustom ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${t("studio.custom")}: ${label}`}
        />
      )}
    </div>
  )
}

export function Studio({
  wardrobe,
  profile,
  initialAnchor,
  similarTo,
  initialOccasion,
}: {
  wardrobe: WardrobeItemView[]
  profile: Profile
  initialAnchor?: string
  similarTo?: string
  initialOccasion?: string
}) {
  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const { t, label } = useI18n()
  const { weather, reason: weatherReason, loading: weatherLoading } = useWeather()

  const [occasion, setOccasion] = useState(initialOccasion ?? "")
  const [style, setStyle] = useState("")
  const [mood, setMood] = useState("")
  const [season, setSeason] = useState("")
  const [weatherMode, setWeatherMode] = useState<"current" | "manual" | "ignore">("current")
  const [temperature, setTemperature] = useState(18)
  const [anchors, setAnchors] = useState<string[]>(initialAnchor ? [initialAnchor] : [])
  const [excluded, setExcluded] = useState<string[]>([])
  const [colors, setColors] = useState<string[]>([])
  const [request, setRequest] = useState("")
  const [dressCode, setDressCode] = useState("")
  const [count, setCount] = useState(3)
  const [suggestMissing, setSuggestMissing] = useState(!!profile.ai_preferences?.suggestMissingPieces)
  const [moreOpen, setMoreOpen] = useState(false)
  const [picker, setPicker] = useState<null | "anchor" | "exclude">(null)

  const [results, setResults] = useState<OutfitDraft[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<{ key: string; itemId?: string } | null>(null)
  const [scheduleFor, setScheduleFor] = useState<OutfitDraft | null>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const { save, savingKey, savedIds } = useSaveDraft(itemsById)

  const unit = profile.temperature_unit ?? "C"
  const cats = new Set(wardrobe.map((i) => i.category))
  const notEnough = wardrobe.length < 2 || cats.size < 2

  async function generate() {
    setLoading(true)
    setError(null)
    setResults([])
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
    try {
      const { outfits } = await api<{ outfits: OutfitDraft[] }>("/api/ai/outfits", {
        occasion: occasion || undefined,
        style: style || undefined,
        mood: mood || undefined,
        season: season || undefined,
        weatherMode: weatherMode === "current" && !weather ? "ignore" : weatherMode,
        temperature: weatherMode === "manual" ? temperature : null,
        anchorItemIds: anchors,
        excludeItemIds: excluded,
        preferredColors: colors,
        request: request.trim() || undefined,
        dressCode: dressCode.trim() || undefined,
        count,
        suggestMissing,
        similarToOutfitId: similarTo,
      })
      setResults(outfits)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  // "Regenerate similar" deep link: generate immediately.
  const autoRan = useRef(false)
  useEffect(() => {
    if (similarTo && !autoRan.current && !notEnough) {
      autoRan.current = true
      generate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [similarTo])

  function replaceDraft(key: string, next: OutfitDraft) {
    setResults((list) => list.map((d) => (d.key === key ? next : d)))
  }

  async function replaceItem(draft: OutfitDraft, item: WardrobeItemView) {
    setBusy({ key: draft.key, itemId: item.id })
    try {
      const { outfit } = await api<{ outfit: OutfitDraft }>("/api/ai/replace", { outfit: draft, itemId: item.id })
      replaceDraft(draft.key, outfit)
      const newItem = outfit.itemIds.find((id) => !draft.itemIds.includes(id))
      toast.success(t("studio.swapped", { name: (newItem && itemsById.get(newItem)?.name) || t("studio.newPiece") }))
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  function removeItem(draft: OutfitDraft, item: WardrobeItemView) {
    if (draft.itemIds.length <= 2) return
    replaceDraft(draft.key, {
      ...draft,
      key: crypto.randomUUID(),
      savedId: undefined,
      itemIds: draft.itemIds.filter((id) => id !== item.id),
    })
  }

  async function adjust(draft: OutfitDraft, kind: AdjustKind) {
    setBusy({ key: draft.key })
    try {
      const { outfit } = await api<{ outfit: OutfitDraft }>("/api/ai/adjust", { outfit: draft, kind })
      replaceDraft(draft.key, outfit)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  async function saveAndSchedule(draft: OutfitDraft) {
    const id = savedIds[draft.key] ?? draft.savedId ?? (await save(draft))
    if (id) setScheduleFor({ ...draft, savedId: id })
  }

  if (notEnough) {
    return (
      <>
        <PageHeader eyebrow={t("studio.eyebrow")} title={t("studio.title")} />
        <EmptyState
          icon={<Wand2 className="size-10" strokeWidth={1} />}
          title={t("studio.notEnoughTitle")}
          description={t("studio.notEnoughBody")}
          action={
            <Link href="/wardrobe/new" className={buttonVariants({ size: "lg" })}>
              <Plus /> {t("nav.addClothing")}
            </Link>
          }
        />
      </>
    )
  }

  const anchorItems = anchors.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]
  const excludedItems = excluded.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]

  return (
    <>
      <PageHeader
        eyebrow={t("studio.eyebrow")}
        title={similarTo ? t("studio.similarTitle") : t("studio.title")}
        description={t("studio.builtFrom", { n: wardrobe.length })}
      />

      <div className="grid gap-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10">
        {/* Controls */}
        <aside className="space-y-6 lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)] lg:self-start lg:overflow-y-auto lg:pr-2">
          <SingleChoice group="occasions" label={t("studio.occasion")} options={STUDIO_OCCASIONS} value={occasion} onChange={setOccasion} />
          <SingleChoice group="styles" label={t("studio.style")} options={STUDIO_STYLES} value={style} onChange={setStyle} />
          <SingleChoice group="moods" label={t("studio.mood")} options={STUDIO_MOODS} value={mood} onChange={setMood} />

          <div>
            <FieldLabel>{t("studio.weather")}</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              <Chip size="sm" selected={weatherMode === "current"} onClick={() => setWeatherMode("current")}>
                {t("studio.currentWeather")}
              </Chip>
              <Chip size="sm" selected={weatherMode === "manual"} onClick={() => setWeatherMode("manual")}>
                {t("studio.setTemp")}
              </Chip>
              <Chip size="sm" selected={weatherMode === "ignore"} onClick={() => setWeatherMode("ignore")}>
                {t("studio.ignore")}
              </Chip>
            </div>
            {weatherMode === "current" && (
              <div className="mt-2 text-xs text-muted-foreground">
                {weatherLoading ? (
                  t("studio.checking")
                ) : weather ? (
                  <span className="flex items-center gap-1.5">
                    <WeatherIcon code={weather.current.code} isDay={weather.current.isDay} className="size-4" />
                    {t("studio.weatherLine", {
                      temp: `${Math.round(weather.current.temperature)}°${unit}`,
                      condition: label("weather", weather.current.code).toLowerCase(),
                      city: weather.location,
                    })}
                  </span>
                ) : weatherReason === "no_location" ? (
                  <span>
                    {t("studio.noCity")}{" "}
                    <Link href="/settings" className="underline underline-offset-2">
                      {t("studio.addInSettings")}
                    </Link>
                    {t("studio.willIgnore")}
                  </span>
                ) : (
                  t("studio.weatherUnavailable")
                )}
              </div>
            )}
            {weatherMode === "manual" && (
              <div className="mt-3 flex items-center gap-3">
                <input
                  type="range"
                  min={unit === "F" ? -4 : -20}
                  max={unit === "F" ? 104 : 40}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="flex-1 accent-primary"
                  aria-label={t("studio.temperature")}
                />
                <span className="w-12 text-right text-sm tabular-nums">
                  {temperature}°{unit}
                </span>
              </div>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="season">{t("studio.season")}</FieldLabel>
            <NativeSelect id="season" value={season} onChange={(e) => setSeason(e.target.value)}>
              <option value="">{t("studio.anySeason")}</option>
              {SEASONS.map((s) => (
                <option key={s} value={s}>
                  {label("seasons", s)}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div>
            <FieldLabel>{t("studio.buildAround")}</FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              {anchorItems.map((i) => (
                <span key={i.id} className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pr-2 pl-1 text-xs">
                  <ItemImage src={i.thumb_url} alt="" className="size-6 rounded-full" />
                  <span className="max-w-32 truncate">{i.name}</span>
                  <button type="button" aria-label={t("outfit.removeAria", { name: i.name })} onClick={() => setAnchors((a) => a.filter((x) => x !== i.id))}>
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <Button variant="outline" size="sm" onClick={() => setPicker("anchor")}>
                <Plus /> {anchorItems.length ? t("studio.changePieces") : t("studio.choose")}
              </Button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            className="flex w-full items-center justify-between border-t border-border pt-4 text-sm"
          >
            {t("studio.moreOptions")} <ChevronDown className={cn("size-4 transition-transform", moreOpen && "rotate-180")} />
          </button>

          {moreOpen && (
            <div className="animate-rise space-y-6">
              <div>
                <FieldLabel>{t("studio.leaveOut")}</FieldLabel>
                <div className="flex flex-wrap items-center gap-2">
                  {excludedItems.map((i) => (
                    <span key={i.id} className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs">
                      <span className="max-w-32 truncate">{i.name}</span>
                      <button type="button" aria-label={t("studio.allowAria", { name: i.name })} onClick={() => setExcluded((a) => a.filter((x) => x !== i.id))}>
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  <Button variant="outline" size="sm" onClick={() => setPicker("exclude")}>
                    <Plus /> {t("studio.exclude")}
                  </Button>
                </div>
              </div>
              <div>
                <FieldLabel>{t("studio.preferredColours")}</FieldLabel>
                <ColorPicker size={24} value={colors} onChange={setColors} />
              </div>
              <div>
                <FieldLabel htmlFor="dress-code">{t("studio.dressCode")}</FieldLabel>
                <Input id="dress-code" placeholder={t("studio.dressCodePh")} maxLength={120} value={dressCode} onChange={(e) => setDressCode(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="request">{t("studio.specific")}</FieldLabel>
                <Textarea
                  id="request"
                  rows={2}
                  maxLength={500}
                  placeholder={t("studio.specificPh")}
                  value={request}
                  onChange={(e) => setRequest(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>{t("studio.count")}</FieldLabel>
                <ChipGroup size="sm" options={["1", "2", "3", "4"]} value={[String(count)]} onChange={(v) => v[0] && setCount(Number(v[0]))} />
              </div>
              <label className="flex items-start justify-between gap-4 text-sm">
                <span>
                  {t("studio.suggestMissing")}
                  <span className="mt-0.5 block text-xs text-muted-foreground">{t("studio.suggestMissingHint")}</span>
                </span>
                <Switch checked={suggestMissing} onCheckedChange={(v) => setSuggestMissing(!!v)} />
              </label>
            </div>
          )}

          <Button size="lg" className="w-full" onClick={generate} disabled={loading}>
            <Sparkles /> {results.length ? t("studio.regenerate") : t("studio.create")}
          </Button>
        </aside>

        {/* Results */}
        <section ref={resultsRef} aria-live="polite" className="min-w-0 scroll-mt-20">
          {loading ? (
            <div className="space-y-6">
              <Weaving label={t("studio.composing")} className="py-6" />
              <DraftOutfitSkeleton />
            </div>
          ) : error ? (
            <EmptyState
              title={t("studio.noOutfitTitle")}
              description={error}
              action={
                <Button variant="outline" onClick={generate}>
                  <RefreshCw /> {t("common.tryAgain")}
                </Button>
              }
            />
          ) : results.length === 0 ? (
            <div className="flex min-h-96 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 text-center">
              <Wand2 className="size-9 text-muted-foreground" strokeWidth={1} />
              <p className="mt-5 font-display text-3xl">{t("studio.emptyTitle")}</p>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                {t("studio.emptyBody")}
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {results.map((d) => {
                const draft = { ...d, savedId: savedIds[d.key] ?? d.savedId }
                const isBusy = busy?.key === d.key
                return (
                  <div key={d.key} className="animate-rise">
                    <DraftOutfitCard
                      draft={draft}
                      itemsById={itemsById}
                      onSave={() => save(d)}
                      saving={savingKey === d.key}
                      busyItemId={isBusy ? busy?.itemId ?? "__all" : null}
                      onReplace={busy ? undefined : (item) => replaceItem(d, item)}
                      onRemove={busy ? undefined : (item) => removeItem(d, item)}
                      footer={
                        <div className="flex flex-wrap gap-2">
                          <Button variant="outline" size="sm" disabled={!!busy} onClick={() => adjust(d, "another")}>
                            <RefreshCw /> {t("studio.another")}
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={!!busy} />}>
                              <Flame /> {t("studio.adjust")} <ChevronDown />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-48">
                              {ADJUST.filter((a) => a.kind !== "another").map((a) => (
                                <DropdownMenuItem key={a.kind} onClick={() => adjust(d, a.kind)}>
                                  <a.icon /> {t(a.label)}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                          <Button variant="ghost" size="sm" disabled={!!busy || savingKey === d.key} onClick={() => saveAndSchedule(d)}>
                            <CalendarPlus /> {t("studio.planIt")}
                          </Button>
                        </div>
                      }
                    />
                  </div>
                )
              })}
              <p className="text-center text-xs text-muted-foreground">
                {t("studio.tip")}
              </p>
            </div>
          )}
        </section>
      </div>

      <ItemPicker
        open={picker === "anchor"}
        onOpenChange={(o) => !o && setPicker(null)}
        items={wardrobe}
        selected={anchors}
        onConfirm={(ids) => {
          setAnchors(ids)
          setExcluded((e) => e.filter((x) => !ids.includes(x)))
        }}
        title={t("studio.anchorTitle")}
        description={t("studio.anchorDesc")}
        max={3}
      />
      <ItemPicker
        open={picker === "exclude"}
        onOpenChange={(o) => !o && setPicker(null)}
        items={wardrobe}
        selected={excluded}
        onConfirm={(ids) => {
          setExcluded(ids)
          setAnchors((a) => a.filter((x) => !ids.includes(x)))
        }}
        title={t("studio.excludeTitle")}
        description={t("studio.excludeDesc")}
      />
      <ScheduleDialog
        outfitId={scheduleFor?.savedId ?? null}
        outfitTitle={scheduleFor?.title}
        defaultOccasion={scheduleFor?.occasion}
        onOpenChange={(o) => !o && setScheduleFor(null)}
      />
    </>
  )
}
