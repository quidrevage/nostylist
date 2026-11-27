"use client"

import { useEffect } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2 } from "lucide-react"
import {
  CATEGORIES,
  CATEGORY_IDS,
  COLORS,
  FORMALITY_LEVELS,
  ITEM_OCCASIONS,
  PATTERNS,
  SEASONS,
  STYLE_TAGS,
} from "@/lib/constants"
import { capitalize, type TKey } from "@/lib/i18n/translator"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ChipGroup, ColorDot, FieldLabel, NativeSelect } from "./primitives"
import { ColorPicker } from "./color-picker"
import { useI18n } from "@/lib/i18n/client"

export const ItemValuesSchema = z.object({
  name: z.string().trim().min(1, "itemForm.nameRequired").max(120),
  category: z.enum(CATEGORY_IDS),
  subcategory: z.string().nullable(),
  primary_color: z.string().nullable(),
  secondary_colors: z.array(z.string()),
  pattern: z.string().nullable(),
  material: z.string().trim().max(60).nullable(),
  season: z.array(z.string()),
  style_tags: z.array(z.string()),
  formality: z.number().int().min(1).max(5).nullable(),
  occasions: z.array(z.string()),
  description: z.string().trim().max(500).nullable(),
  notes: z.string().trim().max(1000).nullable(),
})
export type ItemValues = z.infer<typeof ItemValuesSchema>

export const EMPTY_ITEM: ItemValues = {
  name: "",
  category: "tops",
  subcategory: null,
  primary_color: null,
  secondary_colors: [],
  pattern: "solid",
  material: null,
  season: [],
  style_tags: [],
  formality: 2,
  occasions: [],
  description: null,
  notes: null,
}

export function ItemForm({
  defaultValues,
  onSubmit,
  onChange,
  submitLabel,
  submitting,
  secondaryAction,
}: {
  defaultValues: ItemValues
  onSubmit: (v: ItemValues) => void | Promise<void>
  onChange?: (v: ItemValues) => void
  submitLabel?: string
  submitting?: boolean
  secondaryAction?: React.ReactNode
}) {
  const { t, label } = useI18n()
  const form = useForm<ItemValues>({ resolver: zodResolver(ItemValuesSchema), defaultValues })
  const category = form.watch("category")
  const subcats = CATEGORIES.find((c) => c.id === category)?.subcategories ?? []

  useEffect(() => {
    if (!onChange) return
    const sub = form.watch((v) => onChange(v as ItemValues))
    return () => sub.unsubscribe()
  }, [form, onChange])

  const errors = form.formState.errors
  const opt = (v: string) => (v === "" ? null : v)

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <div>
        <FieldLabel htmlFor="item-name">{t("itemForm.name")}</FieldLabel>
        <Input id="item-name" aria-invalid={!!errors.name} {...form.register("name")} placeholder={t("itemForm.namePh")} />
        {errors.name && <p className="mt-1.5 text-xs text-destructive">{t(errors.name.message as TKey)}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="item-category">{t("itemForm.category")}</FieldLabel>
          <NativeSelect
            id="item-category"
            {...form.register("category", {
              onChange: () => form.setValue("subcategory", null),
            })}
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {label("categories", c.id)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <FieldLabel htmlFor="item-subcategory">{t("itemForm.type")}</FieldLabel>
          <Controller
            control={form.control}
            name="subcategory"
            render={({ field }) => (
              <NativeSelect id="item-subcategory" value={field.value ?? ""} onChange={(e) => field.onChange(opt(e.target.value))}>
                <option value="">{t("common.notSpecified")}</option>
                {subcats.map((s) => (
                  <option key={s} value={s}>
                    {label("subcategories", s)}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </div>
        <div>
          <FieldLabel htmlFor="item-color">{t("itemForm.mainColour")}</FieldLabel>
          <Controller
            control={form.control}
            name="primary_color"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <ColorDot color={field.value} size={22} />
                <NativeSelect id="item-color" value={field.value ?? ""} onChange={(e) => field.onChange(opt(e.target.value))}>
                  <option value="">{t("common.notSpecified")}</option>
                  {COLORS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {capitalize(label("colors", c.name))}
                    </option>
                  ))}
                  {field.value && !COLORS.some((c) => c.name === field.value) && <option value={field.value}>{field.value}</option>}
                </NativeSelect>
              </div>
            )}
          />
        </div>
        <div>
          <FieldLabel htmlFor="item-pattern">{t("itemForm.pattern")}</FieldLabel>
          <Controller
            control={form.control}
            name="pattern"
            render={({ field }) => (
              <NativeSelect id="item-pattern" value={field.value ?? ""} onChange={(e) => field.onChange(opt(e.target.value))}>
                <option value="">{t("common.notSpecified")}</option>
                {PATTERNS.map((p) => (
                  <option key={p} value={p}>
                    {label("patterns", p)}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </div>
        <div>
          <FieldLabel htmlFor="item-material">{t("itemForm.material")}</FieldLabel>
          <Controller
            control={form.control}
            name="material"
            render={({ field }) => (
              <Input
                id="item-material"
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.value || null)}
                placeholder={t("itemForm.unknown")}
              />
            )}
          />
        </div>
        <div>
          <FieldLabel htmlFor="item-formality">{t("itemForm.formality")}</FieldLabel>
          <Controller
            control={form.control}
            name="formality"
            render={({ field }) => (
              <NativeSelect
                id="item-formality"
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">{t("common.notSpecified")}</option>
                {FORMALITY_LEVELS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {label("formality", f.value)}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </div>
      </div>

      <div>
        <FieldLabel>{t("itemForm.accentColours")}</FieldLabel>
        <Controller
          control={form.control}
          name="secondary_colors"
          render={({ field }) => <ColorPicker size={26} value={field.value} onChange={field.onChange} />}
        />
      </div>

      <div>
        <FieldLabel>{t("itemForm.seasons")}</FieldLabel>
        <Controller
          control={form.control}
          name="season"
          render={({ field }) => (
            <ChipGroup size="sm" multiple options={SEASONS} value={field.value} onChange={field.onChange} renderLabel={(o) => label("seasons", o)} />
          )}
        />
      </div>

      <div>
        <FieldLabel>{t("itemForm.style")}</FieldLabel>
        <Controller
          control={form.control}
          name="style_tags"
          render={({ field }) => (
            <ChipGroup
              size="sm"
              multiple
              options={Array.from(new Set([...STYLE_TAGS, ...field.value]))}
              value={field.value}
              onChange={field.onChange}
              renderLabel={(o) => label("styles", o)}
            />
          )}
        />
      </div>

      <div>
        <FieldLabel>{t("itemForm.occasions")}</FieldLabel>
        <Controller
          control={form.control}
          name="occasions"
          render={({ field }) => (
            <ChipGroup
              size="sm"
              multiple
              options={Array.from(new Set([...ITEM_OCCASIONS, ...field.value]))}
              value={field.value}
              onChange={field.onChange}
              renderLabel={(o) => label("occasions", o)}
            />
          )}
        />
      </div>

      <div>
        <FieldLabel htmlFor="item-description">{t("itemForm.description")}</FieldLabel>
        <Controller
          control={form.control}
          name="description"
          render={({ field }) => (
            <Textarea id="item-description" rows={2} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value || null)} />
          )}
        />
      </div>

      <div>
        <FieldLabel htmlFor="item-notes">{t("itemForm.notes")}</FieldLabel>
        <Controller
          control={form.control}
          name="notes"
          render={({ field }) => (
            <Textarea
              id="item-notes"
              rows={2}
              placeholder={t("itemForm.notesPh")}
              value={field.value ?? ""}
              onChange={(e) => field.onChange(e.target.value || null)}
            />
          )}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting && <Loader2 className="animate-spin" />}
          {submitLabel ?? t("itemForm.savePiece")}
        </Button>
        {secondaryAction}
      </div>
    </form>
  )
}
