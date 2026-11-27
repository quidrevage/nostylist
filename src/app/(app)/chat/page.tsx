import { requireUser } from "@/lib/supabase/server"
import { getWardrobe } from "@/lib/data/queries"
import type { ChatMessage, ChatSession } from "@/lib/types"
import { ChatView } from "./chat-view"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.chat") }
}

export default async function ChatPage(props: PageProps<"/chat">) {
  const sp = await props.searchParams
  const { supabase } = await requireUser()
  const [wardrobe, sessionsRes] = await Promise.all([
    getWardrobe(supabase),
    supabase.from("chat_sessions").select("id, title, created_at, updated_at").order("updated_at", { ascending: false }).limit(50),
  ])
  const sessions = (sessionsRes.data ?? []) as ChatSession[]
  const requested = typeof sp.s === "string" ? sp.s : null
  const active = requested && sessions.some((s) => s.id === requested) ? requested : null
  let messages: ChatMessage[] = []
  if (active) {
    const { data } = await supabase.from("chat_messages").select("*").eq("session_id", active).order("created_at").limit(200)
    messages = (data ?? []) as ChatMessage[]
  }
  return <ChatView key={active ?? "new"} wardrobe={wardrobe} sessions={sessions} sessionId={active} initialMessages={messages} />
}
