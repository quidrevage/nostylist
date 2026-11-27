import "server-only"
import type { Product } from "@/lib/types"

/**
 * Shopping search integration (server-side only).
 *
 * Products shown in Discover must come from a real data source — never from the language model.
 * Configure a provider with environment variables:
 *
 *   SHOPPING_PROVIDER=serpapi           # Google Shopping results via https://serpapi.com
 *   SHOPPING_API_KEY=...                # provider key (server-side only)
 *   SHOPPING_COUNTRY=ua                 # 2-letter market (gl), default ua
 *   SHOPPING_LANGUAGE=uk                # result language (hl), default uk
 *   SHOPPING_CURRENCY=UAH               # optional, derived from the country when omitted
 *
 * When nothing is configured, getShoppingProvider() returns null and the UI explains how to enable live results.
 */

export type ShoppingQuery = {
  query: string
  minPrice?: number | null
  maxPrice?: number | null
}

export interface ShoppingProvider {
  name: string
  search(q: ShoppingQuery): Promise<Product[]>
  /** Optionally replace aggregator links with direct links to the store's product page. */
  resolveStoreLinks?(products: Product[]): Promise<Product[]>
}

export type ShoppingMarket = { country: string; language: string; currency: string }

const COUNTRY_CURRENCY: Record<string, string> = {
  ua: "UAH", us: "USD", gb: "GBP", pl: "PLN", de: "EUR", fr: "EUR", it: "EUR", es: "EUR", nl: "EUR",
  at: "EUR", ie: "EUR", ca: "CAD", au: "AUD", cz: "CZK", ro: "RON", md: "MDL",
}

/** Which store market Discover searches (country, result language, currency for prices and filters). */
export function shoppingMarket(): ShoppingMarket {
  const country = (process.env.SHOPPING_COUNTRY || "ua").toLowerCase().trim()
  const language = (process.env.SHOPPING_LANGUAGE || (country === "ua" ? "uk" : "en")).toLowerCase().trim()
  const currency = (process.env.SHOPPING_CURRENCY || COUNTRY_CURRENCY[country] || "USD").toUpperCase().trim()
  return { country, language, currency }
}

export class ShoppingError extends Error {
  constructor(message: string, public status = 502) {
    super(message)
  }
}

const CURRENCY_SYMBOLS: [RegExp, string][] = [
  [/US\$|\$/, "USD"],
  [/€/, "EUR"],
  [/£/, "GBP"],
  [/₴|грн|UAH/i, "UAH"],
  [/zł|PLN/i, "PLN"],
  [/₽|руб/i, "RUB"],
  [/CA\$/, "CAD"],
  [/A\$/, "AUD"],
]

function currencyOf(text: string | null | undefined): string | null {
  if (!text) return null
  for (const [re, code] of CURRENCY_SYMBOLS) if (re.test(text)) return code
  return null
}

function httpUrl(v: unknown): string | null {
  if (typeof v !== "string") return null
  try {
    const u = new URL(v)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null
  } catch {
    return null
  }
}

function isGoogle(url: string) {
  return /^https?:\/\/([a-z0-9-]+\.)*google\.[a-z.]+\//i.test(url)
}

type ImmersiveStore = { name?: unknown; link?: unknown; price?: unknown; extracted_price?: unknown }

/** Pick the store offer for a product from a SerpAPI google_immersive_product response. Exported for testing. */
export function pickStoreOffer(json: unknown, preferredStore: string | null) {
  const pr = (json as { product_results?: { brand?: unknown; stores?: unknown } })?.product_results
  const stores = (Array.isArray(pr?.stores) ? pr.stores : []) as ImmersiveStore[]
  const usable = stores
    .map((s) => ({ name: typeof s.name === "string" ? s.name : null, url: httpUrl(s.link), price: s.price, extracted: s.extracted_price }))
    .filter((s): s is { name: string | null; url: string; price: unknown; extracted: unknown } => !!s.url && !isGoogle(s.url))
  const norm = (v: string | null) => (v ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
  const offer = usable.find((s) => preferredStore && norm(s.name) === norm(preferredStore)) ?? usable[0]
  return {
    offer: offer ?? null,
    brand: typeof pr?.brand === "string" && pr.brand.trim() ? pr.brand.trim() : null,
  }
}

/** Parse a SerpAPI google_shopping response into products. Exported for testing. */
export function parseSerpApiShopping(json: unknown): Product[] {
  const results = (json as { shopping_results?: unknown[] })?.shopping_results
  if (!Array.isArray(results)) return []
  const out: Product[] = []
  for (const r of results) {
    if (!r || typeof r !== "object") continue
    const o = r as Record<string, unknown>
    const direct = httpUrl(o.link)
    const url = direct ?? httpUrl(o.product_link)
    const title = typeof o.title === "string" ? o.title.trim() : ""
    if (!url || !title) continue
    const priceText = typeof o.price === "string" ? o.price : null
    const price = typeof o.extracted_price === "number" ? o.extracted_price : null
    out.push({
      id: String(o.product_id ?? o.position ?? url),
      title,
      brand: typeof o.brand === "string" ? o.brand : null,
      price,
      currency: currencyOf(priceText),
      priceText,
      store: typeof o.source === "string" ? o.source : null,
      url,
      linkKind: direct && !isGoogle(direct) ? "store" : "google",
      image: httpUrl(o.thumbnail) ?? httpUrl(o.serpapi_thumbnail),
      rating: typeof o.rating === "number" ? o.rating : null,
      reviews: typeof o.reviews === "number" ? o.reviews : null,
      detailsUrl: httpUrl(o.serpapi_immersive_product_api) ?? undefined,
    })
  }
  // de-duplicate by URL
  return Array.from(new Map(out.map((p) => [p.url, p])).values())
}

function serpApi(key: string): ShoppingProvider {
  return {
    name: "Google Shopping (SerpAPI)",
    async search({ query, minPrice, maxPrice }) {
      const params = new URLSearchParams({
        engine: "google_shopping",
        q: query,
        api_key: key,
        gl: shoppingMarket().country,
        hl: shoppingMarket().language,
      })
      if (minPrice || maxPrice) {
        const parts = ["mr:1", "price:1"]
        if (minPrice) parts.push(`ppr_min:${Math.floor(minPrice)}`)
        if (maxPrice) parts.push(`ppr_max:${Math.ceil(maxPrice)}`)
        params.set("tbs", parts.join(","))
      }
      let res: Response
      try {
        res = await fetch(`https://serpapi.com/search.json?${params}`, {
          signal: AbortSignal.timeout(20_000),
          cache: "no-store",
        })
      } catch {
        throw new ShoppingError("unreachable")
      }
      if (res.status === 401 || res.status === 403) throw new ShoppingError("badKey", 502)
      if (res.status === 429) throw new ShoppingError("rateLimit", 429)
      if (!res.ok) throw new ShoppingError(`status ${res.status}`)
      const json = await res.json().catch(() => null)
      if (json && typeof json === "object" && "error" in json) {
        const msg = String((json as { error: unknown }).error)
        // "Google hasn't returned any results" is an empty result, not a failure
        if (/no results|hasn't returned any results/i.test(msg)) return []
        throw new ShoppingError(msg)
      }
      return parseSerpApiShopping(json)
    },

    /**
     * Google Shopping's current layout links only to Google's product page. SerpAPI's product endpoint
     * lists the actual store offers; we take the offer from the store shown in the results.
     * Each lookup is one SerpAPI search, run in parallel; any failure keeps the Google link.
     */
    async resolveStoreLinks(products) {
      if (process.env.SHOPPING_DIRECT_LINKS === "false") return products
      return Promise.all(
        products.map(async (p) => {
          if (p.linkKind === "store" || !p.detailsUrl) return p
          try {
            const u = new URL(p.detailsUrl)
            if (u.hostname !== "serpapi.com") return p
            u.searchParams.set("api_key", key)
            const res = await fetch(u, { signal: AbortSignal.timeout(10_000), cache: "no-store" })
            if (!res.ok) return p
            const { offer, brand } = pickStoreOffer(await res.json(), p.store)
            if (!offer) return { ...p, brand: p.brand ?? brand }
            const hasPrice = typeof offer.extracted === "number"
            return {
              ...p,
              url: offer.url,
              linkKind: "store" as const,
              store: offer.name ?? p.store,
              brand: p.brand ?? brand,
              price: hasPrice ? (offer.extracted as number) : p.price,
              priceText: hasPrice && typeof offer.price === "string" ? offer.price : p.priceText,
            }
          } catch {
            return p
          }
        })
      )
    },
  }
}

export function getShoppingProvider(): ShoppingProvider | null {
  const provider = (process.env.SHOPPING_PROVIDER || "").toLowerCase().trim()
  const key = process.env.SHOPPING_API_KEY?.trim()
  if (!provider || !key) return null
  if (provider === "serpapi") return serpApi(key)
  return null
}

/** A plain link to run the same search on Google Shopping yourself (no product data is invented). */
export function shoppingSearchUrl(query: string) {
  const m = shoppingMarket()
  return `https://www.google.com/search?tbm=shop&gl=${m.country}&hl=${m.language}&q=${encodeURIComponent(query)}`
}
