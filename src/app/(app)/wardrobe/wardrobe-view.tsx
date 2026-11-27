"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Heart, Plus, Search, Shirt, SlidersHorizontal, X } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { WardrobeItemView } from "@/lib/types"
import { CATEGORIES, COLORS, SEASONS } from "@/lib/constants"
import { cn } from "@/lib/utils"
import { capitalize } from "@/lib/i18n/translator"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Chip, ColorDot, EmptyState, NativeSelect, PageHeader } from "@/components/brand/primitives"
import { ItemCard } from "@/components/brand/item-card"
import { useI18n } from "@/lib/i18n/client"

type Sort = "recent" | "most-used" | "alpha" | "least-used"
const PAGE = 36

export function WardrobeView({ initialItems }: { initialItems: WardrobeItemView[] }) {
  const supabase = createClient()
  const { t, label } = useI18n()
  const [items, setItems] = useState(initialItems)
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<string>("all")
  const [subcategory, setSubcategory] = useState<string>("")
  const [color, setColor] = useState<string>("")
  const [season, setSeason] = useState<string>("")
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [sort, setSort] = useState<Sort>("recent")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [visible, setVisible] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)

  const [prev_initialItems, setPrev_initialItems] = useState(initialItems)
  if (prev_initialItems !== initialItems) {
    setPrev_initialItems(initialItems)
    setItems(initialItems)
  }

  const usedColors = useMemo(() => {
    const set = new Set(items.map((i) => i.primary_color).filter(Boolean) as string[])
    return COLORS.filter((c) => set.has(c.name))
  }, [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = items.filter((i) => (showArchived ? i.status === "archived" : i.status === "active"))
    if (category !== "all") list = list.filter((i) => i.category === category)
    if (subcategory) list = list.filter((i) => i.subcategory === subcategory)
    if (color) list = list.filter((i) => i.primary_color === color || i.secondary_colors.includes(color))
    if (season) list = list.filter((i) => i.season.includes(season))
    if (favoritesOnly) list = list.filter((i) => i.is_favorite)
    if (q)
      list = list.filter((i) =>
        [i.name, i.subcategory, i.primary_color, i.material, i.pattern, i.notes, ...i.style_tags]
          .filter(Boolean)
          .some((f) => f!.toLowerCase().includes(q))
      )
    const sorted = [...list]
    if (sort === "alpha") sorted.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === "most-used") sorted.sort((a, b) => b.wear_count - a.wear_count)
    if (sort === "least-used") sorted.sort((a, b) => a.wear_count - b.wear_count)
    if (sort === "recent") sorted.sort((a, b) => b.created_at.localeCompare(a.created_at))
    return sorted
  }, [items, query, category, subcategory, color, season, favoritesOnly, showArchived, sort])

  const filterKey = [query, category, subcategory, color, season, favoritesOnly, showArchived, sort].join("|")
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey)
    setVisible(PAGE)
  }

  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) setVisible((v) => v + PAGE)
    }, { rootMargin: "600px" })
    io.observe(el)
    return () => io.disconnect()
  }, [filtered.length])

  async function toggleFavorite(item: WardrobeItemView) {
    const next = !item.is_favorite
    setItems((list) => list.map((i) => (i.id === item.id ? { ...i, is_favorite: next } : i)))
    const { error } = await supabase.from("wardrobe_items").update({ is_favorite: next }).eq("id", item.id)
    if (error) {
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, is_favorite: !next } : i)))
      toast.error(t("wardrobe.favError"))
    } else {
      toast.success(next ? t("wardrobe.favAdded") : t("wardrobe.favRemoved"))
    }
  }

  const activeCount = items.filter((i) => i.status === "active").length
  const subcats = CATEGORIES.find((c) => c.id === category)?.subcategories ?? []
  const activeFilters = [color, season, subcategory].filter(Boolean).length + (favoritesOnly ? 1 : 0)

  function clearFilters() {
    setColor("")
    setSeason("")
    setSubcategory("")
    setFavoritesOnly(false)
    setQuery("")
  }

  if (activeCount === 0 && !items.length) {
    return (
      <>
        <PageHeader eyebrow={t("wardrobe.eyebrow")} title={t("wardrobe.title")} />
        <EmptyState
          icon={<Shirt className="size-10" strokeWidth={1} />}
          title={t("wardrobe.emptyTitle")}
          description={t("wardrobe.emptyBody")}
          action={
            <Link href="/wardrobe/new" className={buttonVariants({ size: "lg" })}>
              <Plus /> {t("wardrobe.addFirst")}
            </Link>
          }
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={t("wardrobe.eyebrow")}
        title={t("wardrobe.title")}
        description={t("wardrobe.count", { n: activeCount })}
        actions={
          <Link href="/wardrobe/new" className={buttonVariants()}>
            <Plus /> {t("wardrobe.add")}
          </Link>
        }
      />

      <div className="sticky top-14 z-20 -mx-4 mb-6 space-y-3 bg-background/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label={t("wardrobe.searchAria")}
              placeholder={t("wardrobe.searchPh")}
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-controls="wardrobe-filters"
          >
            <SlidersHorizontal /> <span className="hidden sm:inline">{t("wardrobe.filters")}</span>
            {activeFilters > 0 && (
              <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
                {activeFilters}
              </span>
            )}
          </Button>
        </div>
        <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
          <Chip size="sm" selected={category === "all"} onClick={() => { setCategory("all"); setSubcategory("") }}>
            {t("common.all")}
          </Chip>
          {CATEGORIES.map((c) => {
            const n = items.filter((i) => i.category === c.id && i.status === "active").length
            return (
              <Chip key={c.id} size="sm" selected={category === c.id} onClick={() => { setCategory(c.id); setSubcategory("") }}>
                {label("categories", c.id)} <span className="opacity-60">{n}</span>
              </Chip>
            )
          })}
        </div>
      </div>

      {filtersOpen && (
        <div id="wardrobe-filters" className="mb-8 grid animate-rise gap-5 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="eyebrow mb-2">{t("wardrobe.sort")}</p>
            <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t("wardrobe.sort")}>
              <option value="recent">{t("wardrobe.sortRecent")}</option>
              <option value="most-used">{t("wardrobe.sortMost")}</option>
              <option value="least-used">{t("wardrobe.sortLeast")}</option>
              <option value="alpha">{t("wardrobe.sortAlpha")}</option>
            </NativeSelect>
          </div>
          <div>
            <p className="eyebrow mb-2">{t("wardrobe.type")}</p>
            <NativeSelect
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              disabled={category === "all"}
              aria-label={t("wardrobe.type")}
            >
              <option value="">{category === "all" ? t("wardrobe.chooseCatFirst") : t("wardrobe.allTypes")}</option>
              {subcats.map((s) => (
                <option key={s} value={s}>
                  {label("subcategories", s)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <p className="eyebrow mb-2">{t("wardrobe.season")}</p>
            <NativeSelect value={season} onChange={(e) => setSeason(e.target.value)} aria-label={t("wardrobe.season")}>
              <option value="">{t("wardrobe.allSeasons")}</option>
              {SEASONS.map((s) => (
                <option key={s} value={s}>
                  {label("seasons", s)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col justify-end gap-2">
            <Chip selected={favoritesOnly} onClick={() => setFavoritesOnly((f) => !f)}>
              <Heart className={cn("size-3.5", favoritesOnly && "fill-current")} /> {t("wardrobe.favourites")}
            </Chip>
            <Chip selected={showArchived} onClick={() => setShowArchived((f) => !f)}>
              {t("wardrobe.showArchived")}
            </Chip>
          </div>
          {usedColors.length > 0 && (
            <div className="sm:col-span-2 lg:col-span-4">
              <p className="eyebrow mb-2">{t("wardrobe.colour")}</p>
              <div className="flex flex-wrap gap-2">
                {usedColors.map((c) => (
                  <Chip key={c.name} size="sm" selected={color === c.name} onClick={() => setColor(color === c.name ? "" : c.name)}>
                    <ColorDot color={c.name} size={10} /> {capitalize(label("colors", c.name))}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          {activeFilters > 0 && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X /> {t("wardrobe.clearFilters")}
              </Button>
            </div>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title={showArchived ? t("wardrobe.noArchivedTitle") : t("wardrobe.noMatchTitle")}
          description={showArchived ? t("wardrobe.noArchivedBody") : t("wardrobe.noMatchBody")}
          action={
            !showArchived && (
              <Button variant="outline" onClick={clearFilters}>
                {t("wardrobe.clearFilters")}
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.slice(0, visible).map((item, i) => (
              <div key={item.id} className="animate-rise" style={{ animationDelay: `${Math.min(i % PAGE, 12) * 30}ms` }}>
                <ItemCard item={item} onToggleFavorite={toggleFavorite} />
              </div>
            ))}
          </div>
          {visible < filtered.length && <div ref={sentinel} className="h-10" aria-hidden />}
        </>
      )}
    </>
  )
}
