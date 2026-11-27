"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { Profile } from "@/lib/types"
import { OUTFIT_NEEDS, STYLE_PREFERENCES } from "@/lib/constants"
import { uniq } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ChipGroup, FieldLabel } from "./primitives"
import { ColorPicker } from "./color-picker"
import { useI18n } from "@/lib/i18n/client"

export function PreferencesEditor({
  open,
  onOpenChange,
  profile,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  profile: Profile
}) {
  const router = useRouter()
  const { t, label } = useI18n()
  const [styles, setStyles] = useState(profile.style_preferences)
  const [custom, setCustom] = useState("")
  const [needs, setNeeds] = useState(profile.preferred_occasions)
  const [fav, setFav] = useState(profile.preferred_colors)
  const [avoid, setAvoid] = useState(profile.avoided_colors)
  const [saving, setSaving] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (open) {
      setStyles(profile.style_preferences)
      setNeeds(profile.preferred_occasions)
      setFav(profile.preferred_colors)
      setAvoid(profile.avoided_colors)
      setCustom("")
    }
  }

  async function save() {
    setSaving(true)
    const { error } = await createClient()
      .from("profiles")
      .update({
        style_preferences: uniq(custom.trim() ? [...styles, custom.trim()] : styles),
        preferred_occasions: needs,
        preferred_colors: fav,
        avoided_colors: avoid,
      })
      .eq("id", profile.id)
    setSaving(false)
    if (error) return void toast.error(t("prefs.error"))
    toast.success(t("prefs.saved"))
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl font-normal">{t("prefs.title")}</SheetTitle>
        </SheetHeader>
        <div className="flex-1 space-y-8 overflow-y-auto px-4 pb-6">
          <div>
            <FieldLabel>{t("prefs.styles")}</FieldLabel>
            <ChipGroup size="sm" multiple options={uniq([...STYLE_PREFERENCES, ...styles])} value={styles} onChange={setStyles} renderLabel={(o) => label("styles", o)} />
            <Input className="mt-3" placeholder={t("prefs.addOwn")} maxLength={40} value={custom} onChange={(e) => setCustom(e.target.value)} aria-label={t("prefs.addOwn")} />
          </div>
          <div>
            <FieldLabel>{t("prefs.dressing")}</FieldLabel>
            <ChipGroup size="sm" multiple options={OUTFIT_NEEDS} value={needs} onChange={setNeeds} renderLabel={(o) => label("needs", o)} />
          </div>
          <div>
            <FieldLabel>{t("prefs.fav")}</FieldLabel>
            <ColorPicker size={26} value={fav} onChange={setFav} disabled={avoid} />
          </div>
          <div>
            <FieldLabel>{t("prefs.rarely")}</FieldLabel>
            <ColorPicker size={26} value={avoid} onChange={setAvoid} disabled={fav} />
          </div>
        </div>
        <SheetFooter className="border-t border-border">
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} {t("prefs.save")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
