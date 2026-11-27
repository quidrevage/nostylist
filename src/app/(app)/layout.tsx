import { redirect } from "next/navigation"
import { requireUser } from "@/lib/supabase/server"
import { getProfile } from "@/lib/data/queries"
import { AppShell } from "@/components/brand/app-shell"
import { I18nProvider } from "@/lib/i18n/client"
import { resolveLocale } from "@/lib/i18n/config"
import { LocaleCookieSync } from "@/components/brand/locale-cookie-sync"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser()
  const profile = await getProfile(supabase, user.id)
  if (!profile?.onboarded) redirect("/onboarding")
  const locale = resolveLocale(profile.language)
  return (
    <I18nProvider locale={locale}>
      <LocaleCookieSync locale={locale} />
      <AppShell displayName={profile.display_name || profile.email}>{children}</AppShell>
    </I18nProvider>
  )
}
