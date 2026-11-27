"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Bookmark, Heart, MoreHorizontal, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { Collection, OutfitView } from "@/lib/types"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Chip, EmptyState, NativeSelect, PageHeader } from "@/components/brand/primitives"
import { OutfitCard } from "@/components/brand/outfit-card"
import { CollectionDialog } from "@/components/brand/collection-dialog"
import { ConfirmDialog } from "@/components/brand/confirm-dialog"
import { useI18n } from "@/lib/i18n/client"

type Link_ = { collection_id: string; outfit_id: string }

export function OutfitsLibrary({
  outfits: initial,
  collections: initialCollections,
  links,
  initialCollection,
}: {
  outfits: OutfitView[]
  collections: Collection[]
  links: Link_[]
  initialCollection?: string
}) {
  const router = useRouter()
  const supabase = createClient()
  const { t, label } = useI18n()
  const [outfits, setOutfits] = useState(initial)
  const [collections, setCollections] = useState(initialCollections)
  const [view, setView] = useState<string>(initialCollection ?? "all")
  const [q, setQ] = useState("")
  const [occasion, setOccasion] = useState("")
  const [style, setStyle] = useState("")
  const [season, setSeason] = useState("")
  const [sort, setSort] = useState<"recent" | "worn">("recent")
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<Collection | null>(null)
  const [deleting, setDeleting] = useState<Collection | null>(null)

  const [prev_initial, setPrev_initial] = useState(initial)
  if (prev_initial !== initial) {
    setPrev_initial(initial)
    setOutfits(initial)
  }
  const [prev_initialCollections, setPrev_initialCollections] = useState(initialCollections)
  if (prev_initialCollections !== initialCollections) {
    setPrev_initialCollections(initialCollections)
    setCollections(initialCollections)
  }

  const distinct = (key: "occasion" | "style" | "season") =>
    Array.from(new Set(outfits.map((o) => o[key]).filter(Boolean) as string[])).sort()

  const filtered = useMemo(() => {
    let list = outfits
    if (view === "favorites") list = list.filter((o) => o.is_favorite)
    else if (view !== "all") {
      const ids = new Set(links.filter((l) => l.collection_id === view).map((l) => l.outfit_id))
      list = list.filter((o) => ids.has(o.id))
    }
    if (occasion) list = list.filter((o) => o.occasion === occasion)
    if (style) list = list.filter((o) => o.style === style)
    if (season) list = list.filter((o) => o.season === season)
    const query = q.trim().toLowerCase()
    if (query)
      list = list.filter((o) =>
        [o.title, o.description, o.occasion, o.style, ...o.items.map((i) => i.name)]
          .filter(Boolean)
          .some((s) => s!.toLowerCase().includes(query))
      )
    return [...list].sort((a, b) =>
      sort === "worn" ? b.wear_count - a.wear_count : b.created_at.localeCompare(a.created_at)
    )
  }, [outfits, view, links, occasion, style, season, q, sort])

  async function toggleFavorite(o: OutfitView) {
    const next = !o.is_favorite
    setOutfits((l) => l.map((x) => (x.id === o.id ? { ...x, is_favorite: next } : x)))
    const { error } = await supabase.from("outfits").update({ is_favorite: next }).eq("id", o.id)
    if (error) {
      setOutfits((l) => l.map((x) => (x.id === o.id ? { ...x, is_favorite: !next } : x)))
      toast.error(t("wardrobe.favError"))
    } else toast.success(next ? t("wardrobe.favAdded") : t("wardrobe.favRemoved"))
  }

  async function createCollection(name: string) {
    const { data: auth } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from("outfit_collections")
      .insert({ user_id: auth.user!.id, name })
      .select("*")
      .single()
    if (error) {
      toast.error(t("outfits.createError"))
      throw error
    }
    setCollections((c) => [...c, data as Collection])
    setView(data.id)
    toast.success(t("outfits.created", { name }))
    router.refresh()
  }

  async function renameCollection(name: string) {
    if (!renaming) return
    const { error } = await supabase.from("outfit_collections").update({ name }).eq("id", renaming.id)
    if (error) {
      toast.error(t("outfits.renameError"))
      throw error
    }
    setCollections((c) => c.map((x) => (x.id === renaming.id ? { ...x, name } : x)))
    toast.success(t("outfits.renamed"))
  }

  async function deleteCollection() {
    if (!deleting) return
    const { error } = await supabase.from("outfit_collections").delete().eq("id", deleting.id)
    if (error) return void toast.error(t("outfits.deleteError"))
    setCollections((c) => c.filter((x) => x.id !== deleting.id))
    if (view === deleting.id) setView("all")
    toast.success(t("outfits.deletedToast"))
    router.refresh()
  }

  const activeCollection = collections.find((c) => c.id === view)

  if (!outfits.length) {
    return (
      <>
        <PageHeader eyebrow={t("outfits.eyebrow")} title={t("outfits.title")} />
        <EmptyState
          icon={<Bookmark className="size-10" strokeWidth={1} />}
          title={t("outfits.emptyTitle")}
          description={t("outfits.emptyBody")}
          action={
            <Link href="/studio" className={buttonVariants({ size: "lg" })}>
              <Sparkles /> {t("outfits.openStudio")}
            </Link>
          }
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={t("outfits.eyebrow")}
        title={t("outfits.title")}
        description={t("outfits.count", { n: outfits.length })}
        actions={
          <Link href="/studio" className={buttonVariants()}>
            <Sparkles /> {t("outfits.newOutfit")}
          </Link>
        }
      />

      <div className="scrollbar-none -mx-1 mb-4 flex items-center gap-2 overflow-x-auto px-1 pb-1">
        <Chip size="sm" selected={view === "all"} onClick={() => setView("all")}>
          {t("common.all")}
        </Chip>
        <Chip size="sm" selected={view === "favorites"} onClick={() => setView("favorites")}>
          <Heart className="size-3" /> {t("outfits.favourites")}
        </Chip>
        {collections.map((c) => (
          <Chip key={c.id} size="sm" selected={view === c.id} onClick={() => setView(c.id)}>
            {c.name}
            <span className="opacity-60">{links.filter((l) => l.collection_id === c.id).length}</span>
          </Chip>
        ))}
        <Chip size="sm" onClick={() => setCreating(true)}>
          <Plus className="size-3" /> {t("outfits.newCollection")}
        </Chip>
      </div>

      <div className="mb-8 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label={t("outfits.searchAria")} placeholder={t("outfits.searchPh")} className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <NativeSelect aria-label={t("outfitDetail.occasion")} value={occasion} onChange={(e) => setOccasion(e.target.value)} className="sm:w-36">
            <option value="">{t("outfits.allOccasions")}</option>
            {distinct("occasion").map((o) => (
              <option key={o} value={o}>
                {label("occasions", o)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label={t("outfitDetail.style")} value={style} onChange={(e) => setStyle(e.target.value)} className="sm:w-36">
            <option value="">{t("outfits.allStyles")}</option>
            {distinct("style").map((o) => (
              <option key={o} value={o}>
                {label("styles", o)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label={t("outfitDetail.season")} value={season} onChange={(e) => setSeason(e.target.value)} className="sm:w-36">
            <option value="">{t("outfits.allSeasons")}</option>
            {distinct("season").map((o) => (
              <option key={o} value={o}>
                {label("seasons", o)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label={t("wardrobe.sort")} value={sort} onChange={(e) => setSort(e.target.value as "recent" | "worn")} className="sm:w-40">
            <option value="recent">{t("outfits.sortRecent")}</option>
            <option value="worn">{t("outfits.sortWorn")}</option>
          </NativeSelect>
        </div>
      </div>

      {activeCollection && (
        <div className="mb-6 flex items-center justify-between rounded-xl bg-card px-4 py-3">
          <p className="font-display text-2xl">{activeCollection.name}</p>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("outfits.collectionActions")} />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setRenaming(activeCollection)}>
                <Pencil /> {t("outfits.rename")}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => setDeleting(activeCollection)}>
                <Trash2 /> {t("outfits.deleteCollection")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {filtered.length ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((o, i) => (
            <div key={o.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
              <OutfitCard outfit={o} onToggleFavorite={toggleFavorite} />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title={activeCollection ? t("outfits.emptyCollectionTitle") : t("outfits.noMatchTitle")}
          description={activeCollection ? t("outfits.emptyCollectionBody") : t("outfits.noMatchBody")}
        />
      )}

      <CollectionDialog open={creating} onOpenChange={setCreating} title={t("outfits.newCollection")} onSubmit={createCollection} />
      <CollectionDialog
        open={!!renaming}
        onOpenChange={(o) => !o && setRenaming(null)}
        title={t("outfits.renameTitle")}
        initialName={renaming?.name}
        onSubmit={renameCollection}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("outfits.deleteTitle", { name: deleting?.name ?? "" })}
        description={t("outfits.deleteBody")}
        onConfirm={deleteCollection}
      />
    </>
  )
}
