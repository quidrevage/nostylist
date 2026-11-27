"use client"

import { createTranslator } from "@/lib/i18n/translator"
import { resolveLocale } from "@/lib/i18n/config"

/** Interface language of the current page (set on <html lang>). */
function tr() {
  return createTranslator(resolveLocale(typeof document !== "undefined" ? document.documentElement.lang : "en")).t
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

/** POST/GET JSON to our own API routes; throws ApiError with a user-friendly message. */
export async function api<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      ...init,
    })
  } catch {
    throw new ApiError(tr()("common.offline"), 0)
  }
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    /* ignore */
  }
  if (!res.ok) {
    const errField = json && typeof json === "object" && "error" in json ? (json as { error: unknown }).error : null
    const msg = typeof errField === "string" && errField ? errField : tr()("common.somethingWrong")
    throw new ApiError(msg, res.status)
  }
  return json as T
}

export function errorMessage(err: unknown) {
  if (err instanceof ApiError) return err.message
  // Supabase/unknown errors stay generic for users
  return tr()("common.somethingWrong")
}
