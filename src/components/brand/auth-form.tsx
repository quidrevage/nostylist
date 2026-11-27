"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Loader2, MailCheck } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FieldLabel } from "./primitives"
import { useI18n } from "@/lib/i18n/client"
import type { TKey } from "@/lib/i18n/translator"

// Validation messages are dictionary keys, translated at render time.
const LoginSchema = z.object({
  email: z.string().trim().email("auth.errEmail"),
  password: z.string().min(6, "auth.errMin6"),
})
const SignupSchema = LoginSchema.extend({
  name: z.string().trim().max(60).optional(),
  password: z.string().min(8, "auth.errMin8"),
})
type FormValues = z.infer<typeof SignupSchema>

function authErrorKey(message: string): TKey {
  const m = message.toLowerCase()
  if (m.includes("invalid login")) return "auth.errInvalid"
  if (m.includes("email not confirmed")) return "auth.errNotConfirmed"
  if (m.includes("already registered")) return "auth.errExists"
  if (m.includes("rate limit")) return "auth.errRateLimit"
  if (m.includes("provider is not enabled")) return "auth.errGoogle"
  return "auth.errGeneric"
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter()
  const params = useSearchParams()
  const next = params.get("next") || "/"
  const [checkEmail, setCheckEmail] = useState<string | null>(null)
  const [googleLoading, setGoogleLoading] = useState(false)
  const supabase = createClient()
  const { t, locale } = useI18n()
  const friendlyAuthError = (message: string) => t(authErrorKey(message))

  const form = useForm<FormValues>({
    resolver: zodResolver(mode === "signup" ? SignupSchema : (LoginSchema as unknown as typeof SignupSchema)),
    defaultValues: { email: "", password: "", name: "" },
  })

  async function onSubmit(values: FormValues) {
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: values.email, password: values.password })
      if (error) return toast.error(friendlyAuthError(error.message))
      router.replace(next.startsWith("/") ? next : "/")
      router.refresh()
      return
    }
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        data: { display_name: values.name || undefined, language: locale },
      },
    })
    if (error) return toast.error(friendlyAuthError(error.message))
    if (data.session) {
      router.replace("/onboarding")
      router.refresh()
    } else {
      setCheckEmail(values.email)
    }
  }

  async function google() {
    setGoogleLoading(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    })
    if (error) {
      setGoogleLoading(false)
      toast.error(friendlyAuthError(error.message))
    }
  }

  if (checkEmail) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto size-10 text-muted-foreground" strokeWidth={1.2} />
        <h1 className="mt-6 font-display text-4xl">{t("auth.checkInbox")}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("auth.checkInboxBody", { email: checkEmail })}</p>
        <Button variant="outline" className="mt-8" onClick={() => setCheckEmail(null)}>
          {t("auth.useDifferent")}
        </Button>
      </div>
    )
  }

  const { errors, isSubmitting } = form.formState
  const googleEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true"

  return (
    <div>
      <h1 className="font-display text-5xl leading-none">{mode === "login" ? t("auth.welcomeBack") : t("auth.beginHere")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {mode === "login" ? t("auth.signInSub") : t("auth.signUpSub")}
      </p>

      <form onSubmit={form.handleSubmit(onSubmit)} className="mt-10 space-y-5" noValidate>
        {mode === "signup" && (
          <div>
            <FieldLabel htmlFor="name">{t("auth.nameOptional")}</FieldLabel>
            <Input id="name" autoComplete="given-name" {...form.register("name")} />
          </div>
        )}
        <div>
          <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
          {errors.email && <p className="mt-1.5 text-xs text-destructive">{t(errors.email.message as TKey)}</p>}
        </div>
        <div>
          <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
          <Input
            id="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-invalid={!!errors.password}
            {...form.register("password")}
          />
          {errors.password && <p className="mt-1.5 text-xs text-destructive">{t(errors.password.message as TKey)}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {mode === "login" ? t("auth.signIn") : t("auth.createAccount")}
        </Button>
      </form>

      {googleEnabled && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> {t("auth.or")} <span className="h-px flex-1 bg-border" />
          </div>
          <Button variant="outline" size="lg" className="w-full" onClick={google} disabled={googleLoading}>
            {googleLoading ? (
              <Loader2 className="animate-spin" />
            ) : (
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
              </svg>
            )}
            {t("auth.google")}
          </Button>
        </>
      )}

      <p className="mt-8 text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>
            {t("auth.newHere")}{" "}
            <Link href="/signup" className="text-foreground underline underline-offset-4">
              {t("auth.createLink")}
            </Link>
          </>
        ) : (
          <>
            {t("auth.haveAccount")}{" "}
            <Link href="/login" className="text-foreground underline underline-offset-4">
              {t("auth.signInLink")}
            </Link>
          </>
        )}
      </p>
    </div>
  )
}
