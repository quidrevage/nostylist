import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { AIError, generateJSON } from "./provider"
import { ProductFitSchema, RecreateSchema, ShoppingIntentSchema } from "./schemas"
import { buildWardrobeIndex, languageInstruction, loadActiveWardrobe, profileContext, type WardrobeIndex } from "./context"
import { STYLIST_PERSONA } from "./prompts"
import type {
  ComponentMatch,
  LookComponent,
  Product,
  ProductFit,
  Profile,
  RecreatedLook,
  RecreateResult,
  ShoppingIntent,
  WardrobeItem,
} from "@/lib/types"
import { CATEGORY_IDS, normalizeColor } from "@/lib/constants"

type Image = { mimeType: string; data: string }

function resolveAlias(idx: WardrobeIndex, ref: string | null | undefined) {
  if (!ref) return undefined
  const key = String(ref).trim()
  return idx.aliasToId.get(key) ?? (idx.byId.has(key) ? key : undefined)
}

/** Garments that can reasonably stand in for each other across categories. */
function compatibleCategory(component: string, item: string) {
  if (component === item) return true
  const layer = new Set(["tops", "outerwear"])
  return layer.has(component) && layer.has(item)
}

// ---------------------------------------------------------------------------
// Recreate a look from a reference photo
// ---------------------------------------------------------------------------

export async function recreateLook(supabase: SupabaseClient, profile: Profile | null, image: Image): Promise<RecreateResult> {
  const items = await loadActiveWardrobe(supabase)
  if (!items.length) throw new AIError("notEnough", "invalid", 422)
  const idx = buildWardrobeIndex(items)

  const result = await generateJSON(RecreateSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}\nYou are recreating a reference outfit using ONLY the user's own wardrobe. Be honest about what cannot be matched.`,
    temperature: 0.4,
    messages: [
      {
        role: "user",
        parts: [
          { type: "image", mimeType: image.mimeType, data: image.data },
          {
            type: "text",
            text: `The photo is an outfit the user likes. Recreate it with their wardrobe.

USER STYLE PROFILE
${profileContext(profile)}

WARDROBE (id | name | attributes)
${idx.lines}

STEPS
1. Identify each visible clothing component of the reference outfit (garments, shoes, visible accessories) — describe colour, pattern, silhouette/fit, texture/material as seen, and layer (base, mid, outer, footwear, accessory). Describe only what is visible.
2. For each component pick the closest owned item. quality: "exact" (same type, colour and feel), "close" (same type, slightly different colour/details), "alternative" (different piece that plays the same role), "missing" (nothing owned plays this role — itemId null). Never force a poor match: prefer "missing".
3. For each component also list up to 3 other owned items ("alternatives") that could stand in.
4. Return 1 to 3 looks: the first is the closest recreation; the others are distinct alternative combinations that keep the spirit of the reference. Each owned item may appear at most once per look.

Return JSON:
{
  "isOutfit": true,
  "summary": "one sentence describing the reference look",
  "components": [{"id": "c1", "name": "short name, e.g. Oversized camel wool coat", "category": "tops|bottoms|outerwear|shoes|accessories", "color": "simple color name", "pattern": "solid|striped|...", "silhouette": "fit/shape", "texture": "visible texture or material", "layer": "base|mid|outer|footwear|accessory"}],
  "looks": [{
    "title": "2-4 words",
    "description": "one sentence about the recreated look",
    "similarityNote": "one or two sentences: how close it is to the reference and what differs",
    "matches": [{"componentId": "c1", "itemId": "i4 or null", "quality": "exact|close|alternative|missing", "reason": "why this owned piece was chosen, or what is missing", "alternatives": ["i9"]}],
    "stylingTips": ["1-3 tips to get closer to the reference with these pieces"]
  }]
}
If the photo does not show an outfit or clothing, return {"isOutfit": false, "summary": "", "components": [], "looks": []}.
Write components' "name", "silhouette" and "texture" in the user's language; keep "category", "color", "pattern", "layer", "quality", ids and keys in English.`,
          },
        ],
      },
    ],
  })

  if (!result.isOutfit || !result.components.length) throw new AIError("notOutfit", "invalid", 422)

  const components: LookComponent[] = result.components.slice(0, 10).map((c, i) => ({
    id: c.id || `c${i + 1}`,
    name: c.name,
    category: c.category,
    color: normalizeColor(c.color) ?? c.color,
    pattern: c.pattern,
    silhouette: c.silhouette,
    texture: c.texture,
    layer: c.layer,
  }))

  const looks: RecreatedLook[] = []
  const seen = new Set<string>()
  for (const look of result.looks.slice(0, 3)) {
    const used = new Set<string>()
    const matches: ComponentMatch[] = []
    for (const comp of components) {
      const m = look.matches.find((x) => x.componentId === comp.id)
      const fits = (id: string | undefined): id is string =>
        !!id && compatibleCategory(comp.category, idx.byId.get(id)!.category)
      const alternatives = Array.from(
        new Set((m?.alternatives ?? []).map((a) => resolveAlias(idx, a)).filter(fits))
      )
      let itemId = m && m.quality !== "missing" ? resolveAlias(idx, m.itemId) : undefined
      let quality = m?.quality ?? "missing"
      if (!fits(itemId) || used.has(itemId)) {
        itemId = undefined
        quality = "missing"
      }
      if (itemId) used.add(itemId)
      matches.push({
        componentId: comp.id,
        itemId: itemId ?? null,
        quality: itemId ? quality : "missing",
        reason: m?.reason ?? "",
        alternatives: alternatives.filter((a) => a !== itemId).slice(0, 4),
      })
    }
    const itemIds = matches.map((m) => m.itemId).filter((id): id is string => !!id)
    if (!itemIds.length) continue
    const signature = [...itemIds].sort().join(",")
    if (seen.has(signature)) continue
    seen.add(signature)
    looks.push({
      matches,
      similarityNote: look.similarityNote,
      draft: {
        key: crypto.randomUUID(),
        title: look.title,
        description: look.description,
        occasion: "",
        style: "",
        weatherNotes: "",
        colorPalette: Array.from(new Set(itemIds.map((id) => idx.byId.get(id)?.primary_color).filter((c): c is string => !!c))),
        itemIds,
        stylingTips: look.stylingTips.slice(0, 3),
        reasoning: [result.summary, look.similarityNote].filter(Boolean).join(" "),
      },
    })
  }

  return { summary: result.summary, components, looks }
}

// ---------------------------------------------------------------------------
// Discover: understand the request, then judge real products against the wardrobe
// ---------------------------------------------------------------------------

function wardrobeSummary(items: WardrobeItem[]) {
  const byCat = new Map<string, number>()
  for (const i of items) byCat.set(i.category, (byCat.get(i.category) ?? 0) + 1)
  return CATEGORY_IDS.map((c) => `${c}: ${byCat.get(c) ?? 0}`).join(", ")
}

export async function interpretShoppingRequest(
  supabase: SupabaseClient,
  profile: Profile | null,
  input: {
    query?: string
    image?: Image
    filters: { category?: string; color?: string; style?: string; brand?: string; minPrice?: number; maxPrice?: number }
  },
  market: { country: string; language: string; currency: string }
): Promise<ShoppingIntent> {
  const items = await loadActiveWardrobe(supabase)
  const idx = buildWardrobeIndex(items)
  const f = input.filters
  const filterLines = [
    f.category ? `Category: ${f.category}` : null,
    f.color ? `Color: ${f.color}` : null,
    f.style ? `Style: ${f.style}` : null,
    f.brand ? `Brand: ${f.brand}` : null,
    f.minPrice ? `Min price: ${f.minPrice} ${market.currency}` : null,
    f.maxPrice ? `Max price: ${f.maxPrice} ${market.currency}` : null,
  ].filter(Boolean)

  const result = await generateJSON(ShoppingIntentSchema, {
    system: `You turn a shopper's request into one precise online-store search query. You never invent products, prices or stores. ${languageInstruction(profile)}`,
    temperature: 0.2,
    messages: [
      {
        role: "user",
        parts: [
          ...(input.image ? [{ type: "image" as const, mimeType: input.image.mimeType, data: input.image.data }] : []),
          {
            type: "text",
            text: `USER STYLE PROFILE
${profileContext(profile)}

WARDROBE COUNTS: ${wardrobeSummary(items)}
WARDROBE (id | name | attributes)
${idx.lines || "(empty)"}

REQUEST: ${input.query?.trim() || (input.image ? "Find clothing similar to the item in this photo." : "Suggest a useful addition to my wardrobe.")}
${input.image ? "A reference photo is attached: describe the most prominent garment in the search query (type, colour, key details)." : ""}
${filterLines.length ? `FILTERS chosen by the user:\n${filterLines.join("\n")}` : ""}

If the request is vague (e.g. "sneakers that match my wardrobe"), use the wardrobe to pick concrete attributes (colour, style).
Return JSON:
SHOP MARKET: country "${market.country}", store language "${market.language}", prices in ${market.currency}.
- Write "searchQuery" the way shoppers in that market search online stores, in the store language "${market.language}" (e.g. for uk: "чорна зимова куртка мінімалізм").
- "minPrice"/"maxPrice" must be in ${market.currency}. If the user gave a budget in another currency, convert it approximately to ${market.currency} and mention the converted amount in "intent".
{"searchQuery": "concise retail search query, 2-8 words, include brand if the user named one", "category": "tops|bottoms|outerwear|shoes|accessories or null", "color": "simple color or null", "style": "one style word or null", "minPrice": number or null, "maxPrice": number or null, "intent": "one sentence in the user's language describing what you are searching for and why it suits their wardrobe"}`,
          },
        ],
      },
    ],
  })
  return {
    searchQuery: result.searchQuery,
    category: result.category,
    color: normalizeColor(result.color),
    style: result.style?.toLowerCase() ?? null,
    minPrice: f.minPrice ?? result.minPrice,
    maxPrice: f.maxPrice ?? result.maxPrice,
    currency: market.currency,
    intent: result.intent,
  }
}

export async function assessProducts(
  supabase: SupabaseClient,
  profile: Profile | null,
  products: Product[],
  intent: ShoppingIntent
): Promise<{ fit: ProductFit | null; brand: string | null }[]> {
  if (!products.length) return []
  const items = await loadActiveWardrobe(supabase)
  const idx = buildWardrobeIndex(items)
  const list = products
    .map((p, i) => `${i}: ${p.title}${p.store ? ` | store: ${p.store}` : ""}${p.priceText ? ` | price: ${p.priceText}` : ""}`)
    .join("\n")

  const result = await generateJSON(ProductFitSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}\nHere you evaluate real products found online against the user's existing wardrobe. Judge only from the product titles given; never invent product details, prices or availability.`,
    temperature: 0.4,
    messages: [
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `USER STYLE PROFILE
${profileContext(profile)}

WARDROBE (id | name | attributes)
${idx.lines || "(empty)"}

WHAT THE USER IS LOOKING FOR: ${intent.intent || intent.searchQuery}

PRODUCTS FOUND ONLINE (index: title | store | price)
${list}

For every product return:
- "index"
- "brand": the brand ONLY if it is explicitly written in the title, else null
- "category", "color", "style" inferred from the title (null if unclear)
- "fitScore" 0-100: how well it fits the user's style profile and wardrobe
- "why": one or two sentences on why it suits (or doesn't suit) their style
- "pairsWith": 2-5 owned item ids that combine well with it
- "outfits": 1-2 outfit ideas, each {"title": "2-4 words", "itemIds": ["owned ids to wear WITH the product"]}
- "fillsGap": true if it adds something the wardrobe lacks (missing category, colour or formality); "gapNote": short explanation
Return JSON {"products": [...]}.`,
          },
        ],
      },
    ],
  })

  return products.map((product, i) => {
    const r = result.products.find((p) => p.index === i)
    if (!r) return { fit: null, brand: null }
    // keep the brand only when it is literally in the product title (grounded, not guessed)
    const brand = r.brand && product.title.toLowerCase().includes(r.brand.toLowerCase().trim()) ? r.brand.trim() : null
    const pairsWith = Array.from(new Set(r.pairsWith.map((a) => resolveAlias(idx, a)).filter((id): id is string => !!id))).slice(0, 6)
    const outfits = r.outfits
      .map((o) => ({
        title: o.title,
        itemIds: Array.from(new Set(o.itemIds.map((a) => resolveAlias(idx, a)).filter((id): id is string => !!id))).slice(0, 5),
      }))
      .filter((o) => o.itemIds.length > 0)
      .slice(0, 2)
    const fit: ProductFit = {
      category: r.category,
      color: normalizeColor(r.color),
      style: r.style?.toLowerCase() ?? null,
      fitScore: Math.round(r.fitScore),
      why: r.why,
      pairsWith,
      outfits,
      fillsGap: r.fillsGap,
      gapNote: r.gapNote,
    }
    return { fit, brand }
  })
}
