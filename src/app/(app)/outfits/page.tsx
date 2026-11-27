import { requireUser } from "@/lib/supabase/server"
import { getOutfits } from "@/lib/data/queries"
import type { Collection } from "@/lib/types"
import { OutfitsLibrary } from "./outfits-library"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.outfits") }
}

export default async function OutfitsPage(props: PageProps<"/outfits">) {
  const sp = await props.searchParams
  const { supabase } = await requireUser()
  const [outfits, collections, links] = await Promise.all([
    getOutfits(supabase),
    supabase.from("outfit_collections").select("*").order("created_at"),
    supabase.from("collection_outfits").select("collection_id, outfit_id"),
  ])
  return (
    <OutfitsLibrary
      outfits={outfits}
      collections={(collections.data ?? []) as Collection[]}
      links={(links.data ?? []) as { collection_id: string; outfit_id: string }[]}
      initialCollection={typeof sp.collection === "string" ? sp.collection : undefined}
    />
  )
}
