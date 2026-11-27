import { requireUser } from "@/lib/supabase/server"
import { getProfile } from "@/lib/data/queries"
import { SettingsView } from "./settings-view"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.settings") }
}

export default async function SettingsPage() {
  const { supabase, user } = await requireUser()
  const profile = await getProfile(supabase, user.id)
  const isEmailUser = user.app_metadata?.provider === "email"
  return <SettingsView profile={profile!} email={user.email ?? ""} canChangePassword={isEmailUser} />
}
