"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { Profile } from "@/lib/types"
import { LANGUAGES, OUTFIT_NEEDS, STYLE_PREFERENCES } from "@/lib/constants"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ChipGroup, FieldLabel, NativeSelect, Wordmark } from "@/components/brand/primitives"
import { CitySearch, type CityValue } from "@/components/brand/city-search"
import { ColorPicker } from "@/components/brand/color-picker"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"
import { resolveLocale, setLocaleCookie } from "@/lib/i18n/config"

const STEPS = ["onboarding.stepAbout", "onboarding.stepStyle", "onboarding.stepDays", "onboarding.stepColors"] as const

export function Onboarding({ profile }: { profile: Profile }) {
  const router = useRouter()
  const supabase = createClient()
  const { t, label, locale } = useI18n()
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState(profile.display_name ?? "")
  const [language, setLanguage] = useState<string>(locale)
  const [city, setCity] = useState<CityValue>(
    profile.city && profile.latitude && profile.longitude
      ? { city: profile.city, latitude: profile.latitude, longitude: profile.longitude, timezone: profile.timezone }
      : null
  )
  const [styles, setStyles] = useState<string[]>(profile.style_preferences ?? [])
  const [otherStyle, setOtherStyle] = useState("")
  const [needs, setNeeds] = useState<string[]>(profile.preferred_occasions ?? [])
  const [favColors, setFavColors] = useState<string[]>(profile.preferred_colors ?? [])
  const [avoidColors, setAvoidColors] = useState<string[]>(profile.avoided_colors ?? [])

  async function finish() {
    setSaving(true)
    const allStyles = otherStyle.trim() ? [...styles, otherStyle.trim()] : styles
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: name.trim() || null,
        language,
        city: city?.city ?? null,
        latitude: city?.latitude ?? null,
        longitude: city?.longitude ?? null,
        timezone: city?.timezone ?? null,
        style_preferences: allStyles,
        preferred_occasions: needs,
        preferred_colors: favColors,
        avoided_colors: avoidColors,
        onboarded: true,
      })
      .eq("id", profile.id)
    setSaving(false)
    if (error) return toast.error(t("onboarding.saveError"))
    toast.success(t("onboarding.ready"))
    router.replace("/wardrobe/new?welcome=1")
    router.refresh()
  }

  const isLast = step === STEPS.length - 1

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 py-8 sm:py-12">
      <div className="flex items-center justify-between">
        <Wordmark className="text-2xl" />
        <button
          type="button"
          onClick={finish}
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          disabled={saving}
        >
          {t("onboarding.skip")}
        </button>
      </div>

      <div className="mt-10 flex gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <span key={s} className={cn("h-[3px] flex-1 rounded-full transition-colors", i <= step ? "bg-primary" : "bg-border")} />
        ))}
      </div>
      <p className="eyebrow mt-4">
        {t("onboarding.stepOf", { n: step + 1, total: STEPS.length, name: t(STEPS[step]) })}
      </p>

      <div key={step} className="mt-6 flex-1 animate-rise">
        {step === 0 && (
          <section>
            <h1 className="font-display text-5xl leading-[1.05]">{t("onboarding.aboutTitle")}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{t("onboarding.aboutSub")}</p>
            <div className="mt-10 space-y-6">
              <div>
                <FieldLabel htmlFor="name">{t("onboarding.nameLabel")}</FieldLabel>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("onboarding.namePh")} maxLength={60} />
              </div>
              <div>
                <FieldLabel htmlFor="city">{t("onboarding.cityLabel")}</FieldLabel>
                <CitySearch id="city" value={city} onChange={setCity} />
              </div>
              <div>
                <FieldLabel htmlFor="language">{t("onboarding.langLabel")}</FieldLabel>
                <NativeSelect id="language" value={language} onChange={(e) => {
                    setLanguage(e.target.value)
                    setLocaleCookie(resolveLocale(e.target.value))
                    router.refresh()
                  }}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </NativeSelect>
                <p className="mt-1.5 text-xs text-muted-foreground">{t("onboarding.langHint")}</p>
              </div>
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            <h1 className="font-display text-5xl leading-[1.05]">{t("onboarding.styleTitle")}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{t("onboarding.styleSub")}</p>
            <ChipGroup className="mt-10" multiple options={STYLE_PREFERENCES} value={styles} onChange={setStyles} renderLabel={(o) => label("styles", o)} />
            <div className="mt-6 max-w-sm">
              <FieldLabel htmlFor="other-style">{t("onboarding.other")}</FieldLabel>
              <Input id="other-style" value={otherStyle} onChange={(e) => setOtherStyle(e.target.value)} placeholder={t("onboarding.otherPh")} maxLength={40} />
            </div>
          </section>
        )}

        {step === 2 && (
          <section>
            <h1 className="font-display text-5xl leading-[1.05]">{t("onboarding.daysTitle")}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{t("onboarding.daysSub")}</p>
            <ChipGroup className="mt-10" multiple options={OUTFIT_NEEDS} value={needs} onChange={setNeeds} renderLabel={(o) => label("needs", o)} />
          </section>
        )}

        {step === 3 && (
          <section>
            <h1 className="font-display text-5xl leading-[1.05]">{t("onboarding.colorsTitle")}</h1>
            <div className="mt-10 space-y-10">
              <div>
                <FieldLabel>{t("onboarding.love")}</FieldLabel>
                <ColorPicker value={favColors} onChange={setFavColors} disabled={avoidColors} />
              </div>
              <div>
                <FieldLabel>{t("onboarding.rarely")}</FieldLabel>
                <ColorPicker value={avoidColors} onChange={setAvoidColors} disabled={favColors} />
              </div>
            </div>
          </section>
        )}
      </div>

      <div className="sticky bottom-0 mt-10 flex items-center justify-between gap-3 bg-background py-4">
        <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || saving}>
          <ArrowLeft /> {t("common.back")}
        </Button>
        {isLast ? (
          <Button size="lg" onClick={finish} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} {t("onboarding.start")}
          </Button>
        ) : (
          <Button size="lg" onClick={() => setStep((s) => s + 1)}>
            {t("common.continue")} <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  )
}
