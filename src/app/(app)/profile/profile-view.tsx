"use client"

import { useState } from "react"
import Link from "next/link"
import { MapPin, Pencil, Settings, Sparkles, Wand2 } from "lucide-react"
import type { Profile, WardrobeItemView } from "@/lib/types"
import { languageLabel } from "@/lib/constants"
import { capitalize, type TKey } from "@/lib/i18n/translator"
import type { DeterministicInsight, InsightId } from "@/lib/insights"
import { api, errorMessage } from "@/lib/client/api"
import { Button, buttonVariants } from "@/components/ui/button"
import { ColorDot, ItemImage, PageHeader, Weaving } from "@/components/brand/primitives"
import { PreferencesEditor } from "@/components/brand/preferences-editor"
import { useI18n } from "@/lib/i18n/client"

type Insight = { title: string; detail: string }

const INSIGHT_KEYS: Record<InsightId, [TKey, TKey]> = {
  neutral: ["insights.neutralTitle", "insights.neutralBody"],
  colour: ["insights.colourTitle", "insights.colourBody"],
  mix: ["insights.mixTitle", "insights.mixBody"],
  layers: ["insights.layersTitle", "insights.layersBody"],
  waiting: ["insights.waitingTitle", "insights.waitingBody"],
  fav: ["insights.favTitle", "insights.favBody"],
}

function Tags({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span key={t} className="rounded-full border border-border bg-background px-3 py-1 text-sm">
          {t}
        </span>
      ))}
    </div>
  )
}

export function ProfileView({
  profile,
  stats,
  insights,
  versatile,
}: {
  profile: Profile
  stats: {
    total: number
    byCategory: { id: string; label: string; count: number }[]
    topColors: { color: string; count: number }[]
    neutralShare: number
    neverWorn: number
  }
  insights: DeterministicInsight[]
  versatile: { item: WardrobeItemView; count: number }[]
}) {
  const { t, label } = useI18n()
  const [editing, setEditing] = useState(false)
  const [aiInsights, setAiInsights] = useState<Insight[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const max = Math.max(1, ...stats.byCategory.map((c) => c.count))

  async function deeper() {
    setLoading(true)
    setError(null)
    try {
      const { insights } = await api<{ insights: Insight[] }>("/api/ai/insights", {})
      setAiInsights(insights)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t("profile.eyebrow")}
        title={profile.display_name ? t("profile.titleNamed", { name: profile.display_name.split(" ")[0] }) : t("profile.title")}
        actions={
          <>
            <Button onClick={() => setEditing(true)}>
              <Pencil /> {t("profile.edit")}
            </Button>
            <Link href="/settings" className={buttonVariants({ variant: "outline", size: "icon" })} aria-label={t("nav.settings")}>
              <Settings />
            </Link>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-border bg-card p-6 lg:col-span-2">
          <div className="grid gap-8 sm:grid-cols-2">
            <div>
              <p className="eyebrow mb-3">{t("profile.styles")}</p>
              <Tags items={profile.style_preferences.map((s) => label("styles", s))} empty={t("profile.notSet")} />
            </div>
            <div>
              <p className="eyebrow mb-3">{t("profile.dressingFor")}</p>
              <Tags items={profile.preferred_occasions.map((s) => label("needs", s))} empty={t("profile.notSet")} />
            </div>
            <div>
              <p className="eyebrow mb-3">{t("profile.favColours")}</p>
              {profile.preferred_colors.length ? (
                <div className="flex flex-wrap gap-2">
                  {profile.preferred_colors.map((c) => (
                    <span key={c} className="flex items-center gap-1.5 text-sm">
                      <ColorDot color={c} /> {capitalize(label("colors", c))}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t("profile.notSet")}</p>
              )}
            </div>
            <div>
              <p className="eyebrow mb-3">{t("profile.rarely")}</p>
              {profile.avoided_colors.length ? (
                <div className="flex flex-wrap gap-2">
                  {profile.avoided_colors.map((c) => (
                    <span key={c} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <ColorDot color={c} /> {capitalize(label("colors", c))}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t("profile.notSet")}</p>
              )}
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 text-sm">
          <p className="eyebrow">{t("profile.details")}</p>
          <p className="flex items-center gap-2">
            <MapPin className="size-4 text-muted-foreground" /> {profile.city ?? t("profile.noCity")}
          </p>
          <p className="text-muted-foreground">{t("profile.language", { lang: languageLabel(profile.language) })}</p>
          <p className="text-muted-foreground">
            {t("profile.recs", {
              list:
                [
                  profile.ai_preferences?.preferRarelyWorn && t("profile.recRare"),
                  profile.ai_preferences?.suggestMissingPieces && t("profile.recMissing"),
                  profile.ai_preferences?.includeAccessories === false && t("profile.recNoAcc"),
                ]
                  .filter(Boolean)
                  .join(", ") || t("profile.recBalanced"),
            })}
          </p>
          <Link href="/settings" className="mt-auto text-sm underline underline-offset-4">
            {t("profile.adjust")}
          </Link>
        </section>
      </div>

      <section className="mt-14">
        <p className="eyebrow">{t("profile.fromWardrobe")}</p>
        <h2 className="mt-2 font-display text-4xl">{t("profile.insights")}</h2>

        {stats.total < 3 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("profile.addMore")}</p>
        ) : (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-6">
              <p className="eyebrow mb-4">{t("profile.composition", { n: stats.total })}</p>
              <ul className="space-y-3">
                {stats.byCategory.map((c) => (
                  <li key={c.id} className="grid grid-cols-[90px_1fr_28px] items-center gap-3 text-sm">
                    <span>{label("categories", c.id)}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(c.count / max) * 100}%` }} />
                    </span>
                    <span className="text-right text-muted-foreground tabular-nums">{c.count}</span>
                  </li>
                ))}
              </ul>
              {stats.topColors.length > 0 && (
                <>
                  <p className="eyebrow mt-8 mb-3">{t("profile.colourStory", { pct: Math.round(stats.neutralShare * 100) })}</p>
                  <div className="flex h-8 overflow-hidden rounded-lg ring-1 ring-border">
                    {stats.topColors.map((c) => (
                      <span key={c.color} title={`${label("colors", c.color)}: ${c.count}`} className="h-full" style={{ flex: c.count }}>
                        <ColorDot color={c.color} className="!h-full !w-full !rounded-none !ring-0" />
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {stats.topColors.map((c) => `${label("colors", c.color)} ${c.count}`).join(" · ")}
                  </p>
                </>
              )}
            </div>

            <div className="space-y-3">
              {insights.map((i) => {
                const vars = { ...i.vars }
                if (i.id === "colour") vars.color = label("colors", String(vars.color))
                if (i.id === "mix") {
                  vars.a = label("styles", String(vars.a))
                  vars.b = label("styles", String(vars.b))
                }
                const [titleKey, bodyKey] = INSIGHT_KEYS[i.id]
                return (
                  <div key={i.id} className="rounded-2xl border border-border bg-card p-5">
                    <p className="font-display text-xl">{t(titleKey)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{t(bodyKey, vars)}</p>
                  </div>
                )
              })}
              {versatile.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="font-display text-xl">{t("profile.versatile")}</p>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {versatile.map(({ item, count }) => (
                      <Link key={item.id} href={`/wardrobe/${item.id}`}>
                        <ItemImage src={item.thumb_url} alt={item.name} className="aspect-square rounded-lg" />
                        <p className="mt-1 truncate text-[11px] text-muted-foreground">{t("profile.inOutfits", { n: count })}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-primary p-6 text-primary-foreground lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-display text-2xl">{t("profile.askRead")}</p>
                  <p className="mt-1 text-sm text-primary-foreground/70">
                    {t("profile.askReadBody")}
                  </p>
                </div>
                <Button variant="secondary" onClick={deeper} disabled={loading}>
                  <Wand2 /> {aiInsights ? t("profile.refresh") : t("profile.getInsights")}
                </Button>
              </div>
              {loading && <Weaving className="mt-6 [&_span]:bg-primary-foreground [&_p]:text-primary-foreground/70" label={t("profile.reading")} />}
              {error && !loading && <p className="mt-4 text-sm text-primary-foreground/80">{error}</p>}
              {aiInsights && !loading && (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {aiInsights.map((i, idx) => (
                    <div key={idx} className="rounded-xl bg-primary-foreground/5 p-4">
                      <p className="flex items-center gap-2 font-medium">
                        <Sparkles className="size-3.5" /> {i.title}
                      </p>
                      <p className="mt-1 text-sm text-primary-foreground/75">{i.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <PreferencesEditor open={editing} onOpenChange={setEditing} profile={profile} />
    </>
  )
}
