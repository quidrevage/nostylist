"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { format, parseISO } from "date-fns"
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  Heart,
  ImageUp,
  Loader2,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { OutfitDraft, OutfitView, WardrobeItemView } from "@/lib/types"
import { cn, toISODate } from "@/lib/utils"
import { api, errorMessage } from "@/lib/client/api"
import { deleteWardrobeItem, replaceItemImage } from "@/lib/client/wardrobe"
import { processImage } from "@/lib/image-processing"
import { useSaveDraft } from "@/lib/client/use-save-draft"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ColorDot, ItemImage, Weaving } from "@/components/brand/primitives"
import { ItemForm, type ItemValues } from "@/components/brand/item-form"
import { ConfirmDialog } from "@/components/brand/confirm-dialog"
import { OutfitCard } from "@/components/brand/outfit-card"
import { DraftOutfitCard } from "@/components/brand/draft-outfit"
import { useI18n } from "@/lib/i18n/client"

type Advice = { summary: string; tips: string[]; pairsWellWith: string[]; outfits: OutfitDraft[] }

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

export function ItemDetail({
  item: initial,
  wardrobe,
  outfits,
  itemWearDates,
  autoAdvice,
}: {
  autoAdvice?: boolean
  item: WardrobeItemView
  wardrobe: WardrobeItemView[]
  outfits: OutfitView[]
  itemWearDates: string[]
}) {
  const router = useRouter()
  const supabase = createClient()
  const { t, label, dateLocale } = useI18n()
  const fmt = (d: string, f = "d MMM yyyy") => format(parseISO(d), f, { locale: dateLocale })
  const [item, setItem] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [wearing, setWearing] = useState(false)
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [adviceLoading, setAdviceLoading] = useState(false)
  const [adviceError, setAdviceError] = useState<string | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const [photoUploading, setPhotoUploading] = useState(false)

  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const { save, savingKey, savedIds } = useSaveDraft(itemsById)

  async function patch(values: Partial<WardrobeItemView>, success?: string) {
    const prev = item
    setItem({ ...item, ...values })
    const { error } = await supabase.from("wardrobe_items").update(values).eq("id", item.id)
    if (error) {
      setItem(prev)
      toast.error(t("item.updateError"))
      return false
    }
    if (success) toast.success(success)
    router.refresh()
    return true
  }

  async function onEdit(values: ItemValues) {
    setSaving(true)
    const ok = await patch(values, t("item.updated"))
    setSaving(false)
    if (ok) setEditing(false)
  }

  async function markWorn() {
    setWearing(true)
    const { error } = await supabase.rpc("mark_item_worn", { p_item_id: item.id, p_date: toISODate() })
    setWearing(false)
    if (error) return toast.error(t("item.wornError"))
    setItem({ ...item, wear_count: item.wear_count + 1, last_worn_at: toISODate() })
    toast.success(t("item.wornToday"))
    router.refresh()
  }

  async function onDelete() {
    try {
      await deleteWardrobeItem(supabase, item.id, item.image_path)
      toast.success(t("item.deleted"))
      router.replace("/wardrobe")
      router.refresh()
    } catch {
      toast.error(t("item.deleteError"))
    }
  }

  async function getAdvice() {
    setAdviceLoading(true)
    setAdviceError(null)
    try {
      setAdvice(await api<Advice>("/api/ai/style-item", { itemId: item.id }))
    } catch (err) {
      setAdviceError(errorMessage(err))
    } finally {
      setAdviceLoading(false)
    }
  }

  async function onNewPhoto(file: File) {
    setPhotoUploading(true)
    try {
      const img = await processImage(file)
      await replaceItemImage(supabase, item.id, item.image_path, img)
      toast.success(t("item.photoUpdated"))
      router.refresh()
    } catch {
      toast.error(t("item.photoError"))
    } finally {
      setPhotoUploading(false)
    }
  }

  const adviceRan = useRef(false)
  useEffect(() => {
    if (autoAdvice && !adviceRan.current && item.status === "active") {
      adviceRan.current = true
      window.history.replaceState(null, "", `/wardrobe/${item.id}`)
      getAdvice()
      document.getElementById("style-advice")?.scrollIntoView({ behavior: "smooth" })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAdvice])

  const formality = item.formality ? label("formality", item.formality) : null
  const archived = item.status === "archived"

  return (
    <div>
      <Link href="/wardrobe" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("item.back")}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="relative">
          <ItemImage src={item.image_url} alt={item.name} eager className="aspect-[4/5] w-full rounded-2xl" />
          {photoUploading && (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-card/60">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
        </div>

        <div>
          <p className="eyebrow">
            {label("categories", item.category)}
            {item.subcategory && ` · ${label("subcategories", item.subcategory)}`}
            {archived && ` · ${t("wardrobe.archived")}`}
          </p>
          <h1 className="mt-3 font-display text-5xl leading-[1.05]">{item.name}</h1>
          {item.description && <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{item.description}</p>}

          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={markWorn} disabled={wearing || archived}>
              {wearing ? <Loader2 className="animate-spin" /> : <Check />} {t("item.wore")}
            </Button>
            <Link href={`/studio?anchor=${item.id}`} className={buttonVariants({ variant: "outline" })}>
              <Sparkles /> {t("item.buildOutfits")}
            </Link>
            <Button
              variant="outline"
              size="icon"
              aria-label={item.is_favorite ? t("wardrobe.favRemove") : t("wardrobe.favAdd")}
              aria-pressed={item.is_favorite}
              onClick={() => patch({ is_favorite: !item.is_favorite }, item.is_favorite ? t("wardrobe.favRemoved") : t("wardrobe.favAdded"))}
            >
              <Heart className={cn(item.is_favorite && "fill-primary")} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={t("item.more")} />}>
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => setEditing(true)}>
                  <Pencil /> {t("item.editDetails")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => photoInput.current?.click()}>
                  <ImageUp /> {t("item.replacePhoto")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    patch({ status: archived ? "active" : "archived" }, archived ? t("item.restored") : t("item.archivedToast"))
                  }
                >
                  {archived ? <ArchiveRestore /> : <Archive />} {archived ? t("item.restore") : t("item.archive")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> {t("common.delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label={t("item.replacePhoto")}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onNewPhoto(f)
                e.target.value = ""
              }}
            />
          </div>

          <dl className="mt-8">
            <Detail label={t("item.colours")}>
              <span className="inline-flex items-center gap-2">
                {[item.primary_color, ...item.secondary_colors].filter(Boolean).map((c) => (
                  <span key={c} className="inline-flex items-center gap-1">
                    <ColorDot color={c} size={12} /> {label("colors", c)}
                  </span>
                ))}
                {!item.primary_color && "—"}
              </span>
            </Detail>
            {item.pattern && <Detail label={t("item.pattern")}>{label("patterns", item.pattern)}</Detail>}
            {item.material && <Detail label={t("item.material")}>{item.material}</Detail>}
            <Detail label={t("item.season")}>{item.season.length ? item.season.map((s) => label("seasons", s)).join(", ") : "—"}</Detail>
            {formality && <Detail label={t("item.formality")}>{formality}</Detail>}
            <Detail label={t("item.style")}>{item.style_tags.length ? item.style_tags.map((s) => label("styles", s)).join(", ") : "—"}</Detail>
            <Detail label={t("item.occasions")}>{item.occasions.length ? item.occasions.map((s) => label("occasions", s)).join(", ") : "—"}</Detail>
            <Detail label={t("item.worn")}>
              {t("item.times", { n: item.wear_count })}
              {item.last_worn_at && ` · ${t("item.lastWorn", { date: fmt(item.last_worn_at) })}`}
            </Detail>
            <Detail label={t("item.added")}>{fmt(item.created_at)}</Detail>
          </dl>
          {item.notes && (
            <div className="mt-6 rounded-xl bg-card p-4 text-sm">
              <p className="eyebrow mb-1.5">{t("item.notes")}</p>
              <p className="whitespace-pre-line">{item.notes}</p>
            </div>
          )}
          {itemWearDates.length > 0 && (
            <p className="mt-4 text-xs text-muted-foreground">
              {t("item.loggedWears")}: {itemWearDates.slice(0, 6).map((d) => fmt(d, "d MMM")).join(", ")}
            </p>
          )}
        </div>
      </div>

      {/* Style advice */}
      <section id="style-advice" className="mt-16 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{t("item.stylist")}</p>
            <h2 className="mt-2 font-display text-4xl">{t("item.howToStyle")}</h2>
          </div>
          {!archived && (
            <Button variant={advice ? "outline" : "default"} onClick={getAdvice} disabled={adviceLoading}>
              <Wand2 /> {advice ? t("item.askAgain") : t("item.getIdeas")}
            </Button>
          )}
        </div>
        {adviceLoading && <Weaving className="py-16" label={t("item.studying")} />}
        {adviceError && !adviceLoading && (
          <p className="mt-6 rounded-xl bg-muted p-4 text-sm text-muted-foreground">{adviceError}</p>
        )}
        {advice && !adviceLoading && (
          <div className="mt-6 animate-rise space-y-8">
            <div className="grid gap-6 rounded-2xl border border-border bg-card p-6 md:grid-cols-2">
              <div>
                <p className="text-sm leading-relaxed">{advice.summary}</p>
                <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                  {advice.tips.map((t, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-taupe" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
              {advice.pairsWellWith.length > 0 && (
                <div>
                  <p className="eyebrow mb-3">{t("item.pairsWith")}</p>
                  <div className="grid grid-cols-3 gap-3">
                    {advice.pairsWellWith
                      .map((id) => itemsById.get(id))
                      .filter(Boolean)
                      .slice(0, 6)
                      .map((p) => (
                        <Link key={p!.id} href={`/wardrobe/${p!.id}`} className="group">
                          <ItemImage src={p!.thumb_url} alt={p!.name} className="aspect-square rounded-xl" />
                          <p className="mt-1.5 truncate text-xs text-muted-foreground group-hover:text-foreground">{p!.name}</p>
                        </Link>
                      ))}
                  </div>
                </div>
              )}
            </div>
            {advice.outfits.map((o) => (
              <DraftOutfitCard
                key={o.key}
                draft={{ ...o, savedId: savedIds[o.key] }}
                itemsById={itemsById}
                saving={savingKey === o.key}
                onSave={() => save(o)}
              />
            ))}
          </div>
        )}
        {!advice && !adviceLoading && !adviceError && (
          <p className="mt-4 max-w-lg text-sm text-muted-foreground">
            {t("item.ideasHint")}
          </p>
        )}
      </section>

      <section className="mt-16">
        <p className="eyebrow">{t("item.appearsIn")}</p>
        <h2 className="mt-2 font-display text-4xl">{t("item.savedOutfits")}</h2>
        {outfits.length ? (
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {outfits.map((o) => (
              <OutfitCard key={o.id} outfit={o} />
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">{t("item.notInOutfit")}</p>
        )}
      </section>

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="font-display text-3xl font-normal">{t("item.editPiece")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-8">
            <ItemForm
              defaultValues={{
                name: item.name,
                category: item.category as ItemValues["category"],
                subcategory: item.subcategory,
                primary_color: item.primary_color,
                secondary_colors: item.secondary_colors,
                pattern: item.pattern,
                material: item.material,
                season: item.season,
                style_tags: item.style_tags,
                formality: item.formality,
                occasions: item.occasions,
                description: item.description,
                notes: item.notes,
              }}
              onSubmit={onEdit}
              submitting={saving}
              submitLabel={t("item.saveChanges")}
            />
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("item.deleteTitle")}
        description={t("item.deleteBody", { name: item.name, n: outfits.length })}
        onConfirm={onDelete}
      />
    </div>
  )
}
