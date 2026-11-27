import { notFound } from "next/navigation"
import { requireUser } from "@/lib/supabase/server"
import { getOutfit, getWardrobe } from "@/lib/data/queries"
import type { CalendarEntry, Collection } from "@/lib/types"
import { OutfitDetail } from "./outfit-detail"

export default async function OutfitPage(props: PageProps<"/outfits/[id]">) {
  const { id } = await props.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase } = await requireUser()
  const [outfit, wardrobe, logs, plans, collections, links] = await Promise.all([
    getOutfit(supabase, id),
    getWardrobe(supabase),
    supabase.from("wear_logs").select("worn_on").eq("outfit_id", id).order("worn_on", { ascending: false }).limit(30),
    supabase.from("outfit_calendar").select("*").eq("outfit_id", id).order("scheduled_date", { ascending: false }).limit(30),
    supabase.from("outfit_collections").select("*").order("created_at"),
    supabase.from("collection_outfits").select("collection_id").eq("outfit_id", id),
  ])
  if (!outfit) notFound()
  return (
    <OutfitDetail
      key={outfit.updated_at}
      outfit={outfit}
      wardrobe={wardrobe}
      wearDates={(logs.data ?? []).map((l) => l.worn_on as string)}
      plans={(plans.data ?? []) as CalendarEntry[]}
      collections={(collections.data ?? []) as Collection[]}
      memberOf={(links.data ?? []).map((l) => l.collection_id as string)}
    />
  )
}
