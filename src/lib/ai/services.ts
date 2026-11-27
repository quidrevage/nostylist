import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"
import { AIError, generateJSON, type AIMessage } from "./provider"
import {
  ChatResponseSchema,
  InsightsSchema,
  ItemAnalysisSchema,
  OutfitsResponseSchema,
  ReplaceResponseSchema,
  StyleAdviceSchema,
} from "./schemas"
import {
  buildWardrobeIndex,
  languageInstruction,
  loadActiveWardrobe,
  outfitToAliases,
  profileContext,
  recentOutfitsContext,
  validateOutfits,
  weatherContext,
  type WardrobeIndex,
} from "./context"
import { ANALYSIS_PROMPT, OUTFIT_JSON_FORMAT, STYLIST_PERSONA } from "./prompts"
import { ALL_SUBCATEGORIES, languageForPrompt, normalizeColor, SEASONS } from "@/lib/constants"
import type { OutfitDraft, Profile, WardrobeItem, WeatherSnapshot } from "@/lib/types"
import { getWeather } from "@/lib/weather"
import { createTranslator } from "@/lib/i18n/translator"
import { resolveLocale } from "@/lib/i18n/config"

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export async function weatherForProfile(profile: Profile | null): Promise<WeatherSnapshot | null> {
  if (!profile?.latitude || !profile?.longitude) return null
  return getWeather(profile.latitude, profile.longitude, profile.city ?? "your city", profile.temperature_unit)
}

function assertEnoughItems(items: WardrobeItem[]) {
  const cats = new Set(items.map((i) => i.category))
  if (items.length < 2 || cats.size < 2) {
    throw new AIError("notEnough", "invalid", 422)
  }
}

function draftBlock(d: OutfitDraft, idx: WardrobeIndex) {
  return `Title: ${d.title}\nItems: ${outfitToAliases(d.itemIds, idx).join(", ")}\nOccasion: ${d.occasion}\nStyle: ${d.style}`
}

// ---------------------------------------------------------------------------
// 1. Clothing image analysis
// ---------------------------------------------------------------------------

export async function analyzeClothingImage(image: { mimeType: string; data: string }, profile: Profile | null = null) {
  const result = await generateJSON(ItemAnalysisSchema, {
    system: "You are a meticulous fashion cataloguer. You describe only what is visible. You never invent materials or brands.",
    temperature: 0.2,
    messages: [
      {
        role: "user",
        parts: [
          { type: "image", mimeType: image.mimeType, data: image.data },
          { type: "text", text: `${ANALYSIS_PROMPT}

Write "name" and "description" in ${languageForPrompt(profile?.language)}. Keep every other value exactly as the English options listed.` },
        ],
      },
    ],
  })
  const subcategory = ALL_SUBCATEGORIES.find((s) => s.toLowerCase() === result.subcategory?.toLowerCase()) ?? null
  const material = result.material && !/unknown|unclear|n\/a|not (visible|identifiable)/i.test(result.material) ? result.material : null
  return {
    ...result,
    subcategory,
    material,
    primaryColor: normalizeColor(result.primaryColor),
    secondaryColors: result.secondaryColors.map((c) => normalizeColor(c)!).filter(Boolean).slice(0, 4),
    season: result.season.map((s) => s.toLowerCase().replace("fall", "autumn")).filter((s) => (SEASONS as readonly string[]).includes(s)),
    styleTags: result.styleTags.map((s) => s.toLowerCase()).slice(0, 4),
    occasions: result.occasions.map((s) => s.toLowerCase()).slice(0, 6),
  }
}

// ---------------------------------------------------------------------------
// 2. Outfit generation
// ---------------------------------------------------------------------------

export const GenerateParamsSchema = z.object({
  occasion: z.string().max(80).optional(),
  style: z.string().max(80).optional(),
  mood: z.string().max(80).optional(),
  season: z.string().max(40).optional(),
  weatherMode: z.enum(["current", "manual", "ignore"]).default("current"),
  temperature: z.number().min(-50).max(60).nullable().optional(),
  anchorItemIds: z.array(z.string().uuid()).max(5).default([]),
  excludeItemIds: z.array(z.string().uuid()).max(100).default([]),
  preferredColors: z.array(z.string().max(30)).max(8).default([]),
  request: z.string().max(500).optional(),
  dressCode: z.string().max(120).optional(),
  count: z.number().int().min(1).max(4).default(3),
  suggestMissing: z.boolean().default(false),
  similarToOutfitId: z.string().uuid().optional(),
})
export type GenerateParams = z.infer<typeof GenerateParamsSchema>

export async function generateOutfits(supabase: SupabaseClient, profile: Profile | null, params: GenerateParams) {
  const items = await loadActiveWardrobe(supabase)
  assertEnoughItems(items)
  const idx = buildWardrobeIndex(items)

  const weather = params.weatherMode === "current" ? await weatherForProfile(profile) : null
  const unit = profile?.temperature_unit ?? "C"

  let similarBlock = ""
  if (params.similarToOutfitId) {
    const { data } = await supabase
      .from("outfits")
      .select("title, occasion, style, outfit_items(wardrobe_item_id)")
      .eq("id", params.similarToOutfitId)
      .maybeSingle()
    if (data) {
      const aliases = (data.outfit_items as { wardrobe_item_id: string }[])
        .map((oi) => idx.idToAlias.get(oi.wardrobe_item_id))
        .filter(Boolean)
      similarBlock = `Create outfits SIMILAR in spirit to "${data.title}" (${data.occasion ?? ""}, ${data.style ?? ""}; items ${aliases.join(", ")}) but not identical — swap at least one or two pieces.`
    }
  }

  const anchors = params.anchorItemIds.map((id) => idx.idToAlias.get(id)).filter(Boolean)
  const excluded = params.excludeItemIds.map((id) => idx.idToAlias.get(id)).filter(Boolean)

  const request = [
    `Create ${params.count} distinct outfit${params.count > 1 ? "s" : ""}.`,
    params.occasion ? `Occasion: ${params.occasion}.` : null,
    params.style ? `Style: ${params.style}.` : null,
    params.mood ? `Mood: ${params.mood}.` : null,
    params.season ? `Season: ${params.season}.` : null,
    params.dressCode ? `Dress code: ${params.dressCode}.` : null,
    params.preferredColors.length ? `Prefer these colors: ${params.preferredColors.join(", ")}.` : null,
    anchors.length ? `Every outfit MUST include: ${anchors.join(", ")}.` : null,
    excluded.length ? `Do NOT use: ${excluded.join(", ")}.` : null,
    params.request ? `User request: "${params.request}"` : null,
    similarBlock || null,
    weatherContext(weather, params.weatherMode === "manual" ? params.temperature : null, unit),
    params.suggestMissing
      ? `The user enabled "suggest missing pieces": if one generic piece they don't own would clearly complete a look, list it in "missingPieces" (array of short strings) on that outfit. Still only use real ids in itemIds.`
      : `Do not suggest buying anything.`,
    "Make the outfits meaningfully different from each other. Favour pieces that haven't been worn recently when they fit.",
  ]
    .filter(Boolean)
    .join("\n")

  const recent = await recentOutfitsContext(supabase, idx)

  const result = await generateJSON(OutfitsResponseSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}`,
    temperature: 0.85,
    messages: [
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `USER STYLE PROFILE\n${profileContext(profile)}\n\nWARDROBE (id | name | attributes)\n${idx.lines}\n\n${recent}\n\nREQUEST\n${request}\n\n${OUTFIT_JSON_FORMAT}`,
          },
        ],
      },
    ],
  })

  let outfits = validateOutfits(result.outfits, idx, {
    allowMissing: params.suggestMissing,
    extra: { mood: params.mood, season: params.season },
  })
  if (anchors.length) {
    outfits = outfits.filter((o) => params.anchorItemIds.every((id) => o.itemIds.includes(id)))
  }
  if (excluded.length) {
    outfits = outfits.filter((o) => !o.itemIds.some((id) => params.excludeItemIds.includes(id)))
  }
  if (!outfits.length) {
    throw new AIError("noOutfit", "invalid", 422, { raw: result.message })
  }
  return { outfits, weather }
}

// ---------------------------------------------------------------------------
// 3. Item replacement & outfit adjustments
// ---------------------------------------------------------------------------

export const DraftInputSchema = z.object({
  key: z.string().default(() => crypto.randomUUID()),
  title: z.string().max(200),
  description: z.string().max(1000).default(""),
  occasion: z.string().max(80).default(""),
  style: z.string().max(80).default(""),
  season: z.string().max(40).optional(),
  mood: z.string().max(80).optional(),
  weatherNotes: z.string().max(500).default(""),
  colorPalette: z.array(z.string()).max(10).default([]),
  itemIds: z.array(z.string().uuid()).min(1).max(12),
  stylingTips: z.array(z.string()).max(8).default([]),
  reasoning: z.string().max(1500).default(""),
  missingPieces: z.array(z.string()).max(5).optional(),
})

export async function replaceOutfitItem(
  supabase: SupabaseClient,
  profile: Profile | null,
  draft: OutfitDraft,
  replaceItemId: string
): Promise<OutfitDraft> {
  const items = await loadActiveWardrobe(supabase)
  const idx = buildWardrobeIndex(items)
  const target = idx.byId.get(replaceItemId)
  if (!target) throw new AIError("itemGone", "invalid", 404)

  const candidates = items.filter((i) => i.category === target.category && !draft.itemIds.includes(i.id))
  if (!candidates.length) {
    throw new AIError("noAlternative", "invalid", 422, {
      vars: { category: createTranslator(resolveLocale(profile?.language)).label("categories", target.category) },
    })
  }
  const candidateAliases = candidates.map((c) => idx.idToAlias.get(c.id)!)
  const kept = draft.itemIds.filter((id) => id !== replaceItemId)

  const result = await generateJSON(ReplaceResponseSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}`,
    temperature: 0.6,
    messages: [
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `WARDROBE\n${idx.lines}\n\nCURRENT OUTFIT\n${draftBlock(draft, idx)}\n\nReplace ${idx.idToAlias.get(replaceItemId)} (${target.name}). Keep every other piece (${outfitToAliases(kept, idx).join(", ")}) exactly as is.\nChoose the best replacement ONLY from: ${candidateAliases.join(", ")}.\nReturn JSON: {"newItemId": "iN", "description": "one sentence describing the updated look", "reasoning": "one sentence", "stylingTips": ["2-3 tips for the updated look"]}`,
          },
        ],
      },
    ],
  })

  let newId = result.newItemId ? idx.aliasToId.get(result.newItemId.trim()) : undefined
  if (!newId || !candidates.some((c) => c.id === newId)) {
    // repair: fall back to the least-worn compatible candidate rather than failing
    newId = [...candidates].sort((a, b) => a.wear_count - b.wear_count)[0].id
  }
  return {
    ...draft,
    key: crypto.randomUUID(),
    savedId: undefined,
    itemIds: draft.itemIds.map((id) => (id === replaceItemId ? newId! : id)),
    description: result.description || draft.description,
    reasoning: result.reasoning || draft.reasoning,
    stylingTips: result.stylingTips?.length ? result.stylingTips : [],
    colorPalette: Array.from(
      new Set(
        draft.itemIds
          .map((id) => (id === replaceItemId ? newId! : id))
          .map((id) => idx.byId.get(id)?.primary_color)
          .filter((c): c is string => !!c)
      )
    ),
  }
}

export const ADJUSTMENTS = {
  "add-layer": "Add one more layer (outerwear or a layering top) that works with the existing pieces.",
  "change-shoes": "Swap the shoes for a different pair that suits the outfit. Keep everything else.",
  "more-casual": "Make the outfit more casual, changing as few pieces as needed.",
  "more-formal": "Make the outfit more formal/polished, changing as few pieces as needed.",
  warmer: "Make the outfit warmer for colder weather (warmer layers, closed shoes).",
  lighter: "Make the outfit lighter for warmer weather (remove or swap heavy layers).",
  another: "Give a fresh alternative outfit for the same occasion and style, using mostly different pieces.",
} as const
export type AdjustmentKind = keyof typeof ADJUSTMENTS

export async function adjustOutfit(
  supabase: SupabaseClient,
  profile: Profile | null,
  draft: OutfitDraft,
  kind: AdjustmentKind
): Promise<OutfitDraft> {
  const items = await loadActiveWardrobe(supabase)
  const idx = buildWardrobeIndex(items)
  const weather = kind === "warmer" || kind === "lighter" ? null : await weatherForProfile(profile)

  const result = await generateJSON(OutfitsResponseSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}`,
    temperature: kind === "another" ? 0.95 : 0.6,
    messages: [
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `USER STYLE PROFILE\n${profileContext(profile)}\n\nWARDROBE\n${idx.lines}\n\nCURRENT OUTFIT\n${draftBlock(draft, idx)}\n\n${weatherContext(weather)}\n\nTASK: ${ADJUSTMENTS[kind]}\nReturn exactly one outfit.\n\n${OUTFIT_JSON_FORMAT}`,
          },
        ],
      },
    ],
  })
  const [outfit] = validateOutfits(result.outfits, idx, { extra: { mood: draft.mood, season: draft.season } })
  if (!outfit) {
    throw new AIError("noSuitable", "invalid", 422, { raw: result.message })
  }
  if (kind !== "another" && outfit.itemIds.length === draft.itemIds.length && outfit.itemIds.every((id) => draft.itemIds.includes(id))) {
    throw new AIError("noBetter", "invalid", 422)
  }
  return outfit
}

// ---------------------------------------------------------------------------
// 4. Style advice for one item
// ---------------------------------------------------------------------------

export async function styleItemAdvice(supabase: SupabaseClient, profile: Profile | null, itemId: string) {
  const items = await loadActiveWardrobe(supabase)
  const idx = buildWardrobeIndex(items)
  const item = idx.byId.get(itemId)
  if (!item) throw new AIError("itemGone", "invalid", 404)
  const alias = idx.idToAlias.get(itemId)!

  const result = await generateJSON(StyleAdviceSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}`,
    temperature: 0.8,
    messages: [
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `USER STYLE PROFILE\n${profileContext(profile)}\n\nWARDROBE\n${idx.lines}\n\nThe user wants to know how to style ${alias} (${item.name}).\nReturn JSON: {"summary": "2 sentences on the piece's role and versatility", "tips": ["3-4 concrete styling tips"], "pairsWellWith": ["ids of 3-6 owned items that pair well, e.g. i4"], "outfits": [two outfits that include ${alias}, same shape as below]}\n\n${OUTFIT_JSON_FORMAT}`,
          },
        ],
      },
    ],
  })
  const outfits = validateOutfits(result.outfits, idx).filter((o) => o.itemIds.includes(itemId))
  const pairsWellWith = result.pairsWellWith
    .map((a) => idx.aliasToId.get(a.trim()))
    .filter((id): id is string => !!id && id !== itemId)
  return { summary: result.summary, tips: result.tips, pairsWellWith: Array.from(new Set(pairsWellWith)), outfits }
}

// ---------------------------------------------------------------------------
// 5. Wardrobe insights (AI commentary on real, pre-computed stats)
// ---------------------------------------------------------------------------

export async function wardrobeInsights(profile: Profile | null, facts: string) {
  const result = await generateJSON(InsightsSchema, {
    system: `${STYLIST_PERSONA}\n\n${languageInstruction(profile)}\nYou ONLY restate and interpret the facts provided. Never invent numbers or items.`,
    temperature: 0.5,
    messages: [
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `Facts computed from the user's wardrobe:\n${facts}\n\nWrite 3-4 short, encouraging style insights grounded strictly in these facts (e.g. versatility, color story, under-used pieces worth rediscovering). Return JSON {"insights":[{"title":"short","detail":"one or two sentences"}]}`,
          },
        ],
      },
    ],
  })
  return result.insights.slice(0, 4)
}

// ---------------------------------------------------------------------------
// 6. Chat
// ---------------------------------------------------------------------------

export async function chatReply(
  supabase: SupabaseClient,
  profile: Profile | null,
  history: { role: "user" | "assistant"; content: string; outfitItemIds?: string[][] }[],
  message: string
) {
  const items = await loadActiveWardrobe(supabase)
  const idx = buildWardrobeIndex(items)
  const weather = await weatherForProfile(profile)

  const msgs: AIMessage[] = history.slice(-12).map((m) => ({
    role: m.role,
    parts: [
      {
        type: "text",
        text:
          m.role === "assistant" && m.outfitItemIds?.length
            ? `${m.content}\n[Outfits shown: ${m.outfitItemIds.map((ids) => outfitToAliases(ids, idx).join("+")).join(" ; ")}]`
            : m.content,
      },
    ],
  }))
  msgs.push({ role: "user", parts: [{ type: "text", text: message }] })

  const system = `${STYLIST_PERSONA}

${languageInstruction(profile)}

You are chatting with the user about their wardrobe. You can see their full wardrobe below.
When you propose concrete outfits, put them in "outfits" (max 3) using ONLY ids from the wardrobe; the app renders them as cards with photos, so in "reply" refer to pieces by name, never by id.
For general questions (care, how to wear something, colour theory) answer in "reply" and leave "outfits" empty.
If the wardrobe lacks what's needed, say so honestly. Keep replies under 120 words, warm and specific. Use plain text, no markdown headings.

USER STYLE PROFILE
${profileContext(profile)}

${weatherContext(weather)}

WARDROBE (id | name | attributes)
${idx.lines || "(empty — the user hasn't added any items yet)"}

Return JSON: {"reply": "your message", "outfits": [ same outfit shape as: ${OUTFIT_JSON_FORMAT.replace("Return JSON exactly in this shape:", "")} ]}`

  const result = await generateJSON(ChatResponseSchema, { system, temperature: 0.8, messages: msgs })
  const outfits = items.length ? validateOutfits(result.outfits, idx).slice(0, 3) : []
  return { reply: result.reply, outfits }
}
