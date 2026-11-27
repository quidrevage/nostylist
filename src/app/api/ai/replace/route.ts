import { NextResponse } from "next/server"
import { z } from "zod"
import { DraftInputSchema, replaceOutfitItem } from "@/lib/ai/services"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"

export const maxDuration = 90

const Body = z.object({ outfit: DraftInputSchema, itemId: z.string().uuid() })

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const { outfit, itemId } = Body.parse(await req.json())
    await rateLimit(ctx, "edit")
    const updated = await replaceOutfitItem(ctx.supabase, ctx.profile, outfit, itemId)
    return NextResponse.json({ outfit: updated })
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
