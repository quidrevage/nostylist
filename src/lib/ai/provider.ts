import "server-only"
import type { z } from "zod"

/**
 * Provider abstraction. Switch providers with AI_PROVIDER:
 *  - "gemini"  → Google Generative Language API (native generateContent)
 *  - "openai"  → any OpenAI-compatible /chat/completions endpoint (OpenAI, OpenRouter, Together, local, …)
 */

export type AIPart = { type: "text"; text: string } | { type: "image"; mimeType: string; data: string }
export type AIMessage = { role: "user" | "assistant"; parts: AIPart[] }

export type GenerateOptions = {
  system: string
  messages: AIMessage[]
  json?: boolean
  temperature?: number
  maxOutputTokens?: number
}

export type AIErrorCode =
  | "notConfigured"
  | "badKey"
  | "unavailable"
  | "cannotProcess"
  | "blocked"
  | "invalidOutput"
  | "rateLimit"
  | "notEnough"
  | "noOutfit"
  | "itemGone"
  | "noAlternative"
  | "noSuitable"
  | "noBetter"
  | "insightsMin"
  | "notOutfit"
  | "searchFailed"

/** Error with a translatable code. `raw` carries an already-localised message (e.g. written by the model). */
export class AIError extends Error {
  constructor(
    public readonly code: AIErrorCode,
    public readonly kind: "config" | "unavailable" | "invalid" | "rate_limit" = "unavailable",
    public readonly status = 503,
    public readonly extra: { vars?: Record<string, string | number>; raw?: string } = {}
  ) {
    super(code)
  }
}

type ProviderConfig = {
  provider: "gemini" | "openai"
  apiKey: string
  models: string[]
  baseUrl: string
}

function getConfig(): ProviderConfig {
  const apiKey = process.env.AI_API_KEY
  if (!apiKey) {
    throw new AIError("notConfigured", "config")
  }
  const provider = (process.env.AI_PROVIDER ?? "gemini").toLowerCase() === "openai" ? "openai" : "gemini"
  const primary =
    process.env.AI_MODEL || (provider === "gemini" ? "gemini-3.5-flash-lite" : "gpt-4o-mini")
  const fallbacks = (process.env.AI_FALLBACK_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean)
  const baseUrl = (
    process.env.AI_BASE_URL ||
    (provider === "gemini" ? "https://generativelanguage.googleapis.com/v1beta" : "https://api.openai.com/v1")
  ).replace(/\/$/, "")
  return { provider, apiKey, models: [primary, ...fallbacks.filter((m) => m !== primary)], baseUrl }
}

const RETRYABLE = new Set([404, 408, 429, 500, 502, 503, 504])
const TIMEOUT_MS = 50_000
const FALLBACK_TRIGGER_MS = 30_000 // give up on a slow model sooner when another one is available

class RetryableError extends Error {}

async function callGemini(cfg: ProviderConfig, model: string, opts: GenerateOptions, timeoutMs: number): Promise<string> {
  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: opts.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: m.parts.map((p) =>
        p.type === "text" ? { text: p.text } : { inlineData: { mimeType: p.mimeType, data: p.data } }
      ),
    })),
    generationConfig: {
      temperature: opts.temperature ?? 0.7,
      maxOutputTokens: opts.maxOutputTokens ?? 8192,
      ...(opts.json ? { responseMimeType: "application/json" } : {}),
    },
  }
  const res = await fetch(`${cfg.baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    console.error(`[ai] gemini ${model} HTTP ${res.status}: ${detail.slice(0, 300)}`)
    if (RETRYABLE.has(res.status)) throw new RetryableError(`HTTP ${res.status}`)
    if (res.status === 401 || res.status === 403) throw new AIError("badKey", "config")
    throw new AIError("cannotProcess", "unavailable")
  }
  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
    promptFeedback?: { blockReason?: string }
  }
  if (json.promptFeedback?.blockReason) {
    throw new AIError("blocked", "invalid", 422)
  }
  const text = (json.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
  if (!text) throw new RetryableError("empty response")
  return text
}

async function callOpenAI(cfg: ProviderConfig, model: string, opts: GenerateOptions, timeoutMs: number): Promise<string> {
  const messages = [
    { role: "system", content: opts.system },
    ...opts.messages.map((m) => ({
      role: m.role,
      content: m.parts.map((p) =>
        p.type === "text"
          ? { type: "text", text: p.text }
          : { type: "image_url", image_url: { url: `data:${p.mimeType};base64,${p.data}` } }
      ),
    })),
  ]
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxOutputTokens ?? 8192,
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    console.error(`[ai] openai-compatible ${model} HTTP ${res.status}: ${detail.slice(0, 300)}`)
    if (RETRYABLE.has(res.status)) throw new RetryableError(`HTTP ${res.status}`)
    if (res.status === 401 || res.status === 403) throw new AIError("badKey", "config")
    throw new AIError("cannotProcess", "unavailable")
  }
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const text = json.choices?.[0]?.message?.content
  if (!text) throw new RetryableError("empty response")
  return text
}

/** Generate text, trying the primary model then each fallback on transient failures. */
export async function generateText(opts: GenerateOptions): Promise<string> {
  const cfg = getConfig()
  const call = cfg.provider === "gemini" ? callGemini : callOpenAI
  let lastError: unknown
  for (const [i, model] of cfg.models.entries()) {
    const timeoutMs = i < cfg.models.length - 1 ? FALLBACK_TRIGGER_MS : TIMEOUT_MS
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await call(cfg, model, opts, timeoutMs)
      } catch (err) {
        lastError = err
        if (err instanceof AIError) throw err
        const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")
        console.warn(`[ai] ${model} attempt ${attempt + 1} failed: ${err instanceof Error ? err.message : err}`)
        if (isTimeout) break // don't retry the same slow model
        if (attempt === 0) await new Promise((r) => setTimeout(r, 600))
      }
    }
  }
  console.error("[ai] all models failed", lastError)
  throw new AIError("unavailable", "unavailable")
}

function extractJson(text: string): unknown {
  const trimmed = text.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  const candidate = fenced ? fenced[1] : trimmed
  try {
    return JSON.parse(candidate)
  } catch {
    const start = candidate.search(/[[{]/)
    const end = Math.max(candidate.lastIndexOf("}"), candidate.lastIndexOf("]"))
    if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1))
    throw new Error("No JSON found")
  }
}

/** Generate structured JSON validated against a Zod schema, with one automatic repair attempt. */
export async function generateJSON<T extends z.ZodType>(
  schema: T,
  opts: GenerateOptions
): Promise<z.infer<T>> {
  const first = await generateText({ ...opts, json: true })
  let problem: string
  try {
    const parsed = schema.safeParse(extractJson(first))
    if (parsed.success) return parsed.data
    problem = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ")
  } catch {
    problem = "The response was not valid JSON."
  }

  console.warn("[ai] invalid structured output, attempting repair:", problem)
  const repaired = await generateText({
    ...opts,
    json: true,
    temperature: 0.2,
    messages: [
      ...opts.messages,
      { role: "assistant", parts: [{ type: "text", text: first.slice(0, 12000) }] },
      {
        role: "user",
        parts: [
          {
            type: "text",
            text: `Your previous response did not match the required JSON format (${problem}). Return ONLY corrected JSON that matches the format exactly.`,
          },
        ],
      },
    ],
  })
  try {
    const parsed = schema.safeParse(extractJson(repaired))
    if (parsed.success) return parsed.data
  } catch {
    /* fall through */
  }
  throw new AIError("invalidOutput", "invalid", 502)
}
