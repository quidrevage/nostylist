import { NextResponse } from "next/server"
import { authed, unauthorized } from "@/lib/ai/route-helpers"

export async function GET() {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  const s = ctx.supabase
  const [items, outfits, outfitItems, calendar, collections, collectionOutfits, wearLogs] = await Promise.all([
    s.from("wardrobe_items").select("*"),
    s.from("outfits").select("*"),
    s.from("outfit_items").select("*"),
    s.from("outfit_calendar").select("*"),
    s.from("outfit_collections").select("*"),
    s.from("collection_outfits").select("*"),
    s.from("wear_logs").select("*"),
  ])
  const body = {
    exportedAt: new Date().toISOString(),
    profile: ctx.profile,
    wardrobeItems: items.data ?? [],
    outfits: outfits.data ?? [],
    outfitItems: outfitItems.data ?? [],
    calendar: calendar.data ?? [],
    collections: collections.data ?? [],
    collectionOutfits: collectionOutfits.data ?? [],
    wearLogs: wearLogs.data ?? [],
  }
  const date = new Date().toISOString().slice(0, 10)
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="nostylist-wardrobe-${date}.json"`,
    },
  })
}
