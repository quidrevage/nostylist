import { requireUser } from "@/lib/supabase/server"
import { getWardrobe } from "@/lib/data/queries"
import { WardrobeView } from "./wardrobe-view"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.wardrobe") }
}

export default async function WardrobePage() {
  const { supabase } = await requireUser()
  const items = await getWardrobe(supabase, { includeArchived: true })
  return <WardrobeView initialItems={items} />
}
