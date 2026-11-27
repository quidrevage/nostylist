export type Profile = {
  id: string
  email: string | null
  display_name: string | null
  city: string | null
  latitude: number | null
  longitude: number | null
  timezone: string | null
  language: string
  temperature_unit: "C" | "F"
  style_preferences: string[]
  preferred_colors: string[]
  avoided_colors: string[]
  preferred_occasions: string[]
  ai_preferences: AiPreferences
  notification_prefs: NotificationPrefs
  onboarded: boolean
  created_at: string
  updated_at: string
}

export type AiPreferences = {
  suggestMissingPieces?: boolean
  preferRarelyWorn?: boolean
  includeAccessories?: boolean
  autoDailyOutfit?: boolean
}

export type NotificationPrefs = {
  planTomorrowReminder?: boolean
  wearReminder?: boolean
}

export type WardrobeItem = {
  id: string
  user_id: string
  name: string
  image_path: string | null
  category: string
  subcategory: string | null
  primary_color: string | null
  secondary_colors: string[]
  pattern: string | null
  material: string | null
  season: string[]
  style_tags: string[]
  formality: number | null
  occasions: string[]
  description: string | null
  notes: string | null
  is_favorite: boolean
  wear_count: number
  last_worn_at: string | null
  status: "active" | "archived"
  created_at: string
  updated_at: string
}

/** Wardrobe item with signed image URLs attached. */
export type WardrobeItemView = WardrobeItem & {
  image_url: string | null
  thumb_url: string | null
}

export type Outfit = {
  id: string
  user_id: string
  title: string
  description: string | null
  occasion: string | null
  style: string | null
  season: string | null
  mood: string | null
  color_palette: string[]
  styling_tips: string[]
  weather_notes: string | null
  reasoning: string | null
  source: OutfitSource
  layout: MannequinLayer[] | null
  is_favorite: boolean
  wear_count: number
  last_worn_at: string | null
  created_at: string
  updated_at: string
}

export type OutfitSource = "ai" | "manual" | "chat" | "mannequin" | "recreate"

/** One garment placed on the virtual mannequin. Offsets are in mannequin units (viewBox 400×1000). */
export type MannequinLayer = {
  itemId: string
  dx: number
  dy: number
  scale: number
  z: number
}

export type OutfitView = Outfit & {
  items: WardrobeItemView[]
}

/** An outfit produced by the AI (or edited by the user) that may not be saved yet. */
export type OutfitDraft = {
  key: string
  title: string
  description: string
  occasion: string
  style: string
  season?: string
  mood?: string
  weatherNotes: string
  colorPalette: string[]
  itemIds: string[]
  stylingTips: string[]
  reasoning: string
  missingPieces?: string[]
  savedId?: string
  layout?: MannequinLayer[]
}

export type CalendarEntry = {
  id: string
  user_id: string
  outfit_id: string
  scheduled_date: string
  occasion: string | null
  notes: string | null
  status: "planned" | "worn" | "skipped"
  created_at: string
}

export type Collection = {
  id: string
  user_id: string
  name: string
  description: string | null
  created_at: string
}

export type WeatherSnapshot = {
  location: string
  current: {
    temperature: number
    feelsLike: number
    condition: string
    code: number
    windSpeed: number
    precipitation: number
    isDay: boolean
  }
  today: {
    high: number
    low: number
    rainProbability: number | null
    condition: string
  }
  daily: {
    date: string
    high: number
    low: number
    rainProbability: number | null
    condition: string
    code: number
  }[]
  unit: "C" | "F"
}

export type ChatMessage = {
  id: string
  session_id: string
  role: "user" | "assistant"
  content: string
  metadata: { outfits?: OutfitDraft[]; error?: boolean }
  created_at: string
}

export type ChatSession = {
  id: string
  title: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// Virtual Studio
// ---------------------------------------------------------------------------

export type LookComponent = {
  id: string
  name: string
  category: string
  color: string
  pattern: string
  silhouette: string
  texture: string
  layer: string
}

export type MatchQuality = "exact" | "close" | "alternative" | "missing"

export type ComponentMatch = {
  componentId: string
  itemId: string | null
  quality: MatchQuality
  reason: string
  /** other owned pieces that could stand in for this component */
  alternatives: string[]
  /** set when the user swapped the AI's choice */
  edited?: boolean
}

export type RecreatedLook = {
  draft: OutfitDraft
  matches: ComponentMatch[]
  similarityNote: string
}

export type RecreateResult = {
  summary: string
  components: LookComponent[]
  looks: RecreatedLook[]
}

/** A real product returned by the configured shopping search provider. */
export type Product = {
  id: string
  title: string
  brand: string | null
  price: number | null
  currency: string | null
  priceText: string | null
  store: string | null
  url: string
  /** "store" = direct link to the shop's product page; "google" = Google Shopping product page */
  linkKind: "store" | "google"
  image: string | null
  rating: number | null
  reviews: number | null
  /** server-only handle used to resolve the direct store link; stripped before reaching the browser */
  detailsUrl?: string
}

export type ProductFit = {
  category: string | null
  color: string | null
  style: string | null
  fitScore: number
  why: string
  pairsWith: string[]
  outfits: { title: string; itemIds: string[] }[]
  fillsGap: boolean
  gapNote: string
}

export type DiscoverProduct = Product & { fit: ProductFit | null }

export type ShoppingIntent = {
  searchQuery: string
  category: string | null
  color: string | null
  style: string | null
  minPrice: number | null
  maxPrice: number | null
  /** ISO currency of minPrice/maxPrice — the store market's currency */
  currency: string
  intent: string
}

export type DiscoverResponse =
  | { configured: false; intent: ShoppingIntent; searchUrl: string }
  | { configured: true; provider: string; intent: ShoppingIntent; searchUrl: string; products: DiscoverProduct[] }
