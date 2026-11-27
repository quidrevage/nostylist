"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkCheck,
  Check,
  CircleDashed,
  Loader2,
  PersonStanding,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Undo2,
  Wand2,
  X,
} from "lucide-react"
import type { ComponentMatch, LookComponent, MatchQuality, RecreatedLook, RecreateResult, WardrobeItemView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { lookSimilarity, similarityBand } from "@/lib/recreate"
import { toAnalysisDataUrl } from "@/lib/image-processing"
import { api, errorMessage } from "@/lib/client/api"
import { useSaveDraft } from "@/lib/client/use-save-draft"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ColorDot, EmptyState, ItemImage, Weaving } from "@/components/brand/primitives"
import { OutfitBoard } from "@/components/brand/outfit-board"
import { ItemPicker } from "@/components/brand/item-picker"
import { ImageDrop } from "@/components/virtual/image-drop"
import { useI18n } from "@/lib/i18n/client"
import type { TKey } from "@/lib/i18n/translator"

const QUALITY: Record<MatchQuality, { label: TKey; className: string }> = {
  exact: { label: "recreate.qExact", className: "bg-primary text-primary-foreground" },
  close: { label: "recreate.qClose", className: "bg-[#2F3A55] text-primary-foreground" },
  alternative: { label: "recreate.qAlternative", className: "bg-accent text-foreground" },
  missing: { label: "recreate.qMissing", className: "border border-dashed border-taupe text-muted-foreground" },
}

type Original = { itemId: string | null; quality: MatchQuality }

export function RecreateLook({ wardrobe }: { wardrobe: WardrobeItemView[] }) {
  const { t, label } = useI18n()
  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const [preview, setPreview] = useState<string | null>(null)
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<RecreateResult | null>(null)
  const [originals, setOriginals] = useState<Record<string, Original>[]>([])
  const [active, setActive] = useState(0)
  const [picking, setPicking] = useState<string | null>(null)
  const { save, savingKey, savedIds } = useSaveDraft(itemsById, "recreate")

  async function choose(file: File) {
    setError(null)
    setResult(null)
    if (preview) URL.revokeObjectURL(preview)
    setPreview(URL.createObjectURL(file))
    try {
      setDataUrl(await toAnalysisDataUrl(file))
    } catch {
      setDataUrl(null)
      setError(t("recreate.badImage"))
    }
  }

  function clear() {
    if (preview) URL.revokeObjectURL(preview)
    setPreview(null)
    setDataUrl(null)
    setResult(null)
    setError(null)
  }

  async function run() {
    if (!dataUrl) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await api<RecreateResult>("/api/ai/recreate", { image: dataUrl })
      setResult(res)
      setOriginals(res.looks.map((l) => Object.fromEntries(l.matches.map((m) => [m.componentId, { itemId: m.itemId, quality: m.quality }]))))
      setActive(0)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  /** Swap the piece used for one component, without regenerating anything. */
  function setMatch(lookIdx: number, componentId: string, itemId: string | null) {
    if (!result) return
    const looks = result.looks.map((look, i) => {
      if (i !== lookIdx) return look
      const orig = originals[i]?.[componentId]
      const matches: ComponentMatch[] = look.matches.map((m) => {
        if (m.componentId === componentId) {
          const restoring = orig && orig.itemId === itemId
          const prev = m.itemId
          return {
            ...m,
            itemId,
            quality: !itemId ? "missing" : restoring ? orig.quality : "alternative",
            edited: !restoring,
            // keep the previous piece on offer so the swap is reversible
            alternatives: Array.from(new Set([...(prev && prev !== itemId ? [prev] : []), ...m.alternatives.filter((a) => a !== itemId)])).slice(0, 5),
          }
        }
        // the same piece can't fill two roles
        return itemId && m.itemId === itemId ? { ...m, itemId: null, quality: "missing" as const, edited: true } : m
      })
      const itemIds = matches.map((m) => m.itemId).filter((id): id is string => !!id)
      return {
        ...look,
        matches,
        draft: {
          ...look.draft,
          key: crypto.randomUUID(),
          savedId: undefined,
          itemIds,
          colorPalette: Array.from(new Set(itemIds.map((id) => itemsById.get(id)?.primary_color).filter((c): c is string => !!c))),
        },
      } satisfies RecreatedLook
    })
    setResult({ ...result, looks })
  }

  if (wardrobe.length === 0) {
    return (
      <EmptyState
        icon={<Wand2 className="size-10" strokeWidth={1} />}
        title={t("mannequin.emptyWardrobeTitle")}
        description={t("recreate.emptyWardrobe")}
        action={
          <Link href="/wardrobe/new" className={buttonVariants({ size: "lg" })}>
            <Plus /> {t("nav.addClothing")}
          </Link>
        }
      />
    )
  }

  const look = result?.looks[active]
  const components = result?.components ?? []
  const pickingComponent = components.find((c) => c.id === picking)

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-10">
      {/* Reference */}
      <aside className="space-y-5 lg:sticky lg:top-8 lg:self-start">
        <ImageDrop
          preview={preview}
          onFile={choose}
          onClear={loading ? undefined : clear}
          title={t("recreate.upload")}
          hint={t("recreate.uploadHint")}
          className={preview ? "aspect-[4/5]" : undefined}
        />
        {preview && !result && (
          <Button size="lg" className="w-full" onClick={run} disabled={!dataUrl || loading}>
            {loading ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("recreate.cta")}
          </Button>
        )}
        {result && (
          <div className="space-y-4">
            {result.summary && <p className="text-sm leading-relaxed text-muted-foreground">{result.summary}</p>}
            <div>
              <p className="eyebrow mb-2">{t("recreate.components", { n: components.length })}</p>
              <ul className="space-y-2">
                {components.map((c) => {
                  const m = look?.matches.find((x) => x.componentId === c.id)
                  const matched = !!m?.itemId
                  return (
                    <li key={c.id} className="flex items-start gap-2.5 text-sm">
                      <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full", matched ? "bg-primary text-primary-foreground" : "border border-dashed border-taupe")}>
                        {matched ? <Check className="size-3" /> : <CircleDashed className="size-3 text-taupe" />}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <ColorDot color={c.color} size={9} />
                          <span className="font-medium">{c.name}</span>
                        </span>
                        <span className="block text-xs text-muted-foreground">{componentTraits(c, label)}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
            <Button variant="outline" className="w-full" onClick={clear}>
              <RefreshCw /> {t("recreate.another")}
            </Button>
          </div>
        )}
      </aside>

      {/* Result */}
      <section aria-live="polite" className="min-w-0">
        {loading ? (
          <div className="flex min-h-96 flex-col items-center justify-center rounded-2xl border border-border bg-card">
            <Weaving label={t("recreate.analyzing")} />
          </div>
        ) : error ? (
          <EmptyState
            title={t("recreate.errorTitle")}
            description={error}
            action={
              dataUrl ? (
                <Button variant="outline" onClick={run}>
                  <RefreshCw /> {t("common.tryAgain")}
                </Button>
              ) : undefined
            }
          />
        ) : !result ? (
          <div className="flex min-h-96 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 text-center">
            <Wand2 className="size-9 text-muted-foreground" strokeWidth={1} />
            <p className="mt-5 font-display text-3xl">{t("recreate.emptyTitle")}</p>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t("recreate.emptyBody")}</p>
            <ol className="mt-6 grid max-w-md gap-2 text-left text-xs text-muted-foreground sm:grid-cols-3">
              {(["recreate.step1", "recreate.step2", "recreate.step3"] as const).map((k, i) => (
                <li key={k} className="rounded-xl bg-card p-3">
                  <span className="font-display text-xl text-foreground">{i + 1}</span>
                  <span className="mt-1 block">{t(k)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : result.looks.length === 0 || !look ? (
          <EmptyState title={t("recreate.noMatchTitle")} description={t("recreate.noMatchBody")} />
        ) : (
          <div className="space-y-6">
            {result.looks.length > 1 && (
              <div role="tablist" aria-label={t("recreate.looks")} className="flex flex-wrap gap-2">
                {result.looks.map((l, i) => (
                  <button
                    key={i}
                    role="tab"
                    type="button"
                    aria-selected={i === active}
                    onClick={() => setActive(i)}
                    className={cn(
                      "flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors",
                      i === active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30"
                    )}
                  >
                    {i === 0 ? t("recreate.closest") : t("recreate.alternativeN", { n: i })}
                    <span className={cn("tabular-nums text-xs", i === active ? "opacity-80" : "text-muted-foreground")}>
                      {lookSimilarity(components, l.matches)}%
                    </span>
                  </button>
                ))}
              </div>
            )}

            <LookView
              key={active}
              look={look}
              components={components}
              itemsById={itemsById}
              saving={savingKey === look.draft.key}
              savedId={savedIds[look.draft.key] ?? look.draft.savedId}
              onSave={() => save(look.draft)}
              onSwap={(componentId, itemId) => setMatch(active, componentId, itemId)}
              onPick={(componentId) => setPicking(componentId)}
              original={originals[active] ?? {}}
            />
          </div>
        )}
      </section>

      <ItemPicker
        open={!!picking}
        onOpenChange={(o) => !o && setPicking(null)}
        items={pickingComponent ? wardrobe.filter((i) => i.category === pickingComponent.category || (["tops", "outerwear"].includes(i.category) && ["tops", "outerwear"].includes(pickingComponent.category))) : []}
        selected={(() => {
          const id = look?.matches.find((m) => m.componentId === picking)?.itemId
          return id ? [id] : []
        })()}
        max={1}
        title={t("recreate.pickTitle")}
        description={pickingComponent ? t("recreate.pickDesc", { name: pickingComponent.name }) : undefined}
        onConfirm={(ids) => {
          if (picking) setMatch(active, picking, ids[0] ?? null)
          setPicking(null)
        }}
      />
    </div>
  )
}

function componentTraits(c: LookComponent, label: (g: "colors" | "patterns", v: string) => string) {
  return [c.color ? label("colors", c.color) : null, c.pattern && c.pattern !== "solid" ? label("patterns", c.pattern) : null, c.silhouette, c.texture]
    .filter(Boolean)
    .join(" · ")
}

function LookView({
  look,
  components,
  itemsById,
  saving,
  savedId,
  onSave,
  onSwap,
  onPick,
  original,
}: {
  look: RecreatedLook
  components: LookComponent[]
  itemsById: Map<string, WardrobeItemView>
  saving: boolean
  savedId?: string
  onSave: () => void
  onSwap: (componentId: string, itemId: string | null) => void
  onPick: (componentId: string) => void
  original: Record<string, Original>
}) {
  const { t, label } = useI18n()
  const items = look.draft.itemIds.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]
  const score = lookSimilarity(components, look.matches)
  const band = similarityBand(score)
  const missing = look.matches.filter((m) => !m.itemId)
  const edited = look.matches.some((m) => m.edited)

  return (
    <article className="@container animate-rise overflow-hidden rounded-2xl border border-border bg-card">
      <div className="grid @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="p-3">
          <OutfitBoard items={items} />
        </div>
        <div className="flex flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">{t("recreate.eyebrow")}</p>
              <h3 className="mt-2 font-display text-3xl leading-tight">{look.draft.title}</h3>
            </div>
            <Button variant={savedId ? "secondary" : "default"} size="sm" onClick={onSave} disabled={saving || !!savedId || !items.length} className="shrink-0">
              {saving ? <Loader2 className="animate-spin" /> : savedId ? <BookmarkCheck /> : <Bookmark />}
              {savedId ? t("outfit.saved") : t("outfit.save")}
            </Button>
          </div>
          {look.draft.description && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{look.draft.description}</p>}

          {/* Similarity */}
          <div className="mt-5 rounded-xl bg-muted/60 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="eyebrow">{t("recreate.similarity")}</p>
              <p className="font-display text-3xl leading-none tabular-nums">{score}%</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label={t("recreate.similarity")}>
              <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${score}%` }} />
            </div>
            <p className="mt-2 text-xs font-medium">{t(band === "high" ? "recreate.bandHigh" : band === "medium" ? "recreate.bandMedium" : "recreate.bandLow")}</p>
            {look.similarityNote && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{look.similarityNote}</p>}
            {edited && <p className="mt-1 text-[11px] text-muted-foreground">{t("recreate.editedNote")}</p>}
          </div>

          {/* Component → wardrobe mapping */}
          <p className="eyebrow mt-6 mb-1">{t("recreate.howMatched")}</p>
          <ul className="divide-y divide-border">
            {components.map((c) => {
              const m = look.matches.find((x) => x.componentId === c.id)
              if (!m) return null
              const item = m.itemId ? itemsById.get(m.itemId) : undefined
              const q = QUALITY[m.quality]
              const alts = m.alternatives.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]
              const orig = original[c.id]
              return (
                <li key={c.id} className="py-3">
                  <div className="flex items-center gap-3">
                    {item ? (
                      <Link href={`/wardrobe/${item.id}`} className="shrink-0">
                        <ItemImage src={item.thumb_url} alt={item.name} className="size-14 rounded-lg" />
                      </Link>
                    ) : (
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-taupe/70 text-taupe">
                        <CircleDashed className="size-5" strokeWidth={1.4} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-muted-foreground">
                        {c.name}
                      </p>
                      <p className="truncate text-sm">{item ? item.name : t("recreate.notOwned")}</p>
                      <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase", q.className)}>{t(q.label)}</span>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={t("recreate.swapAria", { name: c.name })} />}>
                        <ArrowLeftRight /> <span className="hidden sm:inline">{t("recreate.swap")}</span>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-64">
                        {alts.length > 0 && (
                          <DropdownMenuGroup>
                            <DropdownMenuLabel>{t("recreate.fromWardrobe")}</DropdownMenuLabel>
                            {alts.map((a) => (
                              <DropdownMenuItem key={a.id} onClick={() => onSwap(c.id, a.id)}>
                                <ItemImage src={a.thumb_url} alt="" className="size-7 rounded" />
                                <span className="truncate">{a.name}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuGroup>
                        )}
                        <DropdownMenuItem onClick={() => onPick(c.id)}>
                          <Plus /> {t("recreate.chooseOther")}
                        </DropdownMenuItem>
                        {orig && orig.itemId !== m.itemId && (
                          <DropdownMenuItem onClick={() => onSwap(c.id, orig.itemId)}>
                            <Undo2 /> {t("recreate.restore")}
                          </DropdownMenuItem>
                        )}
                        {m.itemId && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onSwap(c.id, null)}>
                              <X /> {t("recreate.leaveOut")}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {m.reason && <p className="mt-2 pl-[4.25rem] text-xs leading-relaxed text-muted-foreground">{m.reason}</p>}
                </li>
              )
            })}
          </ul>

          {missing.length > 0 && (
            <div className="mt-4 rounded-xl border border-dashed border-border p-4">
              <p className="eyebrow mb-2">{t("recreate.couldNot")}</p>
              <ul className="space-y-2">
                {missing.map((m) => {
                  const c = components.find((x) => x.id === m.componentId)
                  if (!c) return null
                  const q = [label("colors", c.color), c.name].filter(Boolean).join(" ")
                  return (
                    <li key={m.componentId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">{c.name}</span>
                      <Link href={`/virtual/discover?q=${encodeURIComponent(q)}`} className={buttonVariants({ variant: "outline", size: "xs" })}>
                        <Search /> {t("recreate.findOnline")}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {look.draft.stylingTips.length > 0 && (
            <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
              {look.draft.stylingTips.map((tip, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-taupe" /> {tip}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-5">
            <Link
              href={`/virtual/mannequin?items=${look.draft.itemIds.join(",")}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), !items.length && "pointer-events-none opacity-50")}
            >
              <PersonStanding /> {t("recreate.tryOn")}
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}
