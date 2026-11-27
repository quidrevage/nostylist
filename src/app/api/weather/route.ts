import { NextResponse } from "next/server"
import { authed, unauthorized } from "@/lib/ai/route-helpers"
import { weatherForProfile } from "@/lib/ai/services"

export async function GET() {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  if (!ctx.profile?.latitude) return NextResponse.json({ weather: null, reason: "no_location" })
  const weather = await weatherForProfile(ctx.profile)
  return NextResponse.json({ weather, reason: weather ? null : "unavailable" })
}
