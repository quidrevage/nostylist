import { NextResponse } from "next/server"
import { z } from "zod"
import { chatReply } from "@/lib/ai/services"
import { authed, errorResponse, rateLimit, unauthorized } from "@/lib/ai/route-helpers"
import type { ChatMessage } from "@/lib/types"

export const maxDuration = 90

const Body = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(1500),
})

export async function POST(req: Request) {
  const ctx = await authed()
  if (!ctx) return unauthorized()
  try {
    const { sessionId: incoming, message } = Body.parse(await req.json())
    await rateLimit(ctx, "chat")

    let sessionId = incoming ?? null
    if (sessionId) {
      const { data } = await ctx.supabase.from("chat_sessions").select("id").eq("id", sessionId).maybeSingle()
      if (!data) sessionId = null
    }
    if (!sessionId) {
      const title = message.length > 48 ? message.slice(0, 45).trimEnd() + "…" : message
      const { data, error } = await ctx.supabase
        .from("chat_sessions")
        .insert({ user_id: ctx.user.id, title })
        .select("id")
        .single()
      if (error) throw error
      sessionId = data.id as string
    }

    const { data: historyRows } = await ctx.supabase
      .from("chat_messages")
      .select("role, content, metadata")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true })
      .limit(30)

    const { data: userMsg, error: insertErr } = await ctx.supabase
      .from("chat_messages")
      .insert({ session_id: sessionId, role: "user", content: message })
      .select("*")
      .single()
    if (insertErr) throw insertErr

    const history = (historyRows ?? []).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content as string,
      outfitItemIds: ((m.metadata as ChatMessage["metadata"])?.outfits ?? []).map((o) => o.itemIds),
    }))

    const { reply, outfits } = await chatReply(ctx.supabase, ctx.profile, history, message)

    const { data: assistantMsg, error: aErr } = await ctx.supabase
      .from("chat_messages")
      .insert({ session_id: sessionId, role: "assistant", content: reply, metadata: { outfits } })
      .select("*")
      .single()
    if (aErr) throw aErr
    await ctx.supabase.from("chat_sessions").update({ updated_at: new Date().toISOString() }).eq("id", sessionId)

    return NextResponse.json({ sessionId, userMessage: userMsg, assistantMessage: assistantMsg })
  } catch (err) {
    return errorResponse(err, ctx.profile?.language)
  }
}
