import { NextResponse } from "next/server"
import { z } from "zod"
import { assessProducts, interpretShoppingRequest } from "@/lib/ai/virtual"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"
import { getShoppingProvider, ShoppingError, shoppingMarket, shoppingSearchUrl } from "@/lib/shopping"
import { AIError } from "@/lib/ai/provider"
import type { DiscoverProduct, DiscoverResponse } from "@/lib/types"

export const maxDuration = 60

const MAX_PRODUCTS = 12

const Body = z
  .object({
    query: z.string().trim().max(300).optional(),
    image: z
      .string()
      .max(4_000_000)
      .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
      .optional(),
    filters: z
      .object({
        category: z.enum(["tops", "bottoms", "outerwear", "shoes", "accessories"]).optional(),
        color: z.string().max(30).optional(),
        style: z.string().max(40).optional(),
        brand: z.string().max(60).optional(),
        minPrice: z.number().positive().max(100000).optional(),
        maxPrice: z.number().positive().max(100000).optional(),
      })
      .default({}),
  })
  .refine((b) => !!b.query || !!b.image, { message: "query or image required" })

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const body = Body.parse(await req.json())
    await rateLimit(ctx, "discover")
    const image = body.image
      ? { mimeType: body.image.slice(5, body.image.indexOf(";")), data: body.image.split(",")[1] }
      : undefined

    const intent = await interpretShoppingRequest(ctx.supabase, ctx.profile, { query: body.query, image, filters: body.filters }, shoppingMarket())
    const query = [body.filters.brand && !intent.searchQuery.toLowerCase().includes(body.filters.brand.toLowerCase()) ? body.filters.brand : null, intent.searchQuery]
      .filter(Boolean)
      .join(" ")
    const searchUrl = shoppingSearchUrl(query)

    const provider = getShoppingProvider()
    if (!provider) {
      return NextResponse.json({ configured: false, intent: { ...intent, searchQuery: query }, searchUrl } satisfies DiscoverResponse)
    }

    let found
    try {
      found = await provider.search({ query, minPrice: intent.minPrice, maxPrice: intent.maxPrice })
    } catch (err) {
      console.error("[discover] shopping provider failed", err instanceof ShoppingError ? err.message : err)
      throw new AIError(err instanceof ShoppingError && err.status === 429 ? "rateLimit" : "searchFailed", "unavailable", 502)
    }
    // Respect price bounds even when the provider ignores them (only for prices in the market currency).
    const products = found
      .filter((p) => p.price == null || (p.currency && p.currency !== intent.currency) || ((!intent.minPrice || p.price >= intent.minPrice) && (!intent.maxPrice || p.price <= intent.maxPrice)))
      .slice(0, MAX_PRODUCTS)

    // Stylist verdicts and direct store links are independent: fetch them in parallel.
    const [assessed, linked] = await Promise.all([
      assessProducts(ctx.supabase, ctx.profile, products, intent).catch((err) => {
        // Products are still real and useful without the stylist's verdict.
        console.error("[discover] fit assessment failed", err)
        return [] as Awaited<ReturnType<typeof assessProducts>>
      }),
      provider.resolveStoreLinks ? provider.resolveStoreLinks(products).catch(() => products) : Promise.resolve(products),
    ])
    // detailsUrl is a server-side handle; never send it to the browser.
    const out: DiscoverProduct[] = linked.map((p, i) => ({
      id: p.id,
      title: p.title,
      brand: p.brand ?? assessed[i]?.brand ?? null,
      price: p.price,
      currency: p.currency,
      priceText: p.priceText,
      store: p.store,
      url: p.url,
      linkKind: p.linkKind,
      image: p.image,
      rating: p.rating,
      reviews: p.reviews,
      fit: assessed[i]?.fit ?? null,
    }))
    return NextResponse.json({
      configured: true,
      provider: provider.name,
      intent: { ...intent, searchQuery: query },
      searchUrl,
      products: out,
    } satisfies DiscoverResponse)
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
