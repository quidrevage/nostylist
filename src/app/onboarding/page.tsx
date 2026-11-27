import { redirect } from "next/navigation"
import { requireUser } from "@/lib/supabase/server"
import { getProfile } from "@/lib/data/queries"
import { Onboarding } from "./onboarding"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("add.eyebrowWelcome") }
}

export default async function OnboardingPage() {
  const { supabase, user } = await requireUser()
  const profile = await getProfile(supabase, user.id)
  if (!profile) redirect("/login")
  return <Onboarding profile={profile} />
}
