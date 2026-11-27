import type { WardrobeItem } from "@/lib/types"
import { categoryLabel } from "@/lib/constants"

const NEUTRALS = new Set([
  "black", "charcoal", "gray", "light gray", "white", "ivory", "cream", "beige", "camel", "tan", "brown",
  "chocolate", "taupe", "navy", "denim", "khaki",
])

export type WardrobeStats = {
  total: number
  byCategory: { id: string; label: string; count: number }[]
  topColors: { color: string; count: number }[]
  neutralShare: number
  favoriteCount: number
  neverWorn: WardrobeItem[]
  mostWorn: WardrobeItem[]
  allSeason: WardrobeItem[]
  styleTags: { tag: string; count: number }[]
  mostUsedCategory: string | null
}

function countBy<T>(arr: T[], key: (t: T) => string | string[] | null | undefined) {
  const m = new Map<string, number>()
  for (const a of arr) {
    const k = key(a)
    const ks = Array.isArray(k) ? k : k ? [k] : []
    for (const x of ks) m.set(x, (m.get(x) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

export function computeStats(items: WardrobeItem[]): WardrobeStats {
  const active = items.filter((i) => i.status === "active")
  const byCategory = countBy(active, (i) => i.category).map(([id, count]) => ({ id, label: categoryLabel(id), count }))
  const topColors = countBy(active, (i) => i.primary_color).map(([color, count]) => ({ color, count }))
  const neutral = active.filter((i) => i.primary_color && NEUTRALS.has(i.primary_color)).length
  const wearByCat = countBy(
    active.flatMap((i) => Array(i.wear_count).fill(i.category) as string[]),
    (c) => c
  )
  return {
    total: active.length,
    byCategory,
    topColors: topColors.slice(0, 6),
    neutralShare: active.length ? neutral / active.length : 0,
    favoriteCount: active.filter((i) => i.is_favorite).length,
    neverWorn: active.filter((i) => i.wear_count === 0),
    mostWorn: [...active].filter((i) => i.wear_count > 0).sort((a, b) => b.wear_count - a.wear_count).slice(0, 5),
    allSeason: active.filter((i) => (i.season?.length ?? 0) >= 3),
    styleTags: countBy(active, (i) => i.style_tags).map(([tag, count]) => ({ tag, count })).slice(0, 6),
    mostUsedCategory: wearByCat[0]?.[0] ?? byCategory[0]?.id ?? null,
  }
}

export type InsightId = "neutral" | "colour" | "mix" | "layers" | "waiting" | "fav"
/** Raw values for an insight; colour/style values are untranslated enum values, translated at render time. */
export type DeterministicInsight = { id: InsightId; vars: Record<string, string | number> }

/** Insights derived strictly from the data; rendered with translations on the client. */
export function deterministicInsights(stats: WardrobeStats): DeterministicInsight[] {
  if (stats.total < 3) return []
  const out: DeterministicInsight[] = []
  const pct = Math.round(stats.neutralShare * 100)
  if (pct >= 60) {
    out.push({ id: "neutral", vars: { pct } })
  } else if (stats.topColors[0]) {
    out.push({ id: "colour", vars: { color: stats.topColors[0].color, n: stats.topColors[0].count, pct } })
  }
  if (stats.styleTags.length >= 2) {
    out.push({ id: "mix", vars: { a: stats.styleTags[0].tag, b: stats.styleTags[1].tag } })
  }
  const allSeasonOuter = stats.allSeason.filter((i) => i.category === "outerwear")
  if (allSeasonOuter.length >= 1) {
    out.push({
      id: "layers",
      vars: { n: allSeasonOuter.length, names: allSeasonOuter.slice(0, 2).map((i) => i.name).join(", ") },
    })
  }
  if (stats.neverWorn.length) {
    out.push({ id: "waiting", vars: { n: stats.neverWorn.length } })
  }
  if (stats.mostWorn[0] && stats.mostWorn[0].wear_count >= 2) {
    out.push({ id: "fav", vars: { name: stats.mostWorn[0].name, n: stats.mostWorn[0].wear_count } })
  }
  return out.slice(0, 4)
}

export function statsAsFacts(stats: WardrobeStats) {
  return [
    `Total active items: ${stats.total}`,
    `By category: ${stats.byCategory.map((c) => `${c.label} ${c.count}`).join(", ")}`,
    `Top colours: ${stats.topColors.map((c) => `${c.color} ${c.count}`).join(", ")}`,
    `Neutral share: ${Math.round(stats.neutralShare * 100)}%`,
    `Style tags: ${stats.styleTags.map((s) => `${s.tag} ${s.count}`).join(", ")}`,
    `Never worn: ${stats.neverWorn.length} (${stats.neverWorn.slice(0, 5).map((i) => i.name).join(", ")})`,
    `Most worn: ${stats.mostWorn.map((i) => `${i.name} ${i.wear_count}x`).join(", ") || "none yet"}`,
    `Pieces suited to 3+ seasons: ${stats.allSeason.length}`,
  ].join("\n")
}
