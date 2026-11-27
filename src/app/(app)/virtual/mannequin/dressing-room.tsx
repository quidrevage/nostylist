"use client"

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  FolderOpen,
  Layers,
  Loader2,
  Maximize2,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Shirt,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react"
import type { MannequinLayer, OutfitDraft, OutfitView, WardrobeItemView } from "@/lib/types"
import { CATEGORIES } from "@/lib/constants"
import { cn } from "@/lib/utils"
import { addLayer, moveLayer, normalizeZ, slotFor, STAGE_H, STAGE_W } from "@/lib/mannequin"
import { getCutout, type Cutout } from "@/lib/client/cutout"
import { createClient } from "@/lib/supabase/client"
import { saveOutfitDraft, updateOutfitComposition } from "@/lib/client/outfits"
import { api, errorMessage } from "@/lib/client/api"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Chip, EmptyState, FieldLabel, ItemImage } from "@/components/brand/primitives"
import { OutfitBoard } from "@/components/brand/outfit-board"
import { ItemPicker } from "@/components/brand/item-picker"
import { MannequinFigure } from "@/components/virtual/mannequin-figure"
import { useI18n } from "@/lib/i18n/client"

// ---------------------------------------------------------------------------
// History (undo / redo)
// ---------------------------------------------------------------------------

type History = { past: MannequinLayer[][]; present: MannequinLayer[]; future: MannequinLayer[][] }
type Action =
  | { type: "commit"; layers: MannequinLayer[] }
  | { type: "preview"; layers: MannequinLayer[] }
  | { type: "settle"; from: MannequinLayer[] }
  | { type: "undo" }
  | { type: "redo" }

function historyReducer(h: History, a: Action): History {
  switch (a.type) {
    case "commit":
      return { past: [...h.past, h.present].slice(-80), present: a.layers, future: [] }
    case "preview":
      return { ...h, present: a.layers }
    case "settle":
      // end of a drag/resize gesture: record the state the gesture started from
      return a.from === h.present ? h : { past: [...h.past, a.from].slice(-80), present: h.present, future: [] }
    case "undo":
      if (!h.past.length) return h
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
    case "redo":
      if (!h.future.length) return h
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
  }
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

function anchorFor(item: WardrobeItemView): "top" | "bottom" | "center" {
  if (item.category === "shoes" || item.subcategory === "Hats") return "bottom"
  if (item.category === "accessories" && item.subcategory !== "Scarves" && item.subcategory !== "Belts" && item.subcategory !== "Jewelry")
    return "center"
  if (item.subcategory === "Belts") return "center"
  return "top"
}

/** Garment rectangle in stage units (before the layer's own offset/scale). */
function garmentBox(item: WardrobeItemView, aspect: number) {
  const s = slotFor(item)
  let gw = s.w
  let gh = s.w / aspect
  if (gh > s.h) {
    gh = s.h
    gw = s.h * aspect
  }
  const anchor = anchorFor(item)
  const gx = s.x + (s.w - gw) / 2
  const gy = anchor === "top" ? s.y : anchor === "bottom" ? s.y + s.h - gh : s.y + (s.h - gh) / 2
  return { gx, gy, gw, gh, cx: gx + gw / 2, cy: gy + gh / 2 }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type CutoutState = Record<string, Cutout | "error">

export function DressingRoom({
  wardrobe,
  outfits,
  initialOutfit,
  initialLayers,
}: {
  wardrobe: WardrobeItemView[]
  outfits: OutfitView[]
  initialOutfit: OutfitView | null
  initialLayers: MannequinLayer[]
}) {
  const { t, label } = useI18n()
  const router = useRouter()
  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const lookup = useCallback((id: string) => itemsById.get(id), [itemsById])

  const [hist, dispatch] = useReducer(historyReducer, { past: [], present: initialLayers, future: [] })
  const layers = hist.present
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<"front" | "back">("front")
  const [cat, setCat] = useState<string>("all")
  const [dragOver, setDragOver] = useState(false)
  const [cutouts, setCutouts] = useState<CutoutState>({})
  const [replaceFor, setReplaceFor] = useState<string | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  const [openSaved, setOpenSaved] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(initialOutfit?.id ?? null)
  const [title, setTitle] = useState(initialOutfit?.title ?? "")
  const [saving, setSaving] = useState(false)
  const [styling, setStyling] = useState(false)
  const [aiDraft, setAiDraft] = useState<OutfitDraft | null>(null)
  const [mobilePanel, setMobilePanel] = useState<"wardrobe" | "layers">("wardrobe")

  const svgRef = useRef<SVGSVGElement>(null)
  const gesture = useRef<null | {
    kind: "move" | "scale"
    itemId: string
    from: MannequinLayer[]
    start: { x: number; y: number }
    base: MannequinLayer
    center: { x: number; y: number }
  }>(null)

  // ---- cut-outs -----------------------------------------------------------
  const layerIds = layers.map((l) => l.itemId).join(",")
  useEffect(() => {
    for (const id of layerIds ? layerIds.split(",") : []) {
      const item = itemsById.get(id)
      const url = item?.image_url ?? item?.thumb_url
      if (!item || !url) continue
      getCutout(id, url).then(
        (c) => setCutouts((s) => (s[id] === c ? s : { ...s, [id]: c })),
        () => setCutouts((s) => ({ ...s, [id]: "error" }))
      )
    }
  }, [layerIds, itemsById])

  // ---- layer operations ---------------------------------------------------
  const commit = useCallback((next: MannequinLayer[]) => dispatch({ type: "commit", layers: next }), [])

  function addItem(id: string) {
    const item = itemsById.get(id)
    if (!item) return
    if (layers.some((l) => l.itemId === id)) {
      setSelected(id)
      return
    }
    const next = addLayer(layers, item, lookup)
    const dropped = layers.find((l) => !next.some((n) => n.itemId === l.itemId))
    commit(next)
    setSelected(id)
    if (dropped) {
      const old = itemsById.get(dropped.itemId)
      if (old) toast(t("mannequin.swappedOut", { name: old.name }))
    }
  }

  function removeLayer(id: string) {
    commit(normalizeZ(layers.filter((l) => l.itemId !== id)))
    if (selected === id) setSelected(null)
  }

  function updateLayer(id: string, patch: Partial<MannequinLayer>, record = true) {
    const next = layers.map((l) => (l.itemId === id ? { ...l, ...patch } : l))
    dispatch(record ? { type: "commit", layers: next } : { type: "preview", layers: next })
  }

  function replaceLayer(oldId: string, newId: string) {
    if (oldId === newId) return
    const old = layers.find((l) => l.itemId === oldId)
    if (!old) return
    const without = layers.filter((l) => l.itemId !== oldId && l.itemId !== newId)
    commit(normalizeZ([...without, { itemId: newId, dx: 0, dy: 0, scale: 1, z: old.z }]))
    setSelected(newId)
  }

  function reset() {
    if (!layers.length) return
    commit([])
    setSelected(null)
    setAiDraft(null)
  }

  // ---- keyboard shortcuts -------------------------------------------------
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (target.closest("input, textarea, select, [contenteditable=true]")) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault()
        dispatch({ type: e.shiftKey ? "redo" : "undo" })
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault()
        dispatch({ type: "redo" })
      } else if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault()
        removeLayer(selected)
      } else if (selected && e.key.startsWith("Arrow")) {
        e.preventDefault()
        const l = layers.find((x) => x.itemId === selected)
        if (!l) return
        const step = e.shiftKey ? 10 : 2
        const dir = view === "back" ? -1 : 1
        const dx = e.key === "ArrowLeft" ? -step * dir : e.key === "ArrowRight" ? step * dir : 0
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0
        updateLayer(selected, { dx: l.dx + dx, dy: l.dy + dy })
      } else if (e.key === "Escape") {
        setSelected(null)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  // ---- pointer gestures on the stage -------------------------------------
  function toStage(e: { clientX: number; clientY: number }) {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const m = svg.getScreenCTM()
    if (!m) return { x: 0, y: 0 }
    const p = pt.matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }

  function startGesture(e: React.PointerEvent, kind: "move" | "scale", layer: MannequinLayer, center: { x: number; y: number }) {
    e.stopPropagation()
    e.preventDefault()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    setSelected(layer.itemId)
    gesture.current = { kind, itemId: layer.itemId, from: layers, start: toStage(e), base: layer, center }
  }

  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current
    if (!g) return
    const p = toStage(e)
    if (g.kind === "move") {
      const dir = view === "back" ? -1 : 1
      updateLayer(
        g.itemId,
        {
          dx: Math.round(g.base.dx + (p.x - g.start.x) * dir),
          dy: Math.round(g.base.dy + (p.y - g.start.y)),
        },
        false
      )
    } else {
      const c = g.center
      const d0 = Math.hypot(g.start.x - c.x, g.start.y - c.y) || 1
      const d1 = Math.hypot(p.x - c.x, p.y - c.y)
      const scale = Math.min(2, Math.max(0.4, +(g.base.scale * (d1 / d0)).toFixed(3)))
      updateLayer(g.itemId, { scale }, false)
    }
  }

  function endGesture() {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    dispatch({ type: "settle", from: g.from })
  }

  const sliderFrom = useRef<MannequinLayer[] | null>(null)
  function settleSlider() {
    if (!sliderFrom.current) return
    dispatch({ type: "settle", from: sliderFrom.current })
    sliderFrom.current = null
  }

  // ---- AI: complete the look ---------------------------------------------
  async function styleWithAI() {
    if (!layers.length) return
    setStyling(true)
    try {
      const anchors = [...layers].sort((a, b) => b.z - a.z).slice(0, 5).map((l) => l.itemId)
      const { outfits: drafts } = await api<{ outfits: OutfitDraft[] }>("/api/ai/outfits", {
        anchorItemIds: anchors,
        count: 1,
        weatherMode: "current",
      })
      const draft = drafts[0]
      if (!draft) throw new Error()
      let next = layers
      for (const id of draft.itemIds) {
        const it = itemsById.get(id)
        if (it && !next.some((l) => l.itemId === id)) next = addLayer(next, it, lookup)
      }
      const added = next.length - layers.length
      commit(next)
      setAiDraft(draft)
      if (!title.trim()) setTitle(draft.title)
      toast.success(added ? t("mannequin.aiAdded", { n: added }) : t("mannequin.aiComplete"))
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setStyling(false)
    }
  }

  // ---- save ---------------------------------------------------------------
  const pieces = layers.map((l) => itemsById.get(l.itemId)).filter(Boolean) as WardrobeItemView[]

  async function save(asNew: boolean) {
    if (!layers.length) return
    const name = title.trim() || t("mannequin.defaultTitle")
    setSaving(true)
    const supabase = createClient()
    try {
      if (editingId && !asNew) {
        await updateOutfitComposition(supabase, editingId, { title: name, layout: layers }, itemsById)
        toast.success(t("mannequin.updated"), {
          action: { label: t("common.view"), onClick: () => router.push(`/outfits/${editingId}`) },
        })
      } else {
        const palette = Array.from(new Set(pieces.map((p) => p.primary_color).filter((c): c is string => !!c)))
        const id = await saveOutfitDraft(
          supabase,
          {
            key: crypto.randomUUID(),
            title: name,
            description: aiDraft?.description ?? "",
            occasion: aiDraft?.occasion ?? "",
            style: aiDraft?.style ?? "",
            weatherNotes: "",
            colorPalette: palette,
            itemIds: layers.map((l) => l.itemId),
            stylingTips: aiDraft?.stylingTips ?? [],
            reasoning: aiDraft?.reasoning ?? "",
            layout: layers,
          },
          itemsById,
          "mannequin"
        )
        setEditingId(id)
        window.history.replaceState(null, "", `/virtual/mannequin?outfit=${id}`)
        toast.success(t("outfit.savedToast"), {
          action: { label: t("common.view"), onClick: () => router.push(`/outfits/${id}`) },
        })
      }
      setTitle(name)
      setSaveOpen(false)
    } catch {
      toast.error(t("outfit.saveError"))
    } finally {
      setSaving(false)
    }
  }

  // ---- render -------------------------------------------------------------
  if (wardrobe.length === 0) {
    return (
      <EmptyState
        icon={<Shirt className="size-10" strokeWidth={1} />}
        title={t("mannequin.emptyWardrobeTitle")}
        description={t("mannequin.emptyWardrobeBody")}
        action={
          <Link href="/wardrobe/new" className={buttonVariants({ size: "lg" })}>
            <Plus /> {t("nav.addClothing")}
          </Link>
        }
      />
    )
  }

  const panelItems = wardrobe.filter((i) => cat === "all" || i.category === cat)
  const sortedLayers = [...layers].sort((a, b) => a.z - b.z)
  const selectedLayer = layers.find((l) => l.itemId === selected) ?? null
  const replaceItem = replaceFor ? itemsById.get(replaceFor) : undefined

  const wardrobePanel = (
    <section aria-label={t("mannequin.wardrobe")} className="flex min-h-0 flex-col">
      <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-3">
        <Chip size="sm" selected={cat === "all"} onClick={() => setCat("all")}>
          {t("common.all")}
        </Chip>
        {CATEGORIES.map((c) => (
          <Chip key={c.id} size="sm" selected={cat === c.id} onClick={() => setCat(c.id)}>
            {label("categories", c.id)}
          </Chip>
        ))}
      </div>
      <ul className="grid grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6 lg:max-h-[calc(100dvh-15rem)] lg:grid-cols-2">
        {panelItems.map((item) => {
          const on = layers.some((l) => l.itemId === item.id)
          return (
            <li key={item.id}>
              <button
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/x-ns-item", item.id)
                  e.dataTransfer.effectAllowed = "copy"
                }}
                onClick={() => (on ? removeLayer(item.id) : addItem(item.id))}
                aria-pressed={on}
                aria-label={on ? t("mannequin.takeOff", { name: item.name }) : t("mannequin.putOn", { name: item.name })}
                title={item.name}
                className={cn(
                  "group relative block w-full cursor-grab overflow-hidden rounded-xl border bg-card transition-all active:cursor-grabbing",
                  on ? "border-primary ring-1 ring-primary" : "border-border hover:border-foreground/30"
                )}
              >
                <ItemImage src={item.thumb_url} alt="" className="aspect-square w-full" />
                {on && (
                  <span className="absolute top-1.5 right-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-primary-foreground uppercase">
                    {t("mannequin.on")}
                  </span>
                )}
                <span className="block truncate px-2 py-1.5 text-left text-[11px] text-muted-foreground">{item.name}</span>
              </button>
            </li>
          )
        })}
        {panelItems.length === 0 && (
          <li className="col-span-full py-8 text-center text-xs text-muted-foreground">{t("mannequin.noneInCategory")}</li>
        )}
      </ul>
    </section>
  )

  const layersPanel = (
    <section aria-label={t("mannequin.layers")} className="flex flex-col gap-3">
      {sortedLayers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground">
          {t("mannequin.noLayers")}
        </p>
      ) : (
        <ol className="space-y-1.5">
          {[...sortedLayers].reverse().map((l, i, arr) => {
            const item = itemsById.get(l.itemId)
            if (!item) return null
            const active = selected === l.itemId
            return (
              <li
                key={l.itemId}
                className={cn(
                  "flex items-center gap-2 rounded-xl border bg-card p-1.5 pr-1 transition-colors",
                  active ? "border-primary" : "border-border"
                )}
              >
                <button type="button" onClick={() => setSelected(active ? null : l.itemId)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <ItemImage src={item.thumb_url} alt="" className="size-10 shrink-0 rounded-lg" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium">{item.name}</span>
                    <span className="block text-[10px] text-muted-foreground">
                      {item.subcategory ? label("subcategories", item.subcategory) : label("categories", item.category)}
                    </span>
                  </span>
                </button>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon-xs" disabled={i === 0} onClick={() => commit(moveLayer(layers, l.itemId, 1))} aria-label={t("mannequin.bringForward", { name: item.name })}>
                    <ArrowUp />
                  </Button>
                  <Button variant="ghost" size="icon-xs" disabled={i === arr.length - 1} onClick={() => commit(moveLayer(layers, l.itemId, -1))} aria-label={t("mannequin.sendBackward", { name: item.name })}>
                    <ArrowDown />
                  </Button>
                  <Button variant="ghost" size="icon-xs" onClick={() => setReplaceFor(l.itemId)} aria-label={t("outfit.replaceAria", { name: item.name })}>
                    <RefreshCw />
                  </Button>
                  <Button variant="ghost" size="icon-xs" onClick={() => removeLayer(l.itemId)} aria-label={t("outfit.removeAria", { name: item.name })}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {selectedLayer && (
        <div className="animate-rise space-y-3 rounded-xl bg-muted/60 p-3">
          <div className="flex items-center justify-between">
            <p className="eyebrow">{t("mannequin.fit")}</p>
            <Button variant="ghost" size="xs" onClick={() => updateLayer(selectedLayer.itemId, { dx: 0, dy: 0, scale: 1 })}>
              <RotateCcw /> {t("mannequin.resetFit")}
            </Button>
          </div>
          <label className="flex items-center gap-3 text-xs">
            <Maximize2 className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="sr-only">{t("mannequin.size")}</span>
            <input
              type="range"
              min={40}
              max={200}
              value={Math.round(selectedLayer.scale * 100)}
              onChange={(e) => updateLayer(selectedLayer.itemId, { scale: Number(e.target.value) / 100 }, false)}
              onPointerDown={() => (sliderFrom.current = layers)}
              onKeyDown={() => {
                if (!sliderFrom.current) sliderFrom.current = layers
              }}
              onPointerUp={settleSlider}
              onKeyUp={settleSlider}
              onBlur={settleSlider}
              className="flex-1 accent-primary"
              aria-label={t("mannequin.size")}
            />
            <span className="w-9 text-right tabular-nums">{Math.round(selectedLayer.scale * 100)}%</span>
          </label>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t("mannequin.fitHint")}</p>
        </div>
      )}

      {aiDraft && (aiDraft.reasoning || aiDraft.stylingTips.length > 0) && (
        <div className="rounded-xl border border-border bg-card p-3 text-xs">
          <p className="eyebrow mb-1.5">{t("outfitDetail.stylistNotes")}</p>
          {aiDraft.reasoning && <p className="leading-relaxed">{aiDraft.reasoning}</p>}
          {aiDraft.stylingTips.length > 0 && (
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {aiDraft.stylingTips.map((tip, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-taupe" /> {tip}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-0.5">
          {(["front", "back"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={cn("rounded-full px-3.5 py-1.5 text-xs transition-colors", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {v === "front" ? t("mannequin.front") : t("mannequin.back")}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="outline" size="icon-sm" onClick={() => dispatch({ type: "undo" })} disabled={!hist.past.length} aria-label={t("mannequin.undo")} title={`${t("mannequin.undo")} (Ctrl+Z)`}>
            <Undo2 />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => dispatch({ type: "redo" })} disabled={!hist.future.length} aria-label={t("mannequin.redo")} title={`${t("mannequin.redo")} (Ctrl+Shift+Z)`}>
            <Redo2 />
          </Button>
          <Button variant="outline" size="sm" onClick={reset} disabled={!layers.length}>
            <RotateCcw /> {t("mannequin.reset")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOpenSaved(true)}>
            <FolderOpen /> <span className="hidden sm:inline">{t("mannequin.openSaved")}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={styleWithAI} disabled={!layers.length || styling}>
            {styling ? <Loader2 className="animate-spin" /> : <Sparkles />} <span className="hidden sm:inline">{t("mannequin.completeLook")}</span>
          </Button>
          <Button size="sm" onClick={() => setSaveOpen(true)} disabled={!layers.length}>
            <Bookmark /> {editingId ? t("mannequin.saveChanges") : t("outfit.save")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[232px_minmax(0,1fr)_256px] lg:gap-6">
        {/* Wardrobe (desktop) */}
        <div className="hidden lg:block">{wardrobePanel}</div>

        {/* Stage */}
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("text/x-ns-item")) {
              e.preventDefault()
              e.dataTransfer.dropEffect = "copy"
              setDragOver(true)
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            const id = e.dataTransfer.getData("text/x-ns-item")
            if (id) addItem(id)
          }}
          className={cn(
            "relative overflow-hidden rounded-3xl border bg-[radial-gradient(120%_80%_at_50%_10%,#FBFAF7_0%,#EEEBE5_70%,#E7E2D9_100%)] transition-colors",
            dragOver ? "border-primary" : "border-border"
          )}
        >
          <p className="pointer-events-none absolute top-4 left-5 eyebrow">
            {view === "front" ? t("mannequin.front") : t("mannequin.back")}
            {editingId && title ? ` · ${title}` : ""}
          </p>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
            role="img"
            aria-label={t("mannequin.stageAria", { n: layers.length })}
            className="mx-auto block h-[min(72dvh,760px)] w-full touch-none select-none"
            onPointerMove={onPointerMove}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
            onPointerDown={() => setSelected(null)}
          >
            <defs>
              <filter id="garment-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#101522" floodOpacity="0.16" />
              </filter>
            </defs>
            <MannequinFigure view={view} />
            <g transform={view === "back" ? `translate(${STAGE_W} 0) scale(-1 1)` : undefined} style={view === "back" ? { filter: "brightness(0.9) saturate(0.92)" } : undefined}>
              {sortedLayers.map((l) => {
                const item = itemsById.get(l.itemId)
                if (!item) return null
                const c = cutouts[l.itemId]
                const ready = c && c !== "error"
                const aspect = ready ? c.aspect : 0.8
                const b = garmentBox(item, aspect)
                const tf = `translate(${b.cx + l.dx} ${b.cy + l.dy}) scale(${l.scale}) translate(${-b.cx} ${-b.cy})`
                const active = selected === l.itemId
                return (
                  <g
                    key={l.itemId}
                    transform={tf}
                    className="cursor-move"
                    onPointerDown={(e) => startGesture(e, "move", l, { x: b.cx + l.dx, y: b.cy + l.dy })}
                  >
                    {ready ? (
                      <image
                        href={c.src}
                        x={b.gx}
                        y={b.gy}
                        width={b.gw}
                        height={b.gh}
                        preserveAspectRatio="xMidYMid meet"
                        filter="url(#garment-shadow)"
                        className="animate-[ns-rise_.45s_ease-out]"
                      />
                    ) : c === "error" && item.thumb_url ? (
                      <image href={item.thumb_url} x={b.gx} y={b.gy} width={b.gw} height={b.gh} preserveAspectRatio="xMidYMid meet" opacity={0.92} />
                    ) : (
                      <rect x={b.gx} y={b.gy} width={b.gw} height={b.gh} rx={18} className="fill-card/60 animate-pulse" />
                    )}
                    {active && (
                      <>
                        <rect
                          x={b.gx - 6}
                          y={b.gy - 6}
                          width={b.gw + 12}
                          height={b.gh + 12}
                          rx={10}
                          fill="none"
                          stroke="#101522"
                          strokeWidth={1.4 / l.scale}
                          strokeDasharray={`${6 / l.scale} ${5 / l.scale}`}
                          vectorEffect="non-scaling-stroke"
                        />
                        <circle
                          cx={b.gx + b.gw + 6}
                          cy={b.gy + b.gh + 6}
                          r={9 / l.scale}
                          fill="#101522"
                          stroke="#F7F6F3"
                          strokeWidth={2 / l.scale}
                          className="cursor-nwse-resize"
                          onPointerDown={(e) => startGesture(e, "scale", l, { x: b.cx + l.dx, y: b.cy + l.dy })}
                        >
                          <title>{t("mannequin.size")}</title>
                        </circle>
                      </>
                    )}
                  </g>
                )
              })}
            </g>
          </svg>

          {layers.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-6">
              <p className="rounded-full bg-card/90 px-4 py-2 text-center text-xs text-muted-foreground shadow-sm backdrop-blur">
                {t("mannequin.dropHint")}
              </p>
            </div>
          )}
          {view === "back" && layers.length > 0 && (
            <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-[11px] text-muted-foreground">{t("mannequin.backNote")}</p>
          )}
          {dragOver && <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-dashed border-primary/40" />}
        </div>

        {/* Layers (desktop) */}
        <div className="hidden lg:block">
          <p className="eyebrow mb-3 flex items-center gap-1.5">
            <Layers className="size-3.5" /> {t("mannequin.layers")}
          </p>
          {layersPanel}
        </div>

        {/* Mobile panels */}
        <div className="lg:hidden">
          <div className="mb-3 flex gap-1 rounded-full border border-border bg-card p-0.5">
            {(["wardrobe", "layers"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setMobilePanel(p)}
                aria-pressed={mobilePanel === p}
                className={cn("flex-1 rounded-full py-1.5 text-xs", mobilePanel === p ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              >
                {p === "wardrobe" ? t("mannequin.wardrobe") : `${t("mannequin.layers")} (${layers.length})`}
              </button>
            ))}
          </div>
          {mobilePanel === "wardrobe" ? wardrobePanel : layersPanel}
        </div>
      </div>

      {/* Replace one layer */}
      <ItemPicker
        open={!!replaceFor}
        onOpenChange={(o) => !o && setReplaceFor(null)}
        items={replaceItem ? wardrobe.filter((i) => i.category === replaceItem.category) : []}
        selected={replaceFor ? [replaceFor] : []}
        max={1}
        title={t("mannequin.replaceTitle")}
        description={replaceItem ? t("mannequin.replaceDesc", { name: replaceItem.name }) : undefined}
        onConfirm={(ids) => {
          if (replaceFor && ids[0]) replaceLayer(replaceFor, ids[0])
          setReplaceFor(null)
        }}
      />

      {/* Save */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-normal">{editingId ? t("mannequin.saveChanges") : t("mannequin.saveTitle")}</DialogTitle>
            <DialogDescription>{t("mannequin.saveDesc", { n: layers.length })}</DialogDescription>
          </DialogHeader>
          <div>
            <FieldLabel htmlFor="mq-title">{t("outfitDetail.title")}</FieldLabel>
            <Input
              id="mq-title"
              autoFocus
              maxLength={120}
              placeholder={t("mannequin.defaultTitle")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !saving && save(false)}
            />
          </div>
          <DialogFooter>
            {editingId && (
              <Button variant="outline" onClick={() => save(true)} disabled={saving}>
                {t("mannequin.saveAsNew")}
              </Button>
            )}
            <Button onClick={() => save(false)} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {editingId ? t("mannequin.update") : t("outfit.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open a saved outfit */}
      <Sheet open={openSaved} onOpenChange={setOpenSaved}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-display text-3xl font-normal">{t("mannequin.openSaved")}</SheetTitle>
            <SheetDescription>{t("mannequin.openSavedDesc")}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 pb-6">
            {outfits.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">{t("mannequin.noSaved")}</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3">
                {outfits.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/virtual/mannequin?outfit=${o.id}`}
                      onClick={() => setOpenSaved(false)}
                      className={cn("block rounded-2xl border bg-card p-1.5 transition-colors hover:border-foreground/30", o.id === editingId ? "border-primary" : "border-border")}
                    >
                      <OutfitBoard items={o.items} compact />
                      <span className="block truncate px-1.5 pt-2 pb-1 text-xs font-medium">{o.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
