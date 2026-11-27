import { NextResponse } from "next/server"
import { z } from "zod"
import { recreateLook } from "@/lib/ai/virtual"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"

export const maxDuration = 60

const Body = z.object({
  image: z
    .string()
    .max(4_000_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
})

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const { image } = Body.parse(await req.json())
    await rateLimit(ctx, "recreate")
    const [meta, data] = image.split(",")
    const mimeType = meta.slice(5, meta.indexOf(";"))
    const result = await recreateLook(ctx.supabase, ctx.profile, { mimeType, data })
    return NextResponse.json(result)
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
