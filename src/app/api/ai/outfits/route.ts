import { NextResponse } from "next/server"
import { generateOutfits, GenerateParamsSchema } from "@/lib/ai/services"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"

export const maxDuration = 120

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const params = GenerateParamsSchema.parse(await req.json())
    await rateLimit(ctx, "outfits")
    const { outfits, weather } = await generateOutfits(ctx.supabase, ctx.profile, params)
    return NextResponse.json({ outfits, weather })
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
