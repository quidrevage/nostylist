import { addMonths } from "date-fns"
import { requireUser } from "@/lib/supabase/server"
import { getOutfits } from "@/lib/data/queries"
import type { CalendarEntry } from "@/lib/types"
import { toISODate } from "@/lib/utils"
import { CalendarView } from "./calendar-view"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.calendar") }
}

export default async function CalendarPage(props: PageProps<"/calendar">) {
  const sp = await props.searchParams
  const { supabase } = await requireUser()
  const now = new Date()
  const [entries, outfits] = await Promise.all([
    supabase
      .from("outfit_calendar")
      .select("*")
      .gte("scheduled_date", toISODate(addMonths(now, -12)))
      .lte("scheduled_date", toISODate(addMonths(now, 12)))
      .order("scheduled_date"),
    getOutfits(supabase),
  ])
  return (
    <CalendarView
      entries={(entries.data ?? []) as CalendarEntry[]}
      outfits={outfits}
      initialDate={typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined}
    />
  )
}
