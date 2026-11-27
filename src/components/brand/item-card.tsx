"use client"

import Link from "next/link"
import { Heart } from "lucide-react"
import type { WardrobeItemView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { ColorDot, ItemImage } from "./primitives"
import { useI18n } from "@/lib/i18n/client"

export function ItemCard({
  item,
  onToggleFavorite,
  href,
  selected,
  onSelect,
  className,
}: {
  item: WardrobeItemView
  onToggleFavorite?: (item: WardrobeItemView) => void
  href?: string
  selected?: boolean
  onSelect?: (item: WardrobeItemView) => void
  className?: string
}) {
  const { t, label } = useI18n()
  const body = (
    <>
      <ItemImage src={item.thumb_url} alt={item.name} className="aspect-[4/5] w-full rounded-xl" />
      <div className="mt-3 flex items-start justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{item.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <ColorDot color={item.primary_color} size={10} />
            {item.subcategory ? label("subcategories", item.subcategory) : label("categories", item.category)}
            {item.primary_color ? ` · ${label("colors", item.primary_color)}` : ""}
          </p>
        </div>
      </div>
    </>
  )

  return (
    <div className={cn("group relative", item.status === "archived" && "opacity-60", className)}>
      {onSelect ? (
        <button
          type="button"
          onClick={() => onSelect(item)}
          aria-pressed={selected}
          className={cn(
            "block w-full rounded-2xl p-1.5 text-left transition-shadow",
            selected ? "ring-2 ring-primary" : "ring-1 ring-transparent hover:ring-border"
          )}
        >
          {body}
        </button>
      ) : (
        <Link href={href ?? `/wardrobe/${item.id}`} className="block rounded-2xl transition-transform duration-300 hover:-translate-y-0.5">
          {body}
        </Link>
      )}
      {onToggleFavorite && (
        <button
          type="button"
          onClick={() => onToggleFavorite(item)}
          aria-label={item.is_favorite ? t("wardrobe.favRemove") : t("wardrobe.favAdd")}
          aria-pressed={item.is_favorite}
          className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-card/85 backdrop-blur transition-opacity hover:bg-card sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 data-[fav=true]:opacity-100"
          data-fav={item.is_favorite}
        >
          <Heart className={cn("size-4", item.is_favorite && "fill-primary text-primary")} strokeWidth={1.6} />
        </button>
      )}
      {item.status === "archived" && (
        <span className="absolute top-3 left-3 rounded-full bg-card px-2 py-0.5 text-[10px] tracking-wide uppercase">{t("wardrobe.archived")}</span>
      )}
    </div>
  )
}

export function ItemCardSkeleton() {
  return (
    <div>
      <div className="shimmer aspect-[4/5] w-full rounded-xl" />
      <div className="shimmer mt-3 h-3.5 w-3/4 rounded" />
      <div className="shimmer mt-2 h-3 w-1/2 rounded" />
    </div>
  )
}
