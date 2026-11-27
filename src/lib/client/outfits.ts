"use client"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { MannequinLayer, OutfitDraft, OutfitSource, WardrobeItemView } from "@/lib/types"
import { CATEGORY_ORDER } from "@/lib/constants"
import { toISODate } from "@/lib/utils"

/** Persist an outfit draft (AI or manual) and its items. Returns the new outfit id. */
export async function saveOutfitDraft(
  supabase: SupabaseClient,
  draft: OutfitDraft,
  itemsById: Map<string, WardrobeItemView>,
  source: OutfitSource = "ai"
): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error("Not signed in")
  const { data, error } = await supabase
    .from("outfits")
    .insert({
      user_id: auth.user.id,
      title: draft.title.slice(0, 120) || "Untitled look",
      description: draft.description || null,
      occasion: draft.occasion || null,
      style: draft.style || null,
      season: draft.season || null,
      mood: draft.mood || null,
      color_palette: draft.colorPalette,
      styling_tips: draft.stylingTips,
      weather_notes: draft.weatherNotes || null,
      reasoning: draft.reasoning || null,
      source,
      layout: draft.layout?.length ? draft.layout.filter((l) => itemsById.has(l.itemId)) : null,
    })
    .select("id")
    .single()
  if (error) throw error
  const outfitId = data.id as string
  const rows = draft.itemIds
    .filter((id) => itemsById.has(id))
    .map((id) => ({ id, category: itemsById.get(id)!.category }))
    .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9))
    .map((r, position) => ({ outfit_id: outfitId, wardrobe_item_id: r.id, position, category: r.category }))
  const { error: itemsErr } = await supabase.from("outfit_items").insert(rows)
  if (itemsErr) {
    await supabase.from("outfits").delete().eq("id", outfitId)
    throw itemsErr
  }
  return outfitId
}

export async function markOutfitWorn(supabase: SupabaseClient, outfitId: string, date = toISODate()) {
  const { error } = await supabase.rpc("mark_outfit_worn", { p_outfit_id: outfitId, p_date: date })
  if (error) throw error
}

export async function scheduleOutfit(
  supabase: SupabaseClient,
  outfitId: string,
  date: string,
  occasion?: string | null,
  notes?: string | null
) {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error("Not signed in")
  const { error } = await supabase.from("outfit_calendar").insert({
    user_id: auth.user.id,
    outfit_id: outfitId,
    scheduled_date: date,
    occasion: occasion || null,
    notes: notes || null,
  })
  if (error) throw error
}

export function draftFromOutfit(o: {
  id: string
  title: string
  description: string | null
  occasion: string | null
  style: string | null
  season: string | null
  mood: string | null
  weather_notes: string | null
  color_palette: string[]
  styling_tips: string[]
  reasoning: string | null
  items: { id: string }[]
}): OutfitDraft {
  return {
    key: o.id,
    savedId: o.id,
    title: o.title,
    description: o.description ?? "",
    occasion: o.occasion ?? "",
    style: o.style ?? "",
    season: o.season ?? undefined,
    mood: o.mood ?? undefined,
    weatherNotes: o.weather_notes ?? "",
    colorPalette: o.color_palette,
    itemIds: o.items.map((i) => i.id),
    stylingTips: o.styling_tips,
    reasoning: o.reasoning ?? "",
  }
}

/** Replace an existing outfit's pieces and mannequin layout (used by the Virtual Studio editor). */
export async function updateOutfitComposition(
  supabase: SupabaseClient,
  outfitId: string,
  patch: { title: string; layout: MannequinLayer[] },
  itemsById: Map<string, WardrobeItemView>
) {
  const layout = patch.layout.filter((l) => itemsById.has(l.itemId))
  const ids = layout.map((l) => l.itemId)
  const palette = Array.from(new Set(ids.map((id) => itemsById.get(id)!.primary_color).filter((c): c is string => !!c)))
  const { error } = await supabase
    .from("outfits")
    .update({ title: patch.title.slice(0, 120) || "Untitled look", layout, color_palette: palette })
    .eq("id", outfitId)
  if (error) throw error
  const { error: delErr } = await supabase.from("outfit_items").delete().eq("outfit_id", outfitId)
  if (delErr) throw delErr
  const rows = ids
    .map((id) => ({ id, category: itemsById.get(id)!.category }))
    .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9))
    .map((r, position) => ({ outfit_id: outfitId, wardrobe_item_id: r.id, position, category: r.category }))
  const { error: insErr } = await supabase.from("outfit_items").insert(rows)
  if (insErr) throw insErr
}
