import { z } from "zod"

const str = z.string().trim()
const strArr = z
  .array(z.unknown())
  .catch([])
  .transform((a) => a.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()))

/** Analysis of a single clothing photo. */
export const ItemAnalysisSchema = z.object({
  isClothing: z.boolean().catch(true),
  name: str.catch("Untitled piece"),
  category: z.enum(["tops", "bottoms", "outerwear", "shoes", "accessories"]).catch("tops"),
  subcategory: str.nullable().catch(null),
  primaryColor: str.nullable().catch(null),
  secondaryColors: strArr,
  pattern: str.nullable().catch(null),
  material: str.nullable().catch(null),
  styleTags: strArr,
  season: strArr,
  formality: z.coerce.number().int().min(1).max(5).catch(2),
  occasions: strArr,
  description: str.nullable().catch(null),
})
export type ItemAnalysis = z.infer<typeof ItemAnalysisSchema>

export const OutfitSchema = z.object({
  title: str.min(1).catch("Untitled look"),
  description: str.catch(""),
  occasion: str.catch(""),
  style: str.catch(""),
  weatherNotes: str.catch(""),
  colorPalette: strArr,
  itemIds: z.array(z.string()).min(1),
  stylingTips: strArr,
  reasoning: str.catch(""),
  missingPieces: strArr.optional(),
})

export const OutfitsResponseSchema = z.object({
  outfits: z.array(OutfitSchema).catch([]),
  message: str.optional().catch(undefined),
})

export const ReplaceResponseSchema = z.object({
  newItemId: z.string().nullable(),
  title: str.optional().catch(undefined),
  description: str.optional().catch(undefined),
  reasoning: str.catch(""),
  stylingTips: strArr.optional(),
})

export const ChatResponseSchema = z.object({
  reply: str.min(1),
  outfits: z.array(OutfitSchema).catch([]),
})

export const StyleAdviceSchema = z.object({
  summary: str.catch(""),
  tips: strArr,
  pairsWellWith: strArr,
  outfits: z.array(OutfitSchema).catch([]),
})

export const InsightsSchema = z.object({
  insights: z
    .array(z.object({ title: str, detail: str }))
    .catch([]),
})

const category = z.enum(["tops", "bottoms", "outerwear", "shoes", "accessories"])

/** Reference outfit photo → components + recreated looks from the user's wardrobe. */
export const RecreateSchema = z.object({
  isOutfit: z.boolean().catch(true),
  summary: str.catch(""),
  components: z
    .array(
      z.object({
        id: str,
        name: str.catch("Piece"),
        category: category.catch("accessories"),
        color: str.catch(""),
        pattern: str.catch(""),
        silhouette: str.catch(""),
        texture: str.catch(""),
        layer: str.catch(""),
      })
    )
    .catch([]),
  looks: z
    .array(
      z.object({
        title: str.catch("Recreated look"),
        description: str.catch(""),
        similarityNote: str.catch(""),
        matches: z
          .array(
            z.object({
              componentId: str,
              itemId: z.string().nullable().catch(null),
              quality: z.enum(["exact", "close", "alternative", "missing"]).catch("alternative"),
              reason: str.catch(""),
              alternatives: strArr,
            })
          )
          .catch([]),
        stylingTips: strArr,
      })
    )
    .catch([]),
})

/** Natural-language / photo shopping request → a concrete retail search. */
export const ShoppingIntentSchema = z.object({
  searchQuery: str.min(2).max(120),
  category: category.nullable().catch(null),
  color: str.nullable().catch(null),
  style: str.nullable().catch(null),
  minPrice: z.coerce.number().positive().nullable().catch(null),
  maxPrice: z.coerce.number().positive().nullable().catch(null),
  intent: str.catch(""),
})

/** Wardrobe-compatibility verdict for each real product found online. */
export const ProductFitSchema = z.object({
  products: z
    .array(
      z.object({
        index: z.coerce.number().int(),
        brand: z.string().nullable().catch(null),
        category: category.nullable().catch(null),
        color: str.nullable().catch(null),
        style: str.nullable().catch(null),
        fitScore: z.coerce.number().min(0).max(100).catch(50),
        why: str.catch(""),
        pairsWith: strArr,
        outfits: z.array(z.object({ title: str.catch(""), itemIds: strArr })).catch([]),
        fillsGap: z.boolean().catch(false),
        gapNote: str.catch(""),
      })
    )
    .catch([]),
})
