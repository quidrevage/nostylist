import { NextResponse } from "next/server"
import { z } from "zod"
import { styleItemAdvice } from "@/lib/ai/services"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"

export const maxDuration = 90

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const { itemId } = z.object({ itemId: z.string().uuid() }).parse(await req.json())
    await rateLimit(ctx, "outfits")
    const advice = await styleItemAdvice(ctx.supabase, ctx.profile, itemId)
    return NextResponse.json(advice)
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
