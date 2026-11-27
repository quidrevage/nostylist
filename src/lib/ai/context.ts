import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { OutfitDraft, Profile, WardrobeItem, WeatherSnapshot } from "@/lib/types"
import { languageForPrompt } from "@/lib/constants"
import { toISODate } from "@/lib/utils"

/**
 * Compact wardrobe representation for prompts. Items get short aliases (i1, i2…) so the model
 * can't invent plausible-looking UUIDs, and we map aliases back to real IDs after validation.
 */
export type WardrobeIndex = {
  lines: string
  aliasToId: Map<string, string>
  idToAlias: Map<string, string>
  byId: Map<string, WardrobeItem>
}

export function buildWardrobeIndex(items: WardrobeItem[]): WardrobeIndex {
  const aliasToId = new Map<string, string>()
  const idToAlias = new Map<string, string>()
  const byId = new Map<string, WardrobeItem>()
  const today = new Date()
  const lines = items
    .map((it, idx) => {
      const alias = `i${idx + 1}`
      aliasToId.set(alias, it.id)
      idToAlias.set(it.id, alias)
      byId.set(it.id, it)
      const daysSinceWorn = it.last_worn_at
        ? Math.round((today.getTime() - new Date(it.last_worn_at).getTime()) / 86400000)
        : null
      const fields = [
        `${alias}`,
        it.name,
        `cat=${it.category}${it.subcategory ? "/" + it.subcategory : ""}`,
        it.primary_color ? `color=${it.primary_color}` : null,
        it.secondary_colors?.length ? `accents=${it.secondary_colors.join("+")}` : null,
        it.pattern && it.pattern !== "solid" ? `pattern=${it.pattern}` : null,
        it.material ? `material=${it.material}` : null,
        it.season?.length ? `season=${it.season.join("+")}` : null,
        it.formality ? `formality=${it.formality}/5` : null,
        it.style_tags?.length ? `style=${it.style_tags.slice(0, 4).join("+")}` : null,
        `worn=${it.wear_count}`,
        daysSinceWorn !== null ? `lastWorn=${daysSinceWorn}d` : "neverWorn",
        it.is_favorite ? "favorite" : null,
      ].filter(Boolean)
      return fields.join(" | ")
    })
    .join("\n")
  return { lines, aliasToId, idToAlias, byId }
}

export async function loadActiveWardrobe(supabase: SupabaseClient): Promise<WardrobeItem[]> {
  const { data, error } = await supabase
    .from("wardrobe_items")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(400)
  if (error) throw error
  return (data ?? []) as WardrobeItem[]
}

export function profileContext(profile: Profile | null) {
  if (!profile) return "No style profile yet."
  const parts = [
    profile.style_preferences?.length ? `Preferred styles: ${profile.style_preferences.join(", ")}` : null,
    profile.preferred_occasions?.length ? `Usually dresses for: ${profile.preferred_occasions.join(", ")}` : null,
    profile.preferred_colors?.length ? `Favourite colors: ${profile.preferred_colors.join(", ")}` : null,
    profile.avoided_colors?.length ? `Rarely wears: ${profile.avoided_colors.join(", ")}` : null,
    profile.ai_preferences?.preferRarelyWorn ? "Likes to rediscover rarely worn pieces." : null,
    profile.ai_preferences?.includeAccessories === false ? "Prefers outfits without accessories." : null,
  ].filter(Boolean)
  return parts.length ? parts.join("\n") : "No style preferences set."
}

export function languageInstruction(profile: Profile | null) {
  const lang = languageForPrompt(profile?.language)
  return `Write every human-readable text field (titles, descriptions, tips, replies) in ${lang}. Keep JSON keys and item ids exactly as specified.`
}

export function weatherContext(weather: WeatherSnapshot | null, manualTemp?: number | null, unit: "C" | "F" = "C") {
  if (manualTemp !== undefined && manualTemp !== null) {
    return `Temperature chosen by the user: ${manualTemp}°${unit}.`
  }
  if (!weather) return "Weather: not considered."
  return `Weather in ${weather.location} today: ${weather.current.condition}, ${Math.round(weather.current.temperature)}°${weather.unit} (feels like ${Math.round(weather.current.feelsLike)}°), high ${Math.round(weather.today.high)}° / low ${Math.round(weather.today.low)}°, rain probability ${weather.today.rainProbability ?? "unknown"}%, wind ${Math.round(weather.current.windSpeed)} km/h.`
}

export async function recentOutfitsContext(supabase: SupabaseClient, idx: WardrobeIndex) {
  const since = new Date()
  since.setDate(since.getDate() - 14)
  const { data } = await supabase
    .from("wear_logs")
    .select("worn_on, outfit_id, outfits(title, outfit_items(wardrobe_item_id))")
    .gte("worn_on", toISODate(since))
    .not("outfit_id", "is", null)
    .order("worn_on", { ascending: false })
    .limit(10)
  type Row = { worn_on: string; outfits: { title: string; outfit_items: { wardrobe_item_id: string }[] } | null }
  const rows = (data ?? []) as unknown as Row[]
  if (!rows.length) return "No outfits worn in the last two weeks."
  return (
    "Recently worn outfits (avoid repeating these exact combinations):\n" +
    rows
      .map((r) => {
        const aliases = (r.outfits?.outfit_items ?? [])
          .map((oi) => idx.idToAlias.get(oi.wardrobe_item_id))
          .filter(Boolean)
        return `- ${r.worn_on}: ${r.outfits?.title ?? "Outfit"} [${aliases.join(", ")}]`
      })
      .join("\n")
  )
}

type RawOutfit = {
  title: string
  description: string
  occasion: string
  style: string
  weatherNotes: string
  colorPalette: string[]
  itemIds: string[]
  stylingTips: string[]
  reasoning: string
  missingPieces?: string[]
}

/**
 * Map aliases back to real IDs, drop anything not in the user's wardrobe, de-duplicate,
 * enforce at most one shoe pair, and discard outfits that end up empty or incomplete.
 */
export function validateOutfits(
  raw: RawOutfit[],
  idx: WardrobeIndex,
  opts: { allowMissing?: boolean; extra?: Partial<OutfitDraft> } = {}
): OutfitDraft[] {
  const out: OutfitDraft[] = []
  for (const o of raw) {
    const ids: string[] = []
    const seenCats = new Map<string, number>()
    for (const ref of o.itemIds) {
      const key = String(ref).trim()
      const id = idx.aliasToId.get(key) ?? (idx.byId.has(key) ? key : undefined)
      if (!id || ids.includes(id)) continue
      const item = idx.byId.get(id)!
      const count = seenCats.get(item.category) ?? 0
      if ((item.category === "shoes" || item.category === "bottoms") && count >= 1) continue
      if (item.category === "accessories" && count >= 3) continue
      if (item.category === "tops" && count >= 2) continue
      seenCats.set(item.category, count + 1)
      ids.push(id)
    }
    if (ids.length < 2) continue
    out.push({
      key: crypto.randomUUID(),
      title: o.title,
      description: o.description,
      occasion: o.occasion,
      style: o.style,
      weatherNotes: o.weatherNotes,
      colorPalette: o.colorPalette.slice(0, 6),
      itemIds: ids,
      stylingTips: o.stylingTips.slice(0, 5),
      reasoning: o.reasoning,
      missingPieces: opts.allowMissing ? o.missingPieces?.slice(0, 3) : undefined,
      ...opts.extra,
    })
  }
  return out
}

export function outfitToAliases(itemIds: string[], idx: WardrobeIndex) {
  return itemIds.map((id) => idx.idToAlias.get(id)).filter(Boolean) as string[]
}
