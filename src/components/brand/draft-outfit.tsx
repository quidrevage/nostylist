"use client"

import { useState } from "react"
import Link from "next/link"
import { Bookmark, BookmarkCheck, CloudSun, LayoutGrid, List, Loader2, RefreshCw, ShoppingBag, Trash2 } from "lucide-react"
import type { OutfitDraft, WardrobeItemView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { OutfitBoard } from "./outfit-board"
import { ColorDot, ItemImage, Palette } from "./primitives"
import { useI18n } from "@/lib/i18n/client"

export function OutfitItemList({
  items,
  onReplace,
  onRemove,
  busyItemId,
}: {
  items: WardrobeItemView[]
  onReplace?: (item: WardrobeItemView) => void
  onRemove?: (item: WardrobeItemView) => void
  busyItemId?: string | null
}) {
  const { t, label } = useI18n()
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 py-2.5">
          <Link href={`/wardrobe/${item.id}`} className="shrink-0">
            <ItemImage src={item.thumb_url} alt={item.name} className="size-14 rounded-lg" />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={`/wardrobe/${item.id}`} className="block truncate text-sm hover:underline">
              {item.name}
            </Link>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <ColorDot color={item.primary_color} size={9} />
              {item.subcategory ? label("subcategories", item.subcategory) : label("categories", item.category)}
              {item.primary_color && ` · ${label("colors", item.primary_color)}`}
            </p>
          </div>
          {onReplace && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onReplace(item)}
              disabled={!!busyItemId}
              aria-label={t("outfit.replaceAria", { name: item.name })}
            >
              {busyItemId === item.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              <span className="hidden sm:inline">{t("outfit.replace")}</span>
            </Button>
          )}
          {onRemove && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onRemove(item)}
              disabled={!!busyItemId || items.length <= 2}
              aria-label={t("outfit.removeAria", { name: item.name })}
            >
              <Trash2 />
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Card for an AI-generated (unsaved or just-saved) outfit. */
export function DraftOutfitCard({
  draft,
  itemsById,
  onSave,
  saving,
  onReplace,
  onRemove,
  busyItemId,
  footer,
  compact,
  className,
}: {
  draft: OutfitDraft
  itemsById: Map<string, WardrobeItemView>
  onSave?: () => void
  saving?: boolean
  onReplace?: (item: WardrobeItemView) => void
  onRemove?: (item: WardrobeItemView) => void
  busyItemId?: string | null
  footer?: React.ReactNode
  compact?: boolean
  className?: string
}) {
  const [view, setView] = useState<"board" | "list">("board")
  const { t, label } = useI18n()
  const items = draft.itemIds.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]

  return (
    <article className={cn("@container overflow-hidden rounded-2xl border border-border bg-card", className)}>
      <div className={cn("grid gap-0", !compact && "@2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]")}>
        <div className={cn("relative p-3", !compact && "mx-auto w-full max-w-md @2xl:max-w-none")}>
          {view === "board" ? (
            <OutfitBoard items={items} highlightId={busyItemId} onItemClick={onReplace} />
          ) : (
            <div className="rounded-2xl bg-canvas px-4 py-2">
              <OutfitItemList items={items} onReplace={onReplace} onRemove={onRemove} busyItemId={busyItemId} />
            </div>
          )}
          <div className="absolute top-5 left-5 flex rounded-full bg-card/90 p-0.5 shadow-sm backdrop-blur">
            <button
              type="button"
              onClick={() => setView("board")}
              aria-pressed={view === "board"}
              aria-label={t("outfit.composition")}
              className={cn("rounded-full p-1.5", view === "board" && "bg-primary text-primary-foreground")}
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
              aria-label={t("outfit.list")}
              className={cn("rounded-full p-1.5", view === "list" && "bg-primary text-primary-foreground")}
            >
              <List className="size-3.5" />
            </button>
          </div>
          {busyItemId && (
            <div className="absolute inset-3 flex items-center justify-center rounded-2xl bg-card/50 backdrop-blur-[2px]">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
        </div>

        <div className="flex flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">{[label("occasions", draft.occasion), label("styles", draft.style)].filter(Boolean).join(" · ") || t("outfit.defaultEyebrow")}</p>
              <h3 className="mt-2 font-display text-3xl leading-tight">{draft.title}</h3>
            </div>
            {onSave && (
              <Button
                variant={draft.savedId ? "secondary" : "default"}
                size="sm"
                onClick={onSave}
                disabled={saving || !!draft.savedId}
                className="shrink-0"
              >
                {saving ? <Loader2 className="animate-spin" /> : draft.savedId ? <BookmarkCheck /> : <Bookmark />}
                {draft.savedId ? t("outfit.saved") : t("outfit.save")}
              </Button>
            )}
          </div>
          {draft.description && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{draft.description}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {draft.colorPalette.length > 0 && (
              <span className="flex items-center gap-2">
                <Palette colors={draft.colorPalette} size={14} />
                {draft.colorPalette.slice(0, 4).map((c) => label("colors", c)).join(", ")}
              </span>
            )}
            {draft.weatherNotes && (
              <span className="flex items-center gap-1.5">
                <CloudSun className="size-3.5" /> {draft.weatherNotes}
              </span>
            )}
          </div>

          {view === "board" && !compact && (
            <div className="mt-4 border-t border-border pt-2">
              <OutfitItemList items={items} onReplace={onReplace} onRemove={onRemove} busyItemId={busyItemId} />
            </div>
          )}

          {(draft.reasoning || draft.stylingTips.length > 0) && (
            <div className="mt-4 space-y-3 rounded-xl bg-muted/60 p-4 text-sm">
              {draft.reasoning && <p className="leading-relaxed">{draft.reasoning}</p>}
              {draft.stylingTips.length > 0 && (
                <ul className="space-y-1.5 text-muted-foreground">
                  {draft.stylingTips.map((t, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-taupe" /> {t}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {draft.missingPieces && draft.missingPieces.length > 0 && (
            <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
              <ShoppingBag className="mt-0.5 size-3.5 shrink-0" />
              {t("outfit.wouldComplete", { list: draft.missingPieces.join(", ") })}
            </p>
          )}

          {footer && <div className="mt-auto pt-5">{footer}</div>}
        </div>
      </div>
    </article>
  )
}

export function DraftOutfitSkeleton() {
  return (
    <div className="grid overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-2">
      <div className="p-3">
        <div className="shimmer aspect-[4/5] rounded-2xl" />
      </div>
      <div className="space-y-3 p-6">
        <div className="shimmer h-3 w-24 rounded" />
        <div className="shimmer h-8 w-2/3 rounded" />
        <div className="shimmer h-3 w-full rounded" />
        <div className="shimmer h-3 w-5/6 rounded" />
        <div className="shimmer mt-6 h-24 w-full rounded-xl" />
      </div>
    </div>
  )
}
