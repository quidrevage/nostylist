import { CloudOff, ImageOff, Search, Sparkles, WifiOff } from "lucide-react"
import { Wordmark } from "@/components/brand/primitives"
import { getServerT } from "@/lib/i18n/server"
import { RetryButton } from "./retry"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("pwa.offlineTitle"), robots: { index: false } }
}

/**
 * Branded offline fallback. The service worker caches this page (and the assets it links to)
 * at install time and serves it for any page request that fails while offline.
 * It contains no user data.
 */
export default async function OfflinePage() {
  const { t } = await getServerT()
  const unavailable = [
    { icon: Sparkles, text: t("pwa.offlineAi") },
    { icon: Search, text: t("pwa.offlineSearch") },
    { icon: ImageOff, text: t("pwa.offlinePhotos") },
    { icon: CloudOff, text: t("pwa.offlineSync") },
  ]
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+2rem)] text-center">
      <Wordmark className="text-[2rem]" />
      <span className="mt-12 flex size-16 items-center justify-center rounded-full bg-canvas">
        <WifiOff className="size-7" strokeWidth={1.4} />
      </span>
      <h1 className="mt-6 font-display text-4xl leading-tight sm:text-5xl">{t("pwa.offlineTitle")}</h1>
      <p className="mt-3 max-w-sm text-sm text-muted-foreground">{t("pwa.offlineBody")}</p>
      <ul className="mt-8 w-full max-w-sm space-y-2 text-left text-sm">
        {unavailable.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
            {text}
          </li>
        ))}
      </ul>
      <p className="mt-6 max-w-sm text-xs text-muted-foreground">{t("pwa.offlinePrivacy")}</p>
      <div className="mt-8">
        <RetryButton />
      </div>
    </main>
  )
}
