"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import type { OutfitDraft, OutfitSource, WardrobeItemView } from "@/lib/types"
import { saveOutfitDraft } from "./outfits"
import { useI18n } from "@/lib/i18n/client"

/** Shared "save this AI outfit" behaviour with toast + saved-state bookkeeping. */
export function useSaveDraft(itemsById: Map<string, WardrobeItemView>, source: OutfitSource = "ai") {
  const router = useRouter()
  const { t } = useI18n()
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [savedIds, setSavedIds] = useState<Record<string, string>>({})

  async function save(draft: OutfitDraft) {
    setSavingKey(draft.key)
    try {
      const id = await saveOutfitDraft(createClient(), draft, itemsById, source)
      setSavedIds((s) => ({ ...s, [draft.key]: id }))
      toast.success(t("outfit.savedToast"), {
        action: { label: t("common.view"), onClick: () => router.push(`/outfits/${id}`) },
      })
      return id
    } catch {
      toast.error(t("outfit.saveError"))
      return null
    } finally {
      setSavingKey(null)
    }
  }

  return { save, savingKey, savedIds }
}
