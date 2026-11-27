import { NextResponse } from "next/server"
import { authed, unauthorized } from "@/lib/ai/route-helpers"
import { geocode } from "@/lib/weather"

export async function GET(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? ""
  if (q.length < 2 || q.length > 80) return NextResponse.json({ results: [] })
  return NextResponse.json({ results: await geocode(q) })
}
