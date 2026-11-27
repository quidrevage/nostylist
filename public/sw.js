/* NOSTYLIST service worker
 *
 * What it caches (and only this):
 *   - the branded offline page and the static assets it needs,
 *   - hashed, immutable build assets under /_next/static/ (JS, CSS, fonts),
 *   - public app icons and the manifest.
 *
 * What it never touches:
 *   - HTML pages and React Server Component payloads (they contain the user's wardrobe and profile),
 *   - /api/* (AI, search, export) and /auth/* (sign-in callbacks),
 *   - any cross-origin request: Supabase auth/database/storage, signed wardrobe photo URLs,
 *     weather, online-store images. Those always go straight to the network.
 *
 * Bump VERSION whenever this file's caching rules change; old caches are removed on activate.
 */
const VERSION = "v1"
const STATIC_CACHE = `ns-static-${VERSION}`
const RUNTIME_CACHE = `ns-assets-${VERSION}`
const OFFLINE_URL = "/offline"
const PUBLIC_ASSETS = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
  "/icon.png",
  "/apple-icon.png",
]
const MAX_RUNTIME_ENTRIES = 200

// ---------------------------------------------------------------------------
// Install: cache the offline page plus everything it links to under /_next/static/
// ---------------------------------------------------------------------------
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE)
      const res = await fetch(new Request(OFFLINE_URL, { cache: "reload", credentials: "same-origin" }))
      if (!res.ok) throw new Error(`offline page responded ${res.status}`)
      const html = await res.clone().text()
      await cache.put(OFFLINE_URL, res)
      const assets = Array.from(new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || []))
      await Promise.allSettled([...PUBLIC_ASSETS, ...assets].map((url) => cache.add(new Request(url, { cache: "reload" }))))
    })()
  )
  // No skipWaiting here: an updated worker waits until the page asks (see "SKIP_WAITING"),
  // so a running session is never switched to new assets mid-use.
})

// ---------------------------------------------------------------------------
// Activate: drop caches from previous versions, enable navigation preload
// ---------------------------------------------------------------------------
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, RUNTIME_CACHE])
      const names = await caches.keys()
      await Promise.all(names.filter((n) => n.startsWith("ns-") && !keep.has(n)).map((n) => caches.delete(n)))
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
      await self.clients.claim()
    })()
  )
})

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting()
})

// ---------------------------------------------------------------------------
// Fetch routing
// ---------------------------------------------------------------------------
self.addEventListener("fetch", (event) => {
  const req = event.request
  if (req.method !== "GET") return

  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // Supabase, storage, weather, stores: untouched
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return

  if (req.mode === "navigate") {
    event.respondWith(navigate(event))
    return
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req))
    return
  }
  if (PUBLIC_ASSETS.includes(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req))
    return
  }
  // Everything else (RSC payloads, /_next/image, other files) goes to the network untouched.
})

/** Pages: always from the network (never cached). Offline → branded offline page. */
async function navigate(event) {
  try {
    const preloaded = await event.preloadResponse
    if (preloaded) return preloaded
    return await fetch(event.request)
  } catch {
    const cache = await caches.open(STATIC_CACHE)
    const offline = await cache.match(OFFLINE_URL)
    return (
      offline ||
      new Response("<h1>You are offline</h1><p>NOSTYLIST needs an internet connection.</p>", {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      })
    )
  }
}

/** Hashed build assets never change, so a cached copy is always correct. */
async function cacheFirst(req) {
  const cached = await caches.match(req)
  if (cached) return cached
  try {
    const res = await fetch(req)
    if (res.ok && res.type === "basic") {
      const cache = await caches.open(RUNTIME_CACHE)
      await cache.put(req, res.clone())
      trim(cache)
    }
    return res
  } catch {
    return new Response("", { status: 504, statusText: "Offline" })
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(STATIC_CACHE)
  const cached = await cache.match(req, { ignoreSearch: true })
  const network = fetch(req)
    .then((res) => {
      if (res.ok && res.type === "basic") cache.put(req, res.clone())
      return res
    })
    .catch(() => cached || new Response("", { status: 504, statusText: "Offline" }))
  return cached || network
}

async function trim(cache) {
  const keys = await cache.keys()
  if (keys.length <= MAX_RUNTIME_ENTRIES) return
  await Promise.all(keys.slice(0, keys.length - MAX_RUNTIME_ENTRIES).map((k) => cache.delete(k)))
}

// ---------------------------------------------------------------------------
// Push notifications — foundation only. Nothing subscribes or asks for permission yet;
// see src/lib/client/push.ts for the opt-in helper the app can call later.
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : "" }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "NOSTYLIST", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/maskable-192.png",
      tag: data.tag,
      data: { url: typeof data.url === "string" ? data.url : "/" },
    })
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || "/", self.location.origin)
  if (target.origin !== self.location.origin) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
      for (const w of windows) {
        if ("focus" in w) {
          await w.focus()
          if ("navigate" in w) await w.navigate(target.href)
          return
        }
      }
      await self.clients.openWindow(target.href)
    })()
  )
})
