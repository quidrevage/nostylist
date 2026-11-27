"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  ImagePlus,
  Loader2,
  PlugZap,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  X,
} from "lucide-react"
import type { DiscoverProduct, DiscoverResponse, ShoppingIntent, WardrobeItemView } from "@/lib/types"
import { CATEGORIES, COLORS, STUDIO_STYLES } from "@/lib/constants"
import { cn } from "@/lib/utils"
import { toAnalysisDataUrl } from "@/lib/image-processing"
import { api, errorMessage } from "@/lib/client/api"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Chip, ColorDot, EmptyState, FieldLabel, ItemImage, NativeSelect, Weaving } from "@/components/brand/primitives"
import { ImageDrop } from "@/components/virtual/image-drop"
import { useI18n } from "@/lib/i18n/client"

const EXAMPLES = ["discover.ex1", "discover.ex2", "discover.ex3", "discover.ex4"] as const

type Filters = { category: string; color: string; style: string; brand: string; minPrice: string; maxPrice: string }
const EMPTY: Filters = { category: "", color: "", style: "", brand: "", minPrice: "", maxPrice: "" }

export function Discover({
  wardrobe,
  configured,
  currency,
  initialQuery,
}: {
  wardrobe: WardrobeItemView[]
  configured: boolean
  currency: string
  initialQuery: string
}) {
  const { t, label } = useI18n()
  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const [query, setQuery] = useState(initialQuery)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [image, setImage] = useState<string | null>(null)
  const [showImage, setShowImage] = useState(false)
  const [filters, setFilters] = useState<Filters>(EMPTY)
  const [sort, setSort] = useState<"fit" | "priceAsc" | "priceDesc">("fit")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [res, setRes] = useState<DiscoverResponse | null>(null)

  const setF = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }))

  async function chooseImage(file: File) {
    if (imagePreview) URL.revokeObjectURL(imagePreview)
    setImagePreview(URL.createObjectURL(file))
    try {
      setImage(await toAnalysisDataUrl(file))
    } catch {
      setImage(null)
      setError(t("recreate.badImage"))
    }
  }

  function clearImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview)
    setImagePreview(null)
    setImage(null)
  }

  async function search(q = query) {
    if (!q.trim() && !image) return
    setLoading(true)
    setError(null)
    try {
      const num = (v: string) => (v && Number(v) > 0 ? Number(v) : undefined)
      const r = await api<DiscoverResponse>("/api/discover", {
        query: q.trim() || undefined,
        image: image ?? undefined,
        filters: {
          category: filters.category || undefined,
          color: filters.color || undefined,
          style: filters.style || undefined,
          brand: filters.brand.trim() || undefined,
          minPrice: num(filters.minPrice),
          maxPrice: num(filters.maxPrice),
        },
      })
      setRes(r)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  // Client-side refinement of real results (no new data is created).
  const products = useMemo(() => {
    if (!res?.configured) return []
    const min = Number(filters.minPrice) || 0
    const max = Number(filters.maxPrice) || Infinity
    const brand = filters.brand.trim().toLowerCase()
    const list = res.products.filter((p) => {
      if (filters.category && p.fit?.category && p.fit.category !== filters.category) return false
      if (filters.color && p.fit?.color && p.fit.color !== filters.color) return false
      if (filters.style && p.fit?.style && !p.fit.style.includes(filters.style)) return false
      if (brand && !(p.brand ?? p.title).toLowerCase().includes(brand)) return false
      if (p.price != null && (p.price < min || p.price > max)) return false
      return true
    })
    return [...list].sort((a, b) =>
      sort === "fit"
        ? (b.fit?.fitScore ?? -1) - (a.fit?.fitScore ?? -1)
        : sort === "priceAsc"
          ? (a.price ?? Infinity) - (b.price ?? Infinity)
          : (b.price ?? -Infinity) - (a.price ?? -Infinity)
    )
  }, [res, filters, sort])

  const brands = useMemo(
    () => (res?.configured ? Array.from(new Set(res.products.map((p) => p.brand).filter((b): b is string => !!b))).sort() : []),
    [res]
  )

  return (
    <div className="space-y-8">
      {!configured && <SetupNotice />}

      {/* Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          search()
        }}
        className="rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
            <Textarea
              rows={2}
              maxLength={300}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  search()
                }
              }}
              placeholder={t("discover.placeholder")}
              aria-label={t("discover.placeholder")}
              className="min-h-[3.25rem] resize-none pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setShowImage((s) => !s)} aria-pressed={showImage || !!imagePreview} className="flex-1 sm:flex-none">
              <ImagePlus /> {t("discover.photo")}
            </Button>
            <Button type="submit" disabled={loading || (!query.trim() && !image)} className="flex-1 sm:flex-none">
              {loading ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("discover.search")}
            </Button>
          </div>
        </div>

        {(showImage || imagePreview) && (
          <div className="mt-3 flex items-center gap-3">
            <ImageDrop
              compact
              preview={imagePreview}
              onFile={chooseImage}
              onClear={clearImage}
              title={t("discover.addPhoto")}
              className={imagePreview ? "size-24 shrink-0" : "w-full sm:w-64"}
            />
            <p className="text-xs text-muted-foreground">{t("discover.photoHint")}</p>
          </div>
        )}

        <div className="scrollbar-none -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
          {EXAMPLES.map((k) => (
            <Chip
              key={k}
              size="sm"
              onClick={() => {
                setQuery(t(k))
                search(t(k))
              }}
            >
              {t(k)}
            </Chip>
          ))}
        </div>

        {/* Filters */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <FieldLabel htmlFor="f-cat">{t("discover.category")}</FieldLabel>
            <NativeSelect id="f-cat" value={filters.category} onChange={(e) => setF("category", e.target.value)}>
              <option value="">{t("common.all")}</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {label("categories", c.id)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <FieldLabel htmlFor="f-color">{t("discover.color")}</FieldLabel>
            <NativeSelect id="f-color" value={filters.color} onChange={(e) => setF("color", e.target.value)}>
              <option value="">{t("common.all")}</option>
              {COLORS.map((c) => (
                <option key={c.name} value={c.name}>
                  {label("colors", c.name)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <FieldLabel htmlFor="f-style">{t("discover.style")}</FieldLabel>
            <NativeSelect id="f-style" value={filters.style} onChange={(e) => setF("style", e.target.value)}>
              <option value="">{t("common.all")}</option>
              {STUDIO_STYLES.map((s) => (
                <option key={s} value={s}>
                  {label("styles", s)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <FieldLabel htmlFor="f-brand">{t("discover.brand")}</FieldLabel>
            <Input id="f-brand" list="f-brands" maxLength={60} value={filters.brand} onChange={(e) => setF("brand", e.target.value)} placeholder={t("discover.anyBrand")} />
            <datalist id="f-brands">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>
          <div className="col-span-2 sm:col-span-2 lg:col-span-2">
            <FieldLabel>{`${t("discover.price")}, ${currencySymbol(currency)}`}</FieldLabel>
            <div className="flex items-center gap-2">
              <Input type="number" inputMode="decimal" min={0} value={filters.minPrice} onChange={(e) => setF("minPrice", e.target.value)} placeholder={t("discover.min")} aria-label={t("discover.min")} />
              <span className="text-muted-foreground">–</span>
              <Input type="number" inputMode="decimal" min={0} value={filters.maxPrice} onChange={(e) => setF("maxPrice", e.target.value)} placeholder={t("discover.max")} aria-label={t("discover.max")} />
              {Object.values(filters).some(Boolean) && (
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => setFilters(EMPTY)} aria-label={t("common.clear")}>
                  <X />
                </Button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Results */}
      <section aria-live="polite">
        {loading ? (
          <div className="space-y-6">
            <Weaving label={t("discover.searching")} className="py-4" />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card">
                  <div className="shimmer aspect-square" />
                  <div className="space-y-2 p-4">
                    <div className="shimmer h-3 w-1/3 rounded" />
                    <div className="shimmer h-4 w-3/4 rounded" />
                    <div className="shimmer h-16 w-full rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : error ? (
          <EmptyState
            title={t("discover.errorTitle")}
            description={error}
            action={
              <Button variant="outline" onClick={() => search()}>
                {t("common.tryAgain")}
              </Button>
            }
          />
        ) : !res ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-12 text-center">
            <ShoppingBag className="size-9 text-muted-foreground" strokeWidth={1} />
            <p className="mt-5 font-display text-3xl">{t("discover.emptyTitle")}</p>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">{t("discover.emptyBody")}</p>
          </div>
        ) : (
          <div className="space-y-5">
            <IntentBar intent={res.intent} searchUrl={res.searchUrl} provider={res.configured ? res.provider : null} />
            {!res.configured ? (
              <div className="rounded-2xl border border-border bg-card p-6 text-sm">
                <p className="font-display text-2xl">{t("discover.noLiveTitle")}</p>
                <p className="mt-2 max-w-xl text-muted-foreground">{t("discover.noLiveBody")}</p>
                <a href={res.searchUrl} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}>
                  {t("discover.openSearch")} <ArrowUpRight />
                </a>
              </div>
            ) : res.products.length === 0 ? (
              <EmptyState title={t("discover.noResultsTitle")} description={t("discover.noResultsBody")} />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">{t("discover.count", { n: products.length, total: res.products.length })}</p>
                  <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-auto" aria-label={t("discover.sort")}>
                    <option value="fit">{t("discover.sortFit")}</option>
                    <option value="priceAsc">{t("discover.sortPriceAsc")}</option>
                    <option value="priceDesc">{t("discover.sortPriceDesc")}</option>
                  </NativeSelect>
                </div>
                {products.length === 0 ? (
                  <EmptyState title={t("discover.filteredOutTitle")} description={t("discover.filteredOutBody")} />
                ) : (
                  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {products.map((p, i) => (
                      <li key={p.id + i} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                        <ProductCard product={p} itemsById={itemsById} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

const SYMBOLS: Record<string, string> = { UAH: "₴", USD: "$", EUR: "€", GBP: "£", PLN: "zł" }
function currencySymbol(code?: string | null) {
  return (code && SYMBOLS[code]) || code || ""
}

function SetupNotice() {
  const { t } = useI18n()
  return (
    <div className="flex gap-4 rounded-2xl border border-[#2F3A55]/20 bg-[#101522]/[0.03] p-5">
      <PlugZap className="mt-0.5 size-5 shrink-0" strokeWidth={1.6} />
      <div className="min-w-0 text-sm">
        <p className="font-medium">{t("discover.setupTitle")}</p>
        <p className="mt-1 text-muted-foreground">{t("discover.setupBody")}</p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-card p-3 text-xs leading-relaxed ring-1 ring-border">
{`SHOPPING_PROVIDER=serpapi
SHOPPING_API_KEY=your-serpapi-key
SHOPPING_COUNTRY=ua   # Ukraine
SHOPPING_LANGUAGE=uk  # result language`}
        </pre>
        <p className="mt-2 text-xs text-muted-foreground">{t("discover.setupNote")}</p>
      </div>
    </div>
  )
}

function IntentBar({ intent, searchUrl, provider }: { intent: ShoppingIntent; searchUrl: string; provider: string | null }) {
  const { t, label } = useI18n()
  const chips = [
    intent.category ? label("categories", intent.category) : null,
    intent.color ? label("colors", intent.color) : null,
    intent.style ? label("styles", intent.style) : null,
    intent.maxPrice ? t("discover.upTo", { n: `${intent.maxPrice} ${currencySymbol(intent.currency)}` }) : null,
    intent.minPrice ? t("discover.from", { n: `${intent.minPrice} ${currencySymbol(intent.currency)}` }) : null,
  ].filter(Boolean)
  return (
    <div className="rounded-2xl bg-muted/60 p-4">
      <p className="eyebrow">{t("discover.understood")}</p>
      {intent.intent && <p className="mt-1.5 text-sm leading-relaxed">{intent.intent}</p>}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded-full bg-card px-2.5 py-1 font-mono ring-1 ring-border">“{intent.searchQuery}”</span>
        {chips.map((c) => (
          <span key={c} className="rounded-full bg-card px-2.5 py-1 ring-1 ring-border">
            {c}
          </span>
        ))}
        <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
          {provider ? t("discover.via", { name: provider }) : t("discover.openSearch")} <ArrowUpRight className="size-3" />
        </a>
      </div>
    </div>
  )
}

function ProductCard({ product: p, itemsById }: { product: DiscoverProduct; itemsById: Map<string, WardrobeItemView> }) {
  const { t, label } = useI18n()
  const [imgFailed, setImgFailed] = useState(false)
  const pairs = (p.fit?.pairsWith ?? []).map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="group relative block aspect-square bg-white">
        {p.image && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.image}
            alt={p.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-6 transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground/50">
            <ShoppingBag className="size-10" strokeWidth={1} />
          </div>
        )}
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#101522] px-2.5 py-1 text-[10px] font-medium tracking-wide text-[#F7F6F3] uppercase">
          <Store className="size-3" /> {t("discover.online")}
        </span>
        {p.fit && (
          <span className="absolute top-3 right-3 rounded-full bg-card/95 px-2.5 py-1 text-xs font-medium tabular-nums shadow-sm">
            {t("discover.fit", { n: p.fit.fitScore })}
          </span>
        )}
      </a>
      <div className="flex flex-1 flex-col p-4">
        <p className="eyebrow truncate">{[p.brand, p.store].filter(Boolean).join(" · ") || t("discover.unknownStore")}</p>
        <h3 className="mt-1.5 line-clamp-2 text-sm font-medium">{p.title}</h3>
        <div className="mt-2 flex items-center gap-3 text-sm">
          <span className="font-display text-2xl leading-none">{p.priceText ?? t("discover.noPrice")}</span>
          {p.rating != null && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Star className="size-3 fill-current" /> {p.rating}
              {p.reviews != null && ` (${p.reviews})`}
            </span>
          )}
        </div>

        {p.fit ? (
          <div className="mt-4 space-y-3 rounded-xl bg-muted/60 p-3 text-xs">
            <div className="flex items-center gap-2">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                <div className="h-full rounded-full bg-primary" style={{ width: `${p.fit.fitScore}%` }} />
              </div>
              {p.fit.color && <ColorDot color={p.fit.color} size={10} />}
              {p.fit.category && <span className="text-muted-foreground">{label("categories", p.fit.category)}</span>}
            </div>
            {p.fit.why && <p className="leading-relaxed">{p.fit.why}</p>}
            {p.fit.fillsGap && (
              <p className="flex items-start gap-1.5 font-medium">
                <Sparkles className="mt-0.5 size-3 shrink-0" /> {p.fit.gapNote || t("discover.fillsGap")}
              </p>
            )}
            {pairs.length > 0 && (
              <div>
                <p className="mb-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{t("discover.pairsWith", { n: pairs.length })}</p>
                <div className="flex flex-wrap gap-1.5">
                  {pairs.map((it) => (
                    <Link key={it.id} href={`/wardrobe/${it.id}`} title={it.name} className="rounded-lg ring-1 ring-border transition hover:ring-foreground/40">
                      <ItemImage src={it.thumb_url} alt={it.name} className="size-11 rounded-lg" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {p.fit.outfits.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{t("discover.outfitIdeas")}</p>
                {p.fit.outfits.map((o, i) => {
                  const its = o.itemIds.map((id) => itemsById.get(id)).filter(Boolean) as WardrobeItemView[]
                  return (
                    <div key={i} className="flex items-center gap-2 rounded-lg bg-card p-1.5 ring-1 ring-border">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#101522] text-[#F7F6F3]" title={t("discover.thisProduct")}>
                        <ShoppingBag className="size-3.5" />
                      </span>
                      <span className="text-muted-foreground">+</span>
                      {its.map((it) => (
                        <ItemImage key={it.id} src={it.thumb_url} alt={it.name} className="size-8 shrink-0 rounded-md" />
                      ))}
                      <span className="min-w-0 truncate pl-1 text-[11px]">{o.title}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 text-xs text-muted-foreground">{t("discover.noFit")}</p>
        )}

        <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 w-full")}>
          {p.linkKind === "google" ? t("discover.viewOnGoogle") : p.store ? t("discover.viewAt", { store: p.store }) : t("discover.viewProduct")} <ArrowUpRight />
        </a>
      </div>
    </article>
  )
}
