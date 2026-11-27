import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { withImageUrls } from "@/lib/images"
import type { Outfit, OutfitView, Profile, WardrobeItem, WardrobeItemView } from "@/lib/types"
import { CATEGORY_ORDER } from "@/lib/constants"

export async function getProfile(supabase: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle()
  return (data as Profile) ?? null
}

export async function getWardrobe(
  supabase: SupabaseClient,
  opts: { includeArchived?: boolean } = {}
): Promise<WardrobeItemView[]> {
  let q = supabase.from("wardrobe_items").select("*").order("created_at", { ascending: false }).limit(1000)
  if (!opts.includeArchived) q = q.eq("status", "active")
  const { data } = await q
  return withImageUrls(supabase, (data ?? []) as WardrobeItem[])
}

type OutfitRow = Outfit & {
  outfit_items: { position: number; wardrobe_items: WardrobeItem | null }[]
}

export function sortOutfitItems<T extends { category: string }>(items: T[]) {
  return [...items].sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9))
}

async function hydrateOutfits(supabase: SupabaseClient, rows: OutfitRow[]): Promise<OutfitView[]> {
  const allItems = rows.flatMap((r) => r.outfit_items.map((oi) => oi.wardrobe_items).filter(Boolean) as WardrobeItem[])
  const unique = Array.from(new Map(allItems.map((i) => [i.id, i])).values())
  const withUrls = await withImageUrls(supabase, unique)
  const byId = new Map(withUrls.map((i) => [i.id, i]))
  return rows.map(({ outfit_items, ...o }) => ({
    ...o,
    items: sortOutfitItems(
      outfit_items
        .sort((a, b) => a.position - b.position)
        .map((oi) => (oi.wardrobe_items ? byId.get(oi.wardrobe_items.id) : undefined))
        .filter(Boolean) as WardrobeItemView[]
    ),
  }))
}

const OUTFIT_SELECT = "*, outfit_items(position, wardrobe_items(*))"

export async function getOutfits(supabase: SupabaseClient, ids?: string[]): Promise<OutfitView[]> {
  let q = supabase.from("outfits").select(OUTFIT_SELECT).order("created_at", { ascending: false }).limit(500)
  if (ids) {
    if (!ids.length) return []
    q = q.in("id", ids)
  }
  const { data } = await q
  return hydrateOutfits(supabase, (data ?? []) as OutfitRow[])
}

export async function getOutfit(supabase: SupabaseClient, id: string): Promise<OutfitView | null> {
  const { data } = await supabase.from("outfits").select(OUTFIT_SELECT).eq("id", id).maybeSingle()
  if (!data) return null
  const [o] = await hydrateOutfits(supabase, [data as OutfitRow])
  return o
}

export async function getOutfitsContainingItem(supabase: SupabaseClient, itemId: string) {
  const { data } = await supabase.from("outfit_items").select("outfit_id").eq("wardrobe_item_id", itemId)
  const ids = Array.from(new Set((data ?? []).map((r) => r.outfit_id as string)))
  return getOutfits(supabase, ids)
}
