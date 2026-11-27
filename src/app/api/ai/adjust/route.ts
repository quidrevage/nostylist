import { NextResponse } from "next/server"
import { z } from "zod"
import { ADJUSTMENTS, adjustOutfit, DraftInputSchema, type AdjustmentKind } from "@/lib/ai/services"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"

export const maxDuration = 90

const Body = z.object({
  outfit: DraftInputSchema,
  kind: z.enum(Object.keys(ADJUSTMENTS) as [AdjustmentKind, ...AdjustmentKind[]]),
})

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const { outfit, kind } = Body.parse(await req.json())
    await rateLimit(ctx, "edit")
    const updated = await adjustOutfit(ctx.supabase, ctx.profile, outfit, kind)
    return NextResponse.json({ outfit: updated })
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
