import { requireUser } from "@/lib/supabase/server"
import { getProfile, getWardrobe } from "@/lib/data/queries"
import { Studio } from "./studio"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.studio") }
}

export default async function StudioPage(props: PageProps<"/studio">) {
  const sp = await props.searchParams
  const { supabase, user } = await requireUser()
  const [wardrobe, profile] = await Promise.all([getWardrobe(supabase), getProfile(supabase, user.id)])
  const anchor = typeof sp.anchor === "string" ? sp.anchor : undefined
  const similar = typeof sp.similar === "string" ? sp.similar : undefined
  const occasion = typeof sp.occasion === "string" ? sp.occasion : undefined
  return (
    <Studio
      wardrobe={wardrobe}
      profile={profile!}
      initialAnchor={anchor && wardrobe.some((i) => i.id === anchor) ? anchor : undefined}
      similarTo={similar}
      initialOccasion={occasion}
    />
  )
}
