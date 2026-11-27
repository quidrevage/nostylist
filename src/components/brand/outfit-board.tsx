"use client"

import { cn } from "@/lib/utils"
import type { WardrobeItemView } from "@/lib/types"
import { ItemImage } from "./primitives"
import { CATEGORY_ORDER } from "@/lib/constants"

/**
 * Editorial flat-lay of an outfit, built from the real item photos.
 * Layout: main garments on a two-column grid, shoes anchored at the bottom,
 * accessories in a slim column on the side.
 */
export function OutfitBoard({
  items,
  className,
  compact,
  highlightId,
  onItemClick,
}: {
  items: WardrobeItemView[]
  className?: string
  compact?: boolean
  highlightId?: string | null
  onItemClick?: (item: WardrobeItemView) => void
}) {
  const sorted = [...items].sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9))
  const accessories = sorted.filter((i) => i.category === "accessories")
  const shoes = sorted.filter((i) => i.category === "shoes")
  const main = sorted.filter((i) => i.category !== "accessories" && i.category !== "shoes")

  const tile = (item: WardrobeItemView, cls: string) => {
    const content = (
      <ItemImage
        src={compact ? item.thumb_url : item.image_url ?? item.thumb_url}
        alt={item.name}
        className={cn(
          "h-full w-full rounded-xl bg-transparent transition-transform duration-300",
          onItemClick && "group-hover/tile:scale-[1.03]",
          highlightId === item.id && "ring-2 ring-primary"
        )}
      />
    )
    return onItemClick ? (
      <button
        key={item.id}
        type="button"
        onClick={() => onItemClick(item)}
        className={cn("group/tile relative min-h-0 min-w-0", cls)}
        aria-label={item.name}
      >
        {content}
      </button>
    ) : (
      <div key={item.id} className={cn("relative min-h-0 min-w-0", cls)}>
        {content}
      </div>
    )
  }

  const mainCols = main.length === 1 ? "grid-cols-1" : "grid-cols-2"

  return (
    <div
      className={cn(
        "relative flex aspect-[4/5] w-full gap-2 overflow-hidden rounded-2xl bg-canvas p-3",
        compact && "gap-1 p-2",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className={cn("grid min-h-0 flex-[3] gap-2", mainCols, main.length > 2 && "grid-rows-2")}>
          {main.map((it, i) =>
            tile(it, cn(main.length === 3 && i === 0 && "row-span-2"))
          )}
          {main.length === 0 && <div className="col-span-2" />}
        </div>
        {shoes.length > 0 && (
          <div className="flex min-h-0 flex-1 justify-center gap-2">
            {shoes.map((s) => tile(s, "h-full w-2/3"))}
          </div>
        )}
      </div>
      {accessories.length > 0 && (
        <div className={cn("flex w-[22%] flex-col justify-center gap-2", compact && "w-[24%]")}>
          {accessories.slice(0, 3).map((a) => tile(a, "aspect-square w-full"))}
        </div>
      )}
    </div>
  )
}
