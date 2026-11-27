import { requireUser } from "@/lib/supabase/server"
import { getOutfits, getProfile, getWardrobe } from "@/lib/data/queries"
import type { CalendarEntry } from "@/lib/types"
import { computeStats } from "@/lib/insights"
import { HomeView } from "./home-view"

function isoOffset(days: number) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
}

export default async function HomePage() {
  const { supabase, user } = await requireUser()
  const [profile, wardrobe, outfitCount, plans] = await Promise.all([
    getProfile(supabase, user.id),
    getWardrobe(supabase),
    supabase.from("outfits").select("id", { count: "exact", head: true }),
    // a window around "today" so the client can pick the user's local today/tomorrow
    supabase
      .from("outfit_calendar")
      .select("*")
      .gte("scheduled_date", isoOffset(-2))
      .lte("scheduled_date", isoOffset(3)),
  ])
  const planEntries = (plans.data ?? []) as CalendarEntry[]
  const plannedOutfits = await getOutfits(supabase, Array.from(new Set(planEntries.map((p) => p.outfit_id))))
  const stats = computeStats(wardrobe)

  return (
    <HomeView
      profile={profile!}
      wardrobe={wardrobe}
      outfitCount={outfitCount.count ?? 0}
      plans={planEntries}
      plannedOutfits={plannedOutfits}
      stats={{
        total: stats.total,
        mostUsedCategory: stats.mostUsedCategory,
        favorites: stats.favoriteCount,
      }}
    />
  )
}
