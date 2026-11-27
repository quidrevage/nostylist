"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Download, Loader2, LogOut, Pencil } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { AiPreferences, NotificationPrefs, Profile } from "@/lib/types"
import { LANGUAGES } from "@/lib/constants"
import { resolveLocale, setLocaleCookie } from "@/lib/i18n/config"
import { createTranslator } from "@/lib/i18n/translator"
import { BUCKET, thumbPathFor } from "@/lib/images"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { FieldLabel, NativeSelect, PageHeader } from "@/components/brand/primitives"
import { CitySearch, type CityValue } from "@/components/brand/city-search"
import { ConfirmDialog } from "@/components/brand/confirm-dialog"
import { PreferencesEditor } from "@/components/brand/preferences-editor"
import { useI18n } from "@/lib/i18n/client"
import { AppInstallCard } from "@/components/pwa/app-install-card"

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-b border-border py-10 first:pt-0 md:grid-cols-[260px_1fr]">
      <div>
        <h2 className="font-display text-2xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="max-w-xl space-y-5">{children}</div>
    </section>
  )
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex items-start justify-between gap-6 text-sm">
      <span>
        {label}
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={(v) => onChange(!!v)} />
    </label>
  )
}

export function SettingsView({ profile, email, canChangePassword }: { profile: Profile; email: string; canChangePassword: boolean }) {
  const router = useRouter()
  const supabase = createClient()
  const { t, label } = useI18n()
  const [name, setName] = useState(profile.display_name ?? "")
  const [savingName, setSavingName] = useState(false)
  const [city, setCity] = useState<CityValue>(
    profile.city && profile.latitude && profile.longitude
      ? { city: profile.city, latitude: profile.latitude, longitude: profile.longitude, timezone: profile.timezone }
      : null
  )
  const [ai, setAi] = useState<AiPreferences>(profile.ai_preferences ?? {})
  const [notif, setNotif] = useState<NotificationPrefs>(profile.notification_prefs ?? {})
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [savingPw, setSavingPw] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteText, setDeleteText] = useState("")
  const [signingOut, setSigningOut] = useState(false)

  async function update(values: Partial<Profile>, success?: string) {
    const { error } = await supabase.from("profiles").update(values).eq("id", profile.id)
    if (error) {
      toast.error(t("settings.saveError"))
      return false
    }
    toast.success(success ?? t("settings.saved"))
    router.refresh()
    return true
  }

  async function onCity(v: CityValue) {
    setCity(v)
    await update(
      { city: v?.city ?? null, latitude: v?.latitude ?? null, longitude: v?.longitude ?? null, timezone: v?.timezone ?? null },
      v ? t("settings.locationSet", { city: v.city }) : t("settings.locationCleared")
    )
  }

  async function onAi(patch: Partial<AiPreferences>) {
    const next = { ...ai, ...patch }
    setAi(next)
    if (!(await update({ ai_preferences: next }))) setAi(ai)
  }

  async function onNotif(patch: Partial<NotificationPrefs>) {
    const next = { ...notif, ...patch }
    setNotif(next)
    if (!(await update({ notification_prefs: next }))) setNotif(notif)
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) return void toast.error(t("settings.pwShort"))
    setSavingPw(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSavingPw(false)
    if (error) return void toast.error(t("settings.pwError"))
    setPassword("")
    toast.success(t("settings.pwUpdated"))
  }

  async function signOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
    router.replace("/login")
    router.refresh()
  }

  async function deleteAccount() {
    // 1. remove stored photos (storage objects aren't cascaded by the database)
    const { data: items } = await supabase.from("wardrobe_items").select("image_path")
    const paths = (items ?? []).flatMap((i) => (i.image_path ? [i.image_path, thumbPathFor(i.image_path)] : []))
    for (let i = 0; i < paths.length; i += 100) {
      await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100))
    }
    // 2. delete the auth user — all rows cascade
    const { error } = await supabase.rpc("delete_my_account")
    if (error) {
      toast.error(t("settings.deleteError"))
      return
    }
    await supabase.auth.signOut()
    toast.success(t("settings.deletedAccount"))
    router.replace("/signup")
    router.refresh()
  }

  return (
    <>
      <PageHeader eyebrow={t("settings.title")} title={t("settings.title")} />

      <Section title={t("settings.profile")}>
        <form
          className="flex items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            setSavingName(true)
            await update({ display_name: name.trim() || null }, t("settings.nameUpdated"))
            setSavingName(false)
          }}
        >
          <div className="flex-1">
            <FieldLabel htmlFor="s-name">{t("settings.displayName")}</FieldLabel>
            <Input id="s-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit" variant="outline" disabled={savingName || name === (profile.display_name ?? "")}>
            {savingName && <Loader2 className="animate-spin" />} {t("common.save")}
          </Button>
        </form>
        <div>
          <FieldLabel htmlFor="s-city">{t("settings.city")}</FieldLabel>
          <CitySearch id="s-city" value={city} onChange={onCity} />
          <p className="mt-1.5 text-xs text-muted-foreground">{t("settings.cityHint")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="s-lang">{t("settings.language")}</FieldLabel>
            <NativeSelect id="s-lang" defaultValue={profile.language} onChange={async (e) => {
                const lang = resolveLocale(e.target.value)
                setLocaleCookie(lang)
                // the toast is shown in the new language once the page re-renders
                if (await update({ language: lang }, createTranslator(lang).t("settings.languageUpdated"))) router.refresh()
              }}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <FieldLabel htmlFor="s-unit">{t("settings.temperature")}</FieldLabel>
            <NativeSelect
              id="s-unit"
              defaultValue={profile.temperature_unit}
              onChange={(e) => update({ temperature_unit: e.target.value as "C" | "F" }, t("settings.unitsUpdated"))}
            >
              <option value="C">{t("settings.celsius")}</option>
              <option value="F">{t("settings.fahrenheit")}</option>
            </NativeSelect>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t("settings.languageHint")}</p>
      </Section>

      <Section title={t("settings.styleColours")} description={t("settings.styleColoursDesc")}>
        <p className="text-sm text-muted-foreground">
          {[
            profile.style_preferences.slice(0, 4).map((s) => label("styles", s)).join(", "),
            profile.preferred_colors.length ? t("settings.favCount", { n: profile.preferred_colors.length }) : null,
          ]
            .filter(Boolean)
            .join(" · ") || t("settings.noPrefs")}
        </p>
        <Button variant="outline" onClick={() => setPrefsOpen(true)}>
          <Pencil /> {t("settings.editPrefs")}
        </Button>
      </Section>

      <Section title={t("settings.recs")} description={t("settings.recsDesc")}>
        <Toggle
          label={t("settings.rarelyWorn")}
          hint={t("settings.rarelyWornHint")}
          checked={!!ai.preferRarelyWorn}
          onChange={(v) => onAi({ preferRarelyWorn: v })}
        />
        <Toggle
          label={t("settings.accessories")}
          hint={t("settings.accessoriesHint")}
          checked={ai.includeAccessories !== false}
          onChange={(v) => onAi({ includeAccessories: v })}
        />
        <Toggle
          label={t("settings.missing")}
          hint={t("settings.missingHint")}
          checked={!!ai.suggestMissingPieces}
          onChange={(v) => onAi({ suggestMissingPieces: v })}
        />
      </Section>

      <Section title={t("settings.notifications")} description={t("settings.notificationsDesc")}>
        <Toggle
          label={t("settings.ootd")}
          hint={t("settings.ootdHint")}
          checked={ai.autoDailyOutfit !== false}
          onChange={(v) => onAi({ autoDailyOutfit: v })}
        />
        <Toggle
          label={t("settings.reminder")}
          hint={t("settings.reminderHint")}
          checked={notif.planTomorrowReminder !== false}
          onChange={(v) => onNotif({ planTomorrowReminder: v })}
        />
      </Section>

      <Section title={t("pwa.settingsTitle")} description={t("pwa.settingsDesc")}>
        <AppInstallCard />
      </Section>

      <Section title={t("settings.account")}>
        <div>
          <FieldLabel>{t("settings.email")}</FieldLabel>
          <p className="text-sm">{email}</p>
        </div>
        {canChangePassword && (
          <form onSubmit={changePassword} className="flex items-end gap-2">
            <div className="flex-1">
              <FieldLabel htmlFor="s-pw">{t("settings.newPassword")}</FieldLabel>
              <Input id="s-pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" variant="outline" disabled={savingPw || !password}>
              {savingPw && <Loader2 className="animate-spin" />} {t("settings.update")}
            </Button>
          </form>
        )}
        <Button variant="outline" onClick={signOut} disabled={signingOut}>
          {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />} {t("settings.signOut")}
        </Button>
      </Section>

      <Section title={t("settings.privacy")} description={t("settings.privacyDesc")}>
        <div>
          <a href="/api/export" download className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm hover:bg-muted">
            <Download className="size-4" /> {t("settings.export")}
          </a>
          <p className="mt-1.5 text-xs text-muted-foreground">{t("settings.exportHint")}</p>
        </div>
        <div className="rounded-xl border border-destructive/30 p-4">
          <p className="text-sm font-medium">{t("settings.deleteAccount")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("settings.deleteAccountBody")}</p>
          <Button variant="destructive" className="mt-3" onClick={() => setConfirmDelete(true)}>
            {t("settings.deleteMyAccount")}
          </Button>
        </div>
      </Section>

      <PreferencesEditor open={prefsOpen} onOpenChange={setPrefsOpen} profile={profile} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(o) => {
          setConfirmDelete(o)
          if (!o) setDeleteText("")
        }}
        title={t("settings.deleteTitle")}
        description={t("settings.deleteBody")}
        confirmLabel={t("settings.deleteForever")}
        onConfirm={async () => {
          if (deleteText !== "DELETE") {
            toast.error(t("settings.typeDelete"))
            throw new Error("not confirmed")
          }
          await deleteAccount()
        }}
      >
        <Input aria-label={t("settings.typeDelete")} value={deleteText} onChange={(e) => setDeleteText(e.target.value)} placeholder="DELETE" />
      </ConfirmDialog>
    </>
  )
}
