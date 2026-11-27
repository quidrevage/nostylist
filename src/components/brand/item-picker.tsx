"use client"

import { useMemo, useState } from "react"
import { Search } from "lucide-react"
import type { WardrobeItemView } from "@/lib/types"
import { CATEGORIES } from "@/lib/constants"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Chip } from "./primitives"
import { ItemCard } from "./item-card"
import { useI18n } from "@/lib/i18n/client"

export function ItemPicker({
  open,
  onOpenChange,
  items,
  selected,
  onConfirm,
  title,
  description,
  max,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  items: WardrobeItemView[]
  selected: string[]
  onConfirm: (ids: string[]) => void
  title: string
  description?: string
  max?: number
}) {
  const { t, label } = useI18n()
  const [draft, setDraft] = useState<string[]>(selected)
  const [cat, setCat] = useState("all")
  const [q, setQ] = useState("")
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setDraft(selected)
  }

  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    return items.filter(
      (i) =>
        (cat === "all" || i.category === cat) &&
        (!query || i.name.toLowerCase().includes(query) || i.primary_color?.includes(query))
    )
  }, [items, cat, q])

  function toggle(item: WardrobeItemView) {
    setDraft((d) => {
      if (d.includes(item.id)) return d.filter((x) => x !== item.id)
      if (max === 1) return [item.id]
      if (max && d.length >= max) return d
      return [...d, item.id]
    })
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl font-normal">{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-3 px-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={t("picker.search")} placeholder={t("picker.search")} className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="scrollbar-none flex gap-2 overflow-x-auto">
            <Chip size="sm" selected={cat === "all"} onClick={() => setCat("all")}>
              {t("common.all")}
            </Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c.id} size="sm" selected={cat === c.id} onClick={() => setCat(c.id)}>
                {label("categories", c.id)}
              </Chip>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-2">
          {list.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {list.map((i) => (
                <ItemCard key={i.id} item={i} selected={draft.includes(i.id)} onSelect={toggle} />
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("picker.empty")}</p>
          )}
        </div>
        <SheetFooter className="flex-row items-center justify-between border-t border-border">
          <span className="text-sm text-muted-foreground">{t("picker.selected", { n: draft.length })}</span>
          <div className="flex gap-2">
            {draft.length > 0 && (
              <Button variant="ghost" onClick={() => setDraft([])}>
                {t("common.clear")}
              </Button>
            )}
            <Button
              onClick={() => {
                onConfirm(draft)
                onOpenChange(false)
              }}
            >
              {t("common.done")}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
