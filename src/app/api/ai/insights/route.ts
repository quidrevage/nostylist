import { NextResponse } from "next/server"
import { wardrobeInsights } from "@/lib/ai/services"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"
import { computeStats, statsAsFacts } from "@/lib/insights"
import { AIError } from "@/lib/ai/provider"
import type { WardrobeItem } from "@/lib/types"

export const maxDuration = 60

export async function POST() {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const { data } = await ctx.supabase.from("wardrobe_items").select("*").eq("status", "active")
    const stats = computeStats((data ?? []) as WardrobeItem[])
    if (stats.total < 3) {
      throw new AIError("insightsMin", "invalid", 422)
    }
    await rateLimit(ctx, "insights")
    const insights = await wardrobeInsights(ctx.profile, statsAsFacts(stats))
    return NextResponse.json({ insights })
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
