"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { format, parseISO } from "date-fns"
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  CloudSun,
  Copy,
  FolderPlus,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  PersonStanding,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { CalendarEntry, Collection, OutfitView, WardrobeItemView } from "@/lib/types"
import { SEASONS, CATEGORY_ORDER } from "@/lib/constants"
import { cn, toISODate } from "@/lib/utils"
import { draftFromOutfit, markOutfitWorn, saveOutfitDraft } from "@/lib/client/outfits"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { FieldLabel, NativeSelect, Palette } from "@/components/brand/primitives"
import { OutfitBoard } from "@/components/brand/outfit-board"
import { OutfitItemList } from "@/components/brand/draft-outfit"
import { ScheduleDialog } from "@/components/brand/schedule-dialog"
import { ConfirmDialog } from "@/components/brand/confirm-dialog"
import { ItemPicker } from "@/components/brand/item-picker"
import { CollectionDialog } from "@/components/brand/collection-dialog"
import { useI18n } from "@/lib/i18n/client"

export function OutfitDetail({
  outfit: initial,
  wardrobe,
  wearDates,
  plans,
  collections: initialCollections,
  memberOf: initialMemberOf,
}: {
  outfit: OutfitView
  wardrobe: WardrobeItemView[]
  wearDates: string[]
  plans: CalendarEntry[]
  collections: Collection[]
  memberOf: string[]
}) {
  const router = useRouter()
  const supabase = createClient()
  const { t, label, dateLocale } = useI18n()
  const fmt = (d: string, f: string) => format(parseISO(d), f, { locale: dateLocale })
  const [outfit, setOutfit] = useState(initial)
  const [view, setView] = useState<"board" | "list">("board")
  const [wearing, setWearing] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [collections, setCollections] = useState(initialCollections)
  const [memberOf, setMemberOf] = useState(initialMemberOf)
  const [newCollection, setNewCollection] = useState(false)

  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const today = toISODate()
  const wornToday = wearDates.includes(today)

  async function wear() {
    setWearing(true)
    try {
      await markOutfitWorn(supabase, outfit.id, today)
      setOutfit({ ...outfit, wear_count: outfit.wear_count + 1, last_worn_at: today })
      toast.success(t("outfitDetail.logged"))
      router.refresh()
    } catch {
      toast.error(t("outfitDetail.logError"))
    } finally {
      setWearing(false)
    }
  }

  async function toggleFavorite() {
    const next = !outfit.is_favorite
    setOutfit({ ...outfit, is_favorite: next })
    const { error } = await supabase.from("outfits").update({ is_favorite: next }).eq("id", outfit.id)
    if (error) {
      setOutfit({ ...outfit, is_favorite: !next })
      toast.error(t("wardrobe.favError"))
    } else toast.success(next ? t("wardrobe.favAdded") : t("wardrobe.favRemoved"))
  }

  async function duplicate() {
    setDuplicating(true)
    try {
      const d = draftFromOutfit(outfit)
      const map = new Map(outfit.items.map((i) => [i.id, i]))
      const id = await saveOutfitDraft(supabase, { ...d, title: `${outfit.title} ${t("outfitDetail.copySuffix")}`.slice(0, 120) }, map, "manual")
      toast.success(t("outfitDetail.duplicated"))
      router.push(`/outfits/${id}`)
    } catch {
      toast.error(t("outfitDetail.dupError"))
    } finally {
      setDuplicating(false)
    }
  }

  async function remove() {
    const { error } = await supabase.from("outfits").delete().eq("id", outfit.id)
    if (error) return void toast.error(t("outfitDetail.deleteError"))
    toast.success(t("outfitDetail.deleted"))
    router.replace("/outfits")
    router.refresh()
  }

  async function toggleCollection(c: Collection, on: boolean) {
    setMemberOf((m) => (on ? [...m, c.id] : m.filter((x) => x !== c.id)))
    const { error } = on
      ? await supabase.from("collection_outfits").insert({ collection_id: c.id, outfit_id: outfit.id })
      : await supabase.from("collection_outfits").delete().eq("collection_id", c.id).eq("outfit_id", outfit.id)
    if (error) {
      setMemberOf((m) => (on ? m.filter((x) => x !== c.id) : [...m, c.id]))
      toast.error(t("outfitDetail.collectionError"))
    } else toast.success(on ? t("outfitDetail.addedTo", { name: c.name }) : t("outfitDetail.removedFrom", { name: c.name }))
  }

  async function createAndAdd(name: string) {
    const { data: auth } = await supabase.auth.getUser()
    const { data, error } = await supabase.from("outfit_collections").insert({ user_id: auth.user!.id, name }).select("*").single()
    if (error) {
      toast.error(t("outfits.createError"))
      throw error
    }
    setCollections((c) => [...c, data as Collection])
    await toggleCollection(data as Collection, true)
  }

  return (
    <div>
      <Link href="/outfits" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("outfitDetail.back")}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="relative">
          {view === "board" ? (
            <OutfitBoard items={outfit.items} className="lg:sticky lg:top-8" />
          ) : (
            <div className="rounded-2xl bg-card px-4 py-2">
              <OutfitItemList items={outfit.items} />
            </div>
          )}
          <div className="absolute top-3 left-3 flex rounded-full bg-card/90 p-0.5 shadow-sm backdrop-blur lg:top-11">
            <button type="button" onClick={() => setView("board")} aria-pressed={view === "board"} aria-label={t("outfit.composition")} className={cn("rounded-full p-1.5", view === "board" && "bg-primary text-primary-foreground")}>
              <LayoutGrid className="size-3.5" />
            </button>
            <button type="button" onClick={() => setView("list")} aria-pressed={view === "list"} aria-label={t("outfit.list")} className={cn("rounded-full p-1.5", view === "list" && "bg-primary text-primary-foreground")}>
              <List className="size-3.5" />
            </button>
          </div>
        </div>

        <div>
          <p className="eyebrow">{[label("occasions", outfit.occasion), label("styles", outfit.style), label("seasons", outfit.season)].filter(Boolean).join(" · ") || t("outfit.defaultEyebrow")}</p>
          <h1 className="mt-3 font-display text-5xl leading-[1.05]">{outfit.title}</h1>
          {outfit.description && <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{outfit.description}</p>}

          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={wear} disabled={wearing || wornToday}>
              {wearing ? <Loader2 className="animate-spin" /> : <Check />} {wornToday ? t("outfitDetail.wornToday") : t("outfitDetail.wearToday")}
            </Button>
            <Button variant="outline" onClick={() => setScheduling(true)}>
              <CalendarPlus /> {t("outfitDetail.addToCalendar")}
            </Button>
            <Button variant="outline" size="icon" onClick={toggleFavorite} aria-pressed={outfit.is_favorite} aria-label={outfit.is_favorite ? t("wardrobe.favRemove") : t("wardrobe.favAdd")}>
              <Heart className={cn(outfit.is_favorite && "fill-primary")} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={t("outfitDetail.collections")} />}>
                <FolderPlus />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t("outfitDetail.collections")}</DropdownMenuLabel>
                  {collections.map((c) => (
                    <DropdownMenuCheckboxItem key={c.id} checked={memberOf.includes(c.id)} onCheckedChange={(v) => toggleCollection(c, !!v)}>
                      {c.name}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
                {collections.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem onClick={() => setNewCollection(true)}>
                  <Plus /> {t("outfitDetail.newCollection")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={t("item.more")} />}>
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => setEditing(true)}>
                  <Pencil /> {t("common.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={duplicate} disabled={duplicating}>
                  <Copy /> {t("outfitDetail.duplicate")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(`/virtual/mannequin?outfit=${outfit.id}`)}>
                  <PersonStanding /> {t("outfitDetail.openMannequin")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(`/studio?similar=${outfit.id}`)}>
                  <RefreshCw /> {t("outfitDetail.regenerateSimilar")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> {t("common.delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
            {outfit.color_palette.length > 0 && (
              <span className="flex items-center gap-2">
                <Palette colors={outfit.color_palette} />
                <span className="text-muted-foreground">{outfit.color_palette.map((c) => label("colors", c)).join(", ")}</span>
              </span>
            )}
            {outfit.weather_notes && (
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <CloudSun className="size-4" /> {outfit.weather_notes}
              </span>
            )}
          </div>

          {(outfit.reasoning || outfit.styling_tips.length > 0) && (
            <div className="mt-6 space-y-3 rounded-2xl border border-border bg-card p-5 text-sm">
              <p className="eyebrow">{t("outfitDetail.stylistNotes")}</p>
              {outfit.reasoning && <p className="leading-relaxed">{outfit.reasoning}</p>}
              {outfit.styling_tips.length > 0 && (
                <ul className="space-y-1.5 text-muted-foreground">
                  {outfit.styling_tips.map((t, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-taupe" /> {t}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-8">
            <p className="eyebrow mb-2">{t("outfitDetail.pieces")}</p>
            <OutfitItemList items={outfit.items} />
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 text-sm">
            <div className="rounded-xl bg-card p-4">
              <p className="eyebrow">{t("outfitDetail.worn")}</p>
              <p className="mt-2 font-display text-3xl">{outfit.wear_count}×</p>
              {wearDates.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {wearDates.slice(0, 4).map((d) => fmt(d, "d MMM")).join(", ")}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-card p-4">
              <p className="eyebrow">{t("outfitDetail.created")}</p>
              <p className="mt-2 font-display text-3xl">{fmt(outfit.created_at, "d MMM")}</p>
              <p className="mt-1 text-xs text-muted-foreground">{fmt(outfit.created_at, "yyyy")}</p>
            </div>
          </div>

          {plans.length > 0 && (
            <div className="mt-8">
              <p className="eyebrow mb-2">{t("outfitDetail.onCalendar")}</p>
              <ul className="divide-y divide-border text-sm">
                {plans.map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2.5">
                    <Link href={`/calendar?date=${p.scheduled_date}`} className="hover:underline">
                      {fmt(p.scheduled_date, "EEEE, d MMMM yyyy")}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {p.status === "worn" ? t("calendar.stWorn") : p.status === "skipped" ? t("calendar.stSkipped") : t("calendar.stPlanned")}
                      {p.occasion ? ` · ${p.occasion}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <ScheduleDialog
        outfitId={scheduling ? outfit.id : null}
        outfitTitle={outfit.title}
        defaultOccasion={outfit.occasion}
        onOpenChange={setScheduling}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("outfitDetail.deleteTitle")}
        description={t("outfitDetail.deleteBody")}
        onConfirm={remove}
      />
      <CollectionDialog open={newCollection} onOpenChange={setNewCollection} title={t("outfitDetail.newCollection")} onSubmit={createAndAdd} />
      <EditOutfitSheet
        open={editing}
        onOpenChange={setEditing}
        outfit={outfit}
        wardrobe={wardrobe}
        itemsById={itemsById}
        onSaved={(o) => {
          setOutfit(o)
          router.refresh()
        }}
      />
    </div>
  )
}

function EditOutfitSheet({
  open,
  onOpenChange,
  outfit,
  wardrobe,
  itemsById,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  outfit: OutfitView
  wardrobe: WardrobeItemView[]
  itemsById: Map<string, WardrobeItemView>
  onSaved: (o: OutfitView) => void
}) {
  const supabase = createClient()
  const { t, label } = useI18n()
  const [title, setTitle] = useState(outfit.title)
  const [description, setDescription] = useState(outfit.description ?? "")
  const [occasion, setOccasion] = useState(outfit.occasion ?? "")
  const [style, setStyle] = useState(outfit.style ?? "")
  const [season, setSeason] = useState(outfit.season ?? "")
  const [itemIds, setItemIds] = useState(outfit.items.map((i) => i.id))
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (open) {
      setTitle(outfit.title)
      setDescription(outfit.description ?? "")
      setOccasion(outfit.occasion ?? "")
      setStyle(outfit.style ?? "")
      setSeason(outfit.season ?? "")
      setItemIds(outfit.items.map((i) => i.id))
    }
  }

  const knownItems = new Map([...outfit.items.map((i) => [i.id, i] as const), ...itemsById])
  const items = itemIds.map((id) => knownItems.get(id)).filter(Boolean) as WardrobeItemView[]

  async function save() {
    if (!title.trim()) return toast.error(t("outfitDetail.needTitle"))
    if (itemIds.length < 1) return toast.error(t("outfitDetail.needPiece"))
    setSaving(true)
    try {
      const { error } = await supabase
        .from("outfits")
        .update({ title: title.trim(), description: description.trim() || null, occasion: occasion.trim() || null, style: style.trim() || null, season: season || null })
        .eq("id", outfit.id)
      if (error) throw error
      const before = outfit.items.map((i) => i.id)
      const removed = before.filter((id) => !itemIds.includes(id))
      if (removed.length) {
        const { error: e } = await supabase.from("outfit_items").delete().eq("outfit_id", outfit.id).in("wardrobe_item_id", removed)
        if (e) throw e
      }
      const sorted = [...items].sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9))
      const { error: e2 } = await supabase.from("outfit_items").upsert(
        sorted.map((i, position) => ({ outfit_id: outfit.id, wardrobe_item_id: i.id, position, category: i.category })),
        { onConflict: "outfit_id,wardrobe_item_id" }
      )
      if (e2) throw e2
      onSaved({ ...outfit, title: title.trim(), description: description.trim() || null, occasion: occasion.trim() || null, style: style.trim() || null, season: season || null, items: sorted })
      toast.success(t("outfitDetail.updated"))
      onOpenChange(false)
    } catch {
      toast.error(t("outfitDetail.saveError"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="font-display text-3xl font-normal">{t("outfitDetail.editTitle")}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
            <div>
              <FieldLabel htmlFor="o-title">{t("outfitDetail.title")}</FieldLabel>
              <Input id="o-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="o-desc">{t("outfitDetail.description")}</FieldLabel>
              <Textarea id="o-desc" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="o-occ">{t("outfitDetail.occasion")}</FieldLabel>
                <Input id="o-occ" maxLength={80} value={occasion} onChange={(e) => setOccasion(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="o-style">{t("outfitDetail.style")}</FieldLabel>
                <Input id="o-style" maxLength={80} value={style} onChange={(e) => setStyle(e.target.value)} />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="o-season">{t("outfitDetail.season")}</FieldLabel>
              <NativeSelect id="o-season" value={season} onChange={(e) => setSeason(e.target.value)}>
                <option value="">{t("outfits.allSeasons")}</option>
                {SEASONS.map((s) => (
                  <option key={s} value={s}>
                    {label("seasons", s)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <FieldLabel>{t("outfitDetail.pieces")}</FieldLabel>
                <Button variant="ghost" size="sm" onClick={() => setPicking(true)}>
                  <Plus /> {t("outfitDetail.addOrChange")}
                </Button>
              </div>
              <OutfitItemList items={items} onRemove={(i) => setItemIds((ids) => ids.filter((x) => x !== i.id))} />
            </div>
          </div>
          <SheetFooter className="border-t border-border">
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {t("item.saveChanges")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <ItemPicker
        open={picking}
        onOpenChange={setPicking}
        items={wardrobe}
        selected={itemIds}
        onConfirm={setItemIds}
        title={t("outfitDetail.choosePieces")}
        description={t("outfitDetail.choosePiecesDesc")}
      />
    </>
  )
}
