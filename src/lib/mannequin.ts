import type { MannequinLayer, WardrobeItem } from "./types"

/** Mannequin coordinate system: viewBox 0 0 400 1000. */
export const STAGE_W = 400
export const STAGE_H = 1000

export type Slot = {
  /** box the garment is fitted into (contain, anchored at the top centre) */
  x: number
  y: number
  w: number
  h: number
  /** default stacking order */
  z: number
}

const SLOTS: Record<string, Slot> = {
  // tops
  "T-shirts": { x: 76, y: 166, w: 248, h: 310, z: 20 },
  "Polo shirts": { x: 78, y: 160, w: 244, h: 320, z: 20 },
  Shirts: { x: 66, y: 158, w: 268, h: 400, z: 21 },
  Sweaters: { x: 58, y: 162, w: 284, h: 420, z: 22 },
  Hoodies: { x: 56, y: 118, w: 288, h: 460, z: 22 },
  Sweatshirts: { x: 58, y: 162, w: 284, h: 420, z: 22 },
  "Other tops": { x: 76, y: 166, w: 248, h: 320, z: 20 },
  // bottoms
  Jeans: { x: 106, y: 468, w: 188, h: 450, z: 14 },
  Trousers: { x: 106, y: 468, w: 188, h: 450, z: 14 },
  "Cargo pants": { x: 100, y: 468, w: 200, h: 450, z: 14 },
  Sweatpants: { x: 102, y: 468, w: 196, h: 450, z: 14 },
  Shorts: { x: 104, y: 468, w: 192, h: 190, z: 14 },
  "Other bottoms": { x: 106, y: 468, w: 188, h: 450, z: 14 },
  // outerwear
  Jackets: { x: 50, y: 152, w: 300, h: 420, z: 30 },
  "Denim jackets": { x: 52, y: 152, w: 296, h: 400, z: 30 },
  "Puffer jackets": { x: 42, y: 140, w: 316, h: 430, z: 30 },
  Blazers: { x: 54, y: 154, w: 292, h: 430, z: 30 },
  Coats: { x: 46, y: 150, w: 308, h: 600, z: 31 },
  "Other outerwear": { x: 50, y: 152, w: 300, h: 440, z: 30 },
  // shoes
  Sneakers: { x: 118, y: 878, w: 164, h: 96, z: 10 },
  Boots: { x: 120, y: 834, w: 160, h: 140, z: 10 },
  Loafers: { x: 120, y: 888, w: 160, h: 86, z: 10 },
  "Formal shoes": { x: 120, y: 888, w: 160, h: 86, z: 10 },
  Sandals: { x: 122, y: 892, w: 156, h: 82, z: 10 },
  "Other shoes": { x: 118, y: 878, w: 164, h: 96, z: 10 },
  // accessories
  Hats: { x: 132, y: 0, w: 136, h: 92, z: 45 },
  Scarves: { x: 142, y: 128, w: 116, h: 200, z: 36 },
  Belts: { x: 126, y: 450, w: 148, h: 44, z: 25 },
  Bags: { x: 280, y: 440, w: 118, h: 170, z: 42 },
  Watches: { x: 70, y: 568, w: 44, h: 48, z: 38 },
  Jewelry: { x: 168, y: 150, w: 64, h: 90, z: 38 },
  "Other accessories": { x: 282, y: 450, w: 110, h: 150, z: 42 },
}

const CATEGORY_DEFAULT: Record<string, string> = {
  tops: "T-shirts",
  bottoms: "Trousers",
  outerwear: "Jackets",
  shoes: "Sneakers",
  accessories: "Other accessories",
}

export function slotFor(item: Pick<WardrobeItem, "category" | "subcategory">): Slot {
  return (item.subcategory && SLOTS[item.subcategory]) || SLOTS[CATEGORY_DEFAULT[item.category] ?? "Other tops"]
}

/** How many pieces of a kind may be worn at once (extra ones replace the oldest). */
function capacity(item: Pick<WardrobeItem, "category" | "subcategory">) {
  if (item.category === "tops") return 3
  if (item.category === "outerwear") return 2
  return 1
}

function sameKind(a: Pick<WardrobeItem, "category" | "subcategory">, b: Pick<WardrobeItem, "category" | "subcategory">) {
  if (a.category !== b.category) return false
  // accessories stack across kinds (a hat and a bag), but not two bags
  if (a.category === "accessories") return (a.subcategory ?? "") === (b.subcategory ?? "")
  return true
}

/**
 * Put an item on the mannequin. Returns the new layer list.
 * Replaces the oldest piece of the same kind when the body area is full
 * (one pair of shoes, one pair of trousers, up to three layered tops…).
 */
export function addLayer(
  layers: MannequinLayer[],
  item: Pick<WardrobeItem, "id" | "category" | "subcategory">,
  lookup: (id: string) => Pick<WardrobeItem, "category" | "subcategory"> | undefined
): MannequinLayer[] {
  if (layers.some((l) => l.itemId === item.id)) return layers
  let next = [...layers]
  const same = next.filter((l) => {
    const it = lookup(l.itemId)
    return it ? sameKind(it, item) : false
  })
  if (same.length >= capacity(item)) {
    const drop = same[0]
    next = next.filter((l) => l !== drop)
  }
  // Insert just above every layer that naturally sits at or below this body layer
  // (so a second top goes over the first, but stays under a jacket).
  const base = slotFor(item).z
  const under = next.filter((l) => {
    const it = lookup(l.itemId)
    return it ? slotFor(it).z <= base : true
  })
  const z = under.length ? Math.max(...under.map((l) => l.z)) + 0.5 : 0.5
  next.push({ itemId: item.id, dx: 0, dy: 0, scale: 1, z })
  return normalizeZ(next)
}

/** Re-number z as 1..n, preserving order. */
export function normalizeZ(layers: MannequinLayer[]): MannequinLayer[] {
  return [...layers]
    .sort((a, b) => a.z - b.z)
    .map((l, i) => ({ ...l, z: i + 1 }))
}

/** Move a layer one step up (+1) or down (-1) in the stack. */
export function moveLayer(layers: MannequinLayer[], itemId: string, dir: 1 | -1): MannequinLayer[] {
  const sorted = normalizeZ(layers)
  const i = sorted.findIndex((l) => l.itemId === itemId)
  const j = i + dir
  if (i < 0 || j < 0 || j >= sorted.length) return sorted
  const a = sorted[i]
  const b = sorted[j]
  sorted[i] = { ...a, z: b.z }
  sorted[j] = { ...b, z: a.z }
  return normalizeZ(sorted)
}

/** Lay out a list of items automatically (used when opening outfits saved without a layout). */
export function autoLayout(
  items: Pick<WardrobeItem, "id" | "category" | "subcategory">[]
): MannequinLayer[] {
  const byId = new Map(items.map((i) => [i.id, i]))
  // add in base-z order so layering defaults look natural
  const ordered = [...items].sort((a, b) => slotFor(a).z - slotFor(b).z)
  return ordered.reduce<MannequinLayer[]>((acc, it) => addLayer(acc, it, (id) => byId.get(id)), [])
}

/** Keep only well-formed layers for items that still exist. */
export function sanitizeLayout(raw: unknown, validIds: Set<string>): MannequinLayer[] | null {
  if (!Array.isArray(raw)) return null
  const clamp = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
  const out: MannequinLayer[] = []
  for (const r of raw) {
    if (!r || typeof r !== "object") continue
    const o = r as Record<string, unknown>
    if (typeof o.itemId !== "string" || !validIds.has(o.itemId) || out.some((l) => l.itemId === o.itemId)) continue
    out.push({
      itemId: o.itemId,
      dx: clamp(o.dx, -300, 300, 0),
      dy: clamp(o.dy, -600, 600, 0),
      scale: clamp(o.scale, 0.4, 2, 1),
      z: clamp(o.z, 0, 100, out.length + 1),
    })
  }
  return out.length ? normalizeZ(out) : null
}
