export const CATEGORIES = [
  {
    id: "tops",
    label: "Tops",
    subcategories: ["T-shirts", "Shirts", "Sweaters", "Hoodies", "Sweatshirts", "Polo shirts", "Other tops"],
  },
  {
    id: "bottoms",
    label: "Bottoms",
    subcategories: ["Jeans", "Trousers", "Cargo pants", "Shorts", "Sweatpants", "Other bottoms"],
  },
  {
    id: "outerwear",
    label: "Outerwear",
    subcategories: ["Jackets", "Coats", "Puffer jackets", "Blazers", "Denim jackets", "Other outerwear"],
  },
  {
    id: "shoes",
    label: "Shoes",
    subcategories: ["Sneakers", "Boots", "Loafers", "Formal shoes", "Sandals", "Other shoes"],
  },
  {
    id: "accessories",
    label: "Accessories",
    subcategories: ["Bags", "Belts", "Hats", "Watches", "Jewelry", "Scarves", "Other accessories"],
  },
] as const

export type CategoryId = (typeof CATEGORIES)[number]["id"]
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]]
export const ALL_SUBCATEGORIES = CATEGORIES.flatMap((c) => c.subcategories as readonly string[])

export function categoryLabel(id: string) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id
}

/** Display order of categories inside an outfit. */
export const CATEGORY_ORDER: Record<string, number> = {
  outerwear: 0,
  tops: 1,
  bottoms: 2,
  shoes: 3,
  accessories: 4,
}

export const COLORS: { name: string; hex: string }[] = [
  { name: "black", hex: "#1A1A1A" },
  { name: "charcoal", hex: "#3C3D40" },
  { name: "gray", hex: "#8E8E8C" },
  { name: "light gray", hex: "#C9C8C4" },
  { name: "white", hex: "#FAFAF8" },
  { name: "ivory", hex: "#F3EEDF" },
  { name: "cream", hex: "#EADFC8" },
  { name: "beige", hex: "#D8C7A8" },
  { name: "camel", hex: "#B88A55" },
  { name: "tan", hex: "#C2A07A" },
  { name: "brown", hex: "#6F4A30" },
  { name: "chocolate", hex: "#43291C" },
  { name: "taupe", hex: "#9C8E7D" },
  { name: "navy", hex: "#1E2A44" },
  { name: "blue", hex: "#2F5DA8" },
  { name: "light blue", hex: "#A9C3E0" },
  { name: "denim", hex: "#4A6587" },
  { name: "teal", hex: "#2D6E6E" },
  { name: "green", hex: "#3E7A4E" },
  { name: "olive", hex: "#6B6B3A" },
  { name: "khaki", hex: "#A8A07A" },
  { name: "sage", hex: "#A7B59B" },
  { name: "yellow", hex: "#E5C84A" },
  { name: "mustard", hex: "#C59B2E" },
  { name: "orange", hex: "#D9733A" },
  { name: "rust", hex: "#A24E2A" },
  { name: "red", hex: "#B3302C" },
  { name: "burgundy", hex: "#6B1E2A" },
  { name: "pink", hex: "#E3A1B1" },
  { name: "blush", hex: "#EBC9C1" },
  { name: "purple", hex: "#5E3F7A" },
  { name: "lavender", hex: "#B9AED6" },
  { name: "gold", hex: "#C8A951" },
  { name: "silver", hex: "#B8BCC2" },
  { name: "multicolor", hex: "conic-gradient(#B3302C, #E5C84A, #3E7A4E, #2F5DA8, #5E3F7A, #B3302C)" },
]

const COLOR_MAP = new Map(COLORS.map((c) => [c.name, c.hex]))

export function colorHex(name?: string | null) {
  if (!name) return "#D9D5CC"
  return COLOR_MAP.get(name.toLowerCase().trim()) ?? "#D9D5CC"
}

/** Map an arbitrary color word to the nearest catalog name (best effort). */
export function normalizeColor(name?: string | null): string | null {
  if (!name) return null
  const n = name.toLowerCase().trim()
  if (COLOR_MAP.has(n)) return n
  const aliases: Record<string, string> = {
    grey: "gray",
    "dark gray": "charcoal",
    "dark grey": "charcoal",
    "light grey": "light gray",
    "off-white": "ivory",
    "off white": "ivory",
    offwhite: "ivory",
    "navy blue": "navy",
    "dark blue": "navy",
    "sky blue": "light blue",
    maroon: "burgundy",
    wine: "burgundy",
    "dark brown": "chocolate",
    "light brown": "tan",
    sand: "beige",
    stone: "beige",
    "army green": "olive",
    "dark green": "green",
    mint: "sage",
    violet: "purple",
    lilac: "lavender",
    rose: "pink",
    coral: "orange",
    "multi": "multicolor",
    "multi-color": "multicolor",
    "multicolour": "multicolor",
    indigo: "denim",
  }
  if (aliases[n]) return aliases[n]
  for (const c of COLORS) if (n.includes(c.name)) return c.name
  return n
}

export const PATTERNS = ["solid", "striped", "checked", "plaid", "floral", "graphic", "printed", "dotted", "camouflage", "textured", "other"]

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const
export type Season = (typeof SEASONS)[number]

export const FORMALITY_LEVELS = [
  { value: 1, label: "Very casual" },
  { value: 2, label: "Casual" },
  { value: 3, label: "Smart casual" },
  { value: 4, label: "Business" },
  { value: 5, label: "Formal" },
]

export const STYLE_PREFERENCES = [
  "Minimalist",
  "Casual",
  "Smart casual",
  "Streetwear",
  "Classic",
  "Sporty",
  "Old money-inspired",
  "Contemporary",
  "Scandinavian",
  "Vintage-inspired",
  "Business",
  "Formal",
  "Relaxed",
  "Experimental",
]

export const OUTFIT_NEEDS = [
  "Everyday",
  "University / school",
  "Work",
  "Going out",
  "Special occasions",
  "Travel",
  "Sport",
  "Relaxed weekends",
]

export const ITEM_OCCASIONS = [
  "everyday",
  "university",
  "work",
  "business",
  "date",
  "dinner",
  "party",
  "travel",
  "walk",
  "weekend",
  "special event",
  "sport",
]

export const STUDIO_OCCASIONS = [
  "Everyday",
  "University",
  "Work",
  "Business",
  "Date",
  "Dinner",
  "Party",
  "Travel",
  "Walk",
  "Weekend",
  "Special event",
  "Sport",
]

export const STUDIO_STYLES = [
  "Casual",
  "Smart casual",
  "Minimalist",
  "Streetwear",
  "Classic",
  "Sporty",
  "Business",
  "Relaxed",
  "Modern",
  "Vintage-inspired",
]

export const STUDIO_MOODS = ["Simple", "Comfortable", "Elegant", "Relaxed", "Bold", "Clean", "Layered", "Creative"]

export const STYLE_TAGS = [
  "minimalist",
  "casual",
  "smart casual",
  "streetwear",
  "classic",
  "sporty",
  "business",
  "formal",
  "relaxed",
  "vintage",
  "contemporary",
  "preppy",
  "outdoor",
  "elegant",
]

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "uk", label: "Українська" },
  { code: "ru", label: "Русский" },
]

/** Language name for AI prompts. */
export function languageForPrompt(code?: string | null) {
  return ({ en: "English", uk: "Ukrainian", ru: "Russian" } as Record<string, string>)[code ?? "en"] ?? "English"
}

export function languageLabel(code?: string | null) {
  return LANGUAGES.find((l) => l.code === code)?.label ?? "English"
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]
