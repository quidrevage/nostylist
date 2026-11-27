import { requireUser } from "@/lib/supabase/server"
import { getProfile, getWardrobe } from "@/lib/data/queries"
import { computeStats, deterministicInsights } from "@/lib/insights"
import { ProfileView } from "./profile-view"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.profile") }
}

export default async function ProfilePage() {
  const { supabase, user } = await requireUser()
  const [profile, wardrobe, outfitsRes] = await Promise.all([
    getProfile(supabase, user.id),
    getWardrobe(supabase),
    supabase.from("outfit_items").select("wardrobe_item_id"),
  ])
  const stats = computeStats(wardrobe)
  // how many saved outfits each item appears in — real data for "versatile pieces"
  const usage = new Map<string, number>()
  for (const r of outfitsRes.data ?? []) usage.set(r.wardrobe_item_id, (usage.get(r.wardrobe_item_id) ?? 0) + 1)
  const versatile = wardrobe
    .filter((i) => (usage.get(i.id) ?? 0) >= 2)
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0))
    .slice(0, 4)
    .map((i) => ({ item: i, count: usage.get(i.id)! }))

  return (
    <ProfileView
      profile={profile!}
      stats={{
        total: stats.total,
        byCategory: stats.byCategory,
        topColors: stats.topColors,
        neutralShare: stats.neutralShare,
        neverWorn: stats.neverWorn.length,
      }}
      insights={deterministicInsights(stats)}
      versatile={versatile}
    />
  )
}
