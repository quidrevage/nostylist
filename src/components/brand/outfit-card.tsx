"use client"

import Link from "next/link"
import { Heart } from "lucide-react"
import type { OutfitView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { OutfitBoard } from "./outfit-board"
import { Palette } from "./primitives"
import { useI18n } from "@/lib/i18n/client"

export function OutfitCard({
  outfit,
  onToggleFavorite,
  className,
  href,
}: {
  outfit: OutfitView
  onToggleFavorite?: (o: OutfitView) => void
  className?: string
  href?: string
}) {
  const { t, label } = useI18n()
  return (
    <div className={cn("group relative", className)}>
      <Link href={href ?? `/outfits/${outfit.id}`} className="block transition-transform duration-300 hover:-translate-y-0.5">
        <OutfitBoard items={outfit.items} compact />
        <div className="mt-3 flex items-start justify-between gap-3 px-0.5">
          <div className="min-w-0">
            <p className="truncate font-display text-xl leading-tight">{outfit.title}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {[label("occasions", outfit.occasion), label("styles", outfit.style)].filter(Boolean).join(" · ") ||
                t("outfit.pieces", { n: outfit.items.length })}
              {outfit.wear_count > 0 && ` · ${t("outfit.wornTimes", { n: outfit.wear_count })}`}
            </p>
          </div>
          <Palette colors={outfit.color_palette} size={12} />
        </div>
      </Link>
      {onToggleFavorite && (
        <button
          type="button"
          onClick={() => onToggleFavorite(outfit)}
          aria-label={outfit.is_favorite ? t("wardrobe.favRemove") : t("wardrobe.favAdd")}
          aria-pressed={outfit.is_favorite}
          className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-card/85 backdrop-blur hover:bg-card"
        >
          <Heart className={cn("size-4", outfit.is_favorite && "fill-primary text-primary")} strokeWidth={1.6} />
        </button>
      )}
    </div>
  )
}

export function OutfitCardSkeleton() {
  return (
    <div>
      <div className="shimmer aspect-[4/5] w-full rounded-2xl" />
      <div className="shimmer mt-3 h-5 w-2/3 rounded" />
      <div className="shimmer mt-2 h-3 w-1/3 rounded" />
    </div>
  )
}
