"use client"

/**
 * Web Push — foundation only. Nothing in the app calls these yet, and no permission is ever
 * requested automatically. To enable reminders later:
 *   1. Generate VAPID keys (`npx web-push generate-vapid-keys`).
 *   2. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY (browser) and VAPID_PRIVATE_KEY (server only).
 *   3. Store subscriptions server-side (e.g. a `push_subscriptions` table with RLS by user_id)
 *      and send with the `web-push` package from a server route or scheduled job.
 *   4. Call `subscribeToPush()` only from an explicit user action (e.g. a Settings toggle).
 * The service worker (public/sw.js) already displays incoming pushes and opens their URL on click.
 */

export function isPushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Ask for permission and subscribe. Must be triggered by a user gesture. */
export async function subscribeToPush(): Promise<PushSubscription | null> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!key || !isPushSupported()) return null
  const permission = await Notification.requestPermission()
  if (permission !== "granted") return null
  const reg = await navigator.serviceWorker.ready
  return (
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }))
  )
}

export async function unsubscribeFromPush() {
  if (!isPushSupported()) return
  const reg = await navigator.serviceWorker.ready
  await (await reg.pushManager.getSubscription())?.unsubscribe()
}
