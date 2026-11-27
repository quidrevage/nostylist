import { notFound } from "next/navigation"
import { requireUser } from "@/lib/supabase/server"
import { getOutfitsContainingItem, getWardrobe } from "@/lib/data/queries"
import { ItemDetail } from "./item-detail"

export default async function ItemPage(props: PageProps<"/wardrobe/[id]">) {
  const { id } = await props.params
  const sp = await props.searchParams
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase } = await requireUser()
  const [wardrobe, outfits, logs] = await Promise.all([
    getWardrobe(supabase, { includeArchived: true }),
    getOutfitsContainingItem(supabase, id),
    supabase.from("wear_logs").select("worn_on").eq("wardrobe_item_id", id).order("worn_on", { ascending: false }).limit(20),
  ])
  const item = wardrobe.find((i) => i.id === id)
  if (!item) notFound()
  return (
    <ItemDetail
      key={item.updated_at}
      item={item}
      wardrobe={wardrobe.filter((i) => i.status === "active")}
      outfits={outfits}
      autoAdvice={sp.advice === "1"}
      itemWearDates={(logs.data ?? []).map((l) => l.worn_on as string)}
    />
  )
}
