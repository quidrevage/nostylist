"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n/client"

/** Chrome/Edge/Samsung Internet install event (not in the DOM typings). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

type PwaState = {
  /** the browser offered its native install flow */
  canInstall: boolean
  /** iPhone/iPad Safari: install only via Share → Add to Home Screen */
  isIOS: boolean
  /** running as an installed app */
  isStandalone: boolean
  install: () => Promise<"accepted" | "dismissed" | "unavailable">
}

const PwaContext = createContext<PwaState>({
  canInstall: false,
  isIOS: false,
  isStandalone: false,
  install: async () => "unavailable",
})

export const usePwa = () => useContext(PwaContext)

function detectIOS() {
  const ua = navigator.userAgent
  const iDevice = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  return iDevice
}

function detectStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/**
 * Registers the service worker (production builds only, so dev HMR is never cached),
 * offers updates when a new version is waiting, and exposes the install state.
 */
export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n()
  const deferred = useRef<BeforeInstallPromptEvent | null>(null)
  const [canInstall, setCanInstall] = useState(false)
  const [env, setEnv] = useState({ isIOS: false, isStandalone: false })
  const tRef = useRef(t)
  useEffect(() => {
    tRef.current = t
  }, [t])

  // Environment + install events
  useEffect(() => {
    const sync = () => setEnv({ isIOS: detectIOS(), isStandalone: detectStandalone() })
    sync()
    const mq = window.matchMedia("(display-mode: standalone)")
    mq.addEventListener("change", sync)

    const onPrompt = (e: Event) => {
      e.preventDefault() // keep the native mini-infobar from appearing; we offer our own prompt
      deferred.current = e as BeforeInstallPromptEvent
      setCanInstall(true)
    }
    const onInstalled = () => {
      deferred.current = null
      setCanInstall(false)
      sync()
      toast.success(tRef.current("pwa.installedToast"))
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      mq.removeEventListener("change", sync)
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  // Service worker registration + update flow
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    const enabled = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW_IN_DEV === "true"
    if (!enabled) return

    let refreshing = false
    const onControllerChange = () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    }

    const offerUpdate = (worker: ServiceWorker) => {
      toast(tRef.current("pwa.updateReady"), {
        duration: Infinity,
        action: {
          label: tRef.current("pwa.reload"),
          onClick: () => {
            navigator.serviceWorker.addEventListener("controllerchange", onControllerChange)
            worker.postMessage({ type: "SKIP_WAITING" })
          },
        },
      })
    }

    let interval: ReturnType<typeof setInterval> | undefined
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        // A new version already downloaded and waiting (only when a previous version controls the page).
        if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting)
        reg.addEventListener("updatefound", () => {
          const sw = reg.installing
          sw?.addEventListener("statechange", () => {
            if (sw.state === "installed" && navigator.serviceWorker.controller) offerUpdate(sw)
          })
        })
        // Long-lived installed sessions: look for updates hourly.
        interval = setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
      })
      .catch((err) => console.warn("[pwa] service worker registration failed", err))

    return () => {
      if (interval) clearInterval(interval)
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange)
    }
  }, [])

  const install = useCallback(async () => {
    const e = deferred.current
    if (!e) return "unavailable" as const
    await e.prompt()
    const { outcome } = await e.userChoice
    deferred.current = null
    setCanInstall(false)
    return outcome
  }, [])

  const value = useMemo(
    () => ({ canInstall: canInstall && !env.isStandalone, isIOS: env.isIOS, isStandalone: env.isStandalone, install }),
    [canInstall, env, install]
  )
  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}
