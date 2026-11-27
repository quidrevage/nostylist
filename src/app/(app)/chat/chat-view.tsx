"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatDistanceToNow, parseISO } from "date-fns"
import { ArrowUp, History, MessageCirclePlus, Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { ChatMessage, ChatSession, WardrobeItemView } from "@/lib/types"
import { api, errorMessage } from "@/lib/client/api"
import { useSaveDraft } from "@/lib/client/use-save-draft"
import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DraftOutfitCard } from "@/components/brand/draft-outfit"
import { ConfirmDialog } from "@/components/brand/confirm-dialog"
import { useI18n } from "@/lib/i18n/client"

function TypingDots() {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-1 px-1 py-2" role="status" aria-label={t("chat.typing")}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </div>
  )
}

export function ChatView({
  wardrobe,
  sessions,
  sessionId: initialSessionId,
  initialMessages,
}: {
  wardrobe: WardrobeItemView[]
  sessions: ChatSession[]
  sessionId: string | null
  initialMessages: ChatMessage[]
}) {
  const router = useRouter()
  const supabase = createClient()
  const { t, list, dateLocale } = useI18n()
  const [sessionId, setSessionId] = useState(initialSessionId)
  const [messages, setMessages] = useState(initialMessages)
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [deleting, setDeleting] = useState<ChatSession | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const itemsById = useMemo(() => new Map(wardrobe.map((i) => [i.id, i])), [wardrobe])
  const { save, savingKey, savedIds } = useSaveDraft(itemsById, "chat")

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages.length, sending])

  async function send(text: string) {
    const message = text.trim()
    if (!message || sending) return
    setInput("")
    setSending(true)
    const temp: ChatMessage = {
      id: `temp-${Date.now()}`,
      session_id: sessionId ?? "",
      role: "user",
      content: message,
      metadata: {},
      created_at: new Date().toISOString(),
    }
    setMessages((m) => [...m, temp])
    try {
      const res = await api<{ sessionId: string; userMessage: ChatMessage; assistantMessage: ChatMessage }>("/api/ai/chat", {
        sessionId,
        message,
      })
      setMessages((m) => [...m.filter((x) => x.id !== temp.id), res.userMessage, res.assistantMessage])
      if (!sessionId) {
        setSessionId(res.sessionId)
        window.history.replaceState(null, "", `/chat?s=${res.sessionId}`)
        router.refresh()
      }
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          id: `err-${Date.now()}`,
          session_id: sessionId ?? "",
          role: "assistant",
          content: errorMessage(err),
          metadata: { error: true },
          created_at: new Date().toISOString(),
        },
      ])
    } finally {
      setSending(false)
      textarea.current?.focus()
    }
  }

  async function deleteSession() {
    if (!deleting) return
    const { error } = await supabase.from("chat_sessions").delete().eq("id", deleting.id)
    if (error) return void toast.error(t("chat.deleteError"))
    toast.success(t("chat.deleted"))
    if (deleting.id === sessionId) router.push("/chat")
    router.refresh()
  }

  const empty = messages.length === 0

  return (
    <div className="flex min-h-[calc(100dvh-14rem)] flex-col lg:min-h-[calc(100dvh-7rem)]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">{t("chat.eyebrow")}</p>
          <h1 className="mt-1 font-display text-4xl">
            {sessions.find((s) => s.id === sessionId)?.title ?? t("chat.defaultTitle")}
          </h1>
        </div>
        <div className="flex shrink-0 gap-2">
          {sessions.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={t("chat.past")} />}>
                <History />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                {sessions.slice(0, 20).map((s) => (
                  <DropdownMenuItem key={s.id} onClick={() => router.push(`/chat?s=${s.id}`)} className="flex-col items-start gap-0">
                    <span className={cn("w-full truncate", s.id === sessionId && "font-medium")}>{s.title}</span>
                    <span className="text-xs text-muted-foreground">{formatDistanceToNow(parseISO(s.updated_at), { addSuffix: true, locale: dateLocale })}</span>
                  </DropdownMenuItem>
                ))}
                {sessionId && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(sessions.find((s) => s.id === sessionId) ?? null)}>
                      <Trash2 /> {t("chat.deleteConversation")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!empty && (
            <Link href="/chat" className={buttonVariants({ variant: "outline" })}>
              <MessageCirclePlus /> <span className="hidden sm:inline">{t("chat.newChat")}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-6 pb-6" aria-live="polite">
        {empty && (
          <div className="flex flex-col items-center py-10 text-center sm:py-16">
            <p className="max-w-md font-display text-3xl leading-tight sm:text-4xl">
              {t("chat.emptyTitle")}
            </p>
            <p className="mt-3 max-w-md text-sm text-muted-foreground">
              {t("chat.emptyBody", { n: wardrobe.length })}
            </p>
            {!wardrobe.length && (
              <Link href="/wardrobe/new" className={buttonVariants({ variant: "outline", className: "mt-4" })}>
                {t("chat.addFirst")}
              </Link>
            )}
            <div className="mt-8 flex max-w-2xl flex-wrap justify-center gap-2">
              {list("chat.suggestions").map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={cn("flex animate-rise flex-col", m.role === "user" ? "items-end" : "items-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line sm:max-w-[70%]",
                m.role === "user"
                  ? "rounded-br-md bg-primary text-primary-foreground"
                  : m.metadata?.error
                    ? "rounded-bl-md border border-destructive/30 bg-card text-muted-foreground"
                    : "rounded-bl-md bg-card"
              )}
            >
              {m.content}
            </div>
            {m.role === "assistant" && (m.metadata?.outfits?.length ?? 0) > 0 && (
              <div className="mt-3 grid w-full gap-4 xl:grid-cols-2">
                {m.metadata.outfits!
                  .filter((o) => o.itemIds.every((id) => itemsById.has(id)))
                  .map((o) => {
                    const savedId = savedIds[o.key]
                    return (
                      <DraftOutfitCard
                        key={o.key}
                        compact
                        draft={{ ...o, savedId }}
                        itemsById={itemsById}
                        onSave={() => save(o)}
                        saving={savingKey === o.key}
                        footer={
                          savedId ? (
                            <Link href={`/outfits/${savedId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                              {t("chat.openOutfit")}
                            </Link>
                          ) : null
                        }
                      />
                    )
                  })}
              </div>
            )}
          </div>
        ))}
        {sending && (
          <div className="flex items-start">
            <div className="rounded-2xl rounded-bl-md bg-card px-4 py-1">
              <TypingDots />
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
        className="sticky bottom-20 z-10 flex items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.15)] lg:bottom-6"
      >
        <label htmlFor="chat-input" className="sr-only">
          {t("chat.inputLabel")}
        </label>
        <textarea
          id="chat-input"
          ref={textarea}
          rows={1}
          maxLength={1500}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              send(input)
            }
          }}
          placeholder={t("chat.placeholder")}
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm outline-none field-sizing-content placeholder:text-muted-foreground"
        />
        <Button type="submit" size="icon" disabled={!input.trim() || sending} aria-label={t("chat.send")}>
          <ArrowUp />
        </Button>
      </form>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("chat.deleteTitle")}
        description={t("chat.deleteBody")}
        onConfirm={deleteSession}
      />
    </div>
  )
}
