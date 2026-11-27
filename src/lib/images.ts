import type { SupabaseClient } from "@supabase/supabase-js"
import type { WardrobeItem, WardrobeItemView } from "./types"

export const BUCKET = "wardrobe"

export function thumbPathFor(path: string) {
  return path.replace(/\.webp$/, "_thumb.webp")
}

/** Attach short-lived signed URLs (full + thumbnail) to wardrobe items. Works with server or browser clients. */
export async function withImageUrls(
  supabase: SupabaseClient,
  items: WardrobeItem[],
  expiresIn = 60 * 60
): Promise<WardrobeItemView[]> {
  const paths = items.flatMap((i) => (i.image_path ? [i.image_path, thumbPathFor(i.image_path)] : []))
  const map = new Map<string, string>()
  if (paths.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, expiresIn)
    data?.forEach((d) => {
      if (d.path && d.signedUrl) map.set(d.path, d.signedUrl)
    })
  }
  return items.map((i) => {
    const full = i.image_path ? map.get(i.image_path) ?? null : null
    const thumb = i.image_path ? map.get(thumbPathFor(i.image_path)) ?? full : null
    return { ...i, image_url: full, thumb_url: thumb }
  })
}
