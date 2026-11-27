"use client"

import type { SupabaseClient } from "@supabase/supabase-js"
import { BUCKET, thumbPathFor } from "@/lib/images"
import type { ItemValues } from "@/components/brand/item-form"

export async function createWardrobeItem(
  supabase: SupabaseClient,
  values: ItemValues,
  image?: { full: Blob; thumb: Blob } | null
): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error("Not signed in")
  const id = crypto.randomUUID()
  let image_path: string | null = null
  if (image) {
    image_path = `${auth.user.id}/${id}.webp`
    const opts = { contentType: "image/webp", upsert: true, cacheControl: "31536000" }
    const [a, b] = await Promise.all([
      supabase.storage.from(BUCKET).upload(image_path, image.full, opts),
      supabase.storage.from(BUCKET).upload(thumbPathFor(image_path), image.thumb, opts),
    ])
    if (a.error || b.error) throw a.error ?? b.error
  }
  const { error } = await supabase.from("wardrobe_items").insert({ id, user_id: auth.user.id, image_path, ...values })
  if (error) {
    if (image_path) await supabase.storage.from(BUCKET).remove([image_path, thumbPathFor(image_path)])
    throw error
  }
  return id
}

export async function replaceItemImage(
  supabase: SupabaseClient,
  itemId: string,
  oldPath: string | null,
  image: { full: Blob; thumb: Blob }
) {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error("Not signed in")
  const path = `${auth.user.id}/${itemId}-${Date.now().toString(36)}.webp`
  const opts = { contentType: "image/webp", upsert: true, cacheControl: "31536000" }
  const [a, b] = await Promise.all([
    supabase.storage.from(BUCKET).upload(path, image.full, opts),
    supabase.storage.from(BUCKET).upload(thumbPathFor(path), image.thumb, opts),
  ])
  if (a.error || b.error) throw a.error ?? b.error
  const { error } = await supabase.from("wardrobe_items").update({ image_path: path }).eq("id", itemId)
  if (error) throw error
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath, thumbPathFor(oldPath)])
}

export async function deleteWardrobeItem(supabase: SupabaseClient, id: string, imagePath: string | null) {
  const { error } = await supabase.from("wardrobe_items").delete().eq("id", id)
  if (error) throw error
  if (imagePath) await supabase.storage.from(BUCKET).remove([imagePath, thumbPathFor(imagePath)])
}
