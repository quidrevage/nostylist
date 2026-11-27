import type { ComponentMatch, LookComponent, MatchQuality } from "./types"

const QUALITY_WEIGHT: Record<MatchQuality, number> = { exact: 1, close: 0.75, alternative: 0.45, missing: 0 }

/**
 * How closely a recreated look matches the reference, 0–100.
 * Each component counts by how well it was matched; accessories count half as much as garments.
 */
export function lookSimilarity(components: LookComponent[], matches: ComponentMatch[]) {
  let total = 0
  let got = 0
  for (const c of components) {
    const w = c.category === "accessories" ? 0.5 : 1
    const m = matches.find((x) => x.componentId === c.id)
    total += w
    got += w * (m?.itemId ? QUALITY_WEIGHT[m.quality] : 0)
  }
  return total ? Math.round((got / total) * 100) : 0
}

export function similarityBand(score: number): "high" | "medium" | "low" {
  return score >= 75 ? "high" : score >= 50 ? "medium" : "low"
}
