import "server-only"
import { NextResponse } from "next/server"
import { ZodError } from "zod"
import { createClient } from "@/lib/supabase/server"
import { getProfile } from "@/lib/data/queries"
import { AIError } from "./provider"
import { createTranslator } from "@/lib/i18n/translator"
import { resolveLocale } from "@/lib/i18n/config"
import { getServerT } from "@/lib/i18n/server"

const LIMITS = {
  analyze: { perHour: 120 },
  outfits: { perHour: 60 },
  edit: { perHour: 120 },
  chat: { perHour: 80 },
  insights: { perHour: 20 },
  recreate: { perHour: 30 },
  discover: { perHour: 40 },
} as const

export async function authed() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null
  const profile = await getProfile(supabase, data.user.id)
  return { supabase, user: data.user, profile }
}

export type AuthedContext = NonNullable<Awaited<ReturnType<typeof authed>>>

/** Simple sliding-window rate limit backed by the ai_usage table. */
export async function rateLimit(ctx: AuthedContext, kind: keyof typeof LIMITS) {
  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await ctx.supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("kind", kind)
    .gte("created_at", since)
  if ((count ?? 0) >= LIMITS[kind].perHour) {
    throw new AIError("rateLimit", "rate_limit", 429)
  }
  await ctx.supabase.from("ai_usage").insert({ user_id: ctx.user.id, kind })
}

/** Translate an error for the user, in their profile language. */
export function errorResponse(err: unknown, language?: string | null) {
  const { t } = createTranslator(resolveLocale(language))
  if (err instanceof AIError) {
    const message = err.extra.raw || t(`errors.${err.code}`, err.extra.vars)
    return NextResponse.json({ error: message, kind: err.kind }, { status: err.status })
  }
  if (err instanceof ZodError) {
    return NextResponse.json({ error: t("errors.invalidRequest") }, { status: 400 })
  }
  console.error("[api] unexpected error", err)
  return NextResponse.json({ error: t("errors.generic") }, { status: 500 })
}

export async function unauthorized() {
  const { t } = await getServerT()
  return NextResponse.json({ error: t("errors.signIn") }, { status: 401 })
}
