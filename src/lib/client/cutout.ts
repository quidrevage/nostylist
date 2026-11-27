"use client"

/**
 * Client-side garment cut-out for the virtual mannequin.
 *
 * Wardrobe photos are product-style shots (usually on a plain light background, flattened to
 * white on upload). We flood-fill the background from the image border, feather the edge,
 * and crop to the garment's bounding box so every garment is positioned by its real extents
 * rather than by the photo's padding. When the background is too busy to separate, we fall
 * back to a soft-edged vignette so the piece still reads as a garment, not a rectangle.
 */

export type Cutout = {
  src: string
  /** aspect ratio (width / height) of the cropped garment */
  aspect: number
  /** true when the background was removed cleanly */
  clean: boolean
}

const cache = new Map<string, Promise<Cutout>>()
const MAX_SIDE = 720

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.decoding = "async"
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("image load failed"))
    img.src = url
  })
}

function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] ?? 255
}

function cutoutFromImage(img: HTMLImageElement): Cutout {
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  const image = ctx.getImageData(0, 0, w, h)
  const d = image.data

  // Estimate background colour from the border.
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []
  const sample = (x: number, y: number) => {
    const i = (y * w + x) * 4
    rs.push(d[i])
    gs.push(d[i + 1])
    bs.push(d[i + 2])
  }
  const step = Math.max(1, Math.floor(Math.min(w, h) / 120))
  for (let x = 0; x < w; x += step) {
    sample(x, 0)
    sample(x, h - 1)
  }
  for (let y = 0; y < h; y += step) {
    sample(0, y)
    sample(w - 1, y)
  }
  const br = median(rs)
  const bg = median(gs)
  const bb = median(bs)

  const dist = (i: number) => {
    const dr = d[i] - br
    const dg = d[i + 1] - bg
    const db = d[i + 2] - bb
    return Math.sqrt(dr * dr + dg * dg + db * db)
  }

  const T = 34 // hard background threshold
  const F = 34 // feather band above the threshold
  const n = w * h
  const isBg = new Uint8Array(n)
  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  const push = (p: number) => {
    if (isBg[p]) return
    if (dist(p * 4) < T) {
      isBg[p] = 1
      queue[tail++] = p
    }
  }
  for (let x = 0; x < w; x++) {
    push(x)
    push((h - 1) * w + x)
  }
  for (let y = 0; y < h; y++) {
    push(y * w)
    push(y * w + w - 1)
  }
  while (head < tail) {
    const p = queue[head++]
    const x = p % w
    const y = (p - x) / w
    if (x > 0) push(p - 1)
    if (x < w - 1) push(p + 1)
    if (y > 0) push(p - w)
    if (y < h - 1) push(p + w)
  }

  const removed = tail / n
  const clean = removed > 0.1 && removed < 0.96

  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1

  if (clean) {
    for (let p = 0; p < n; p++) {
      const i = p * 4
      if (isBg[p]) {
        d[i + 3] = 0
        continue
      }
      // Feather pixels touching the background that are still close to its colour.
      const x = p % w
      const nearBg =
        (x > 0 && isBg[p - 1]) || (x < w - 1 && isBg[p + 1]) || (p - w >= 0 && isBg[p - w]) || (p + w < n && isBg[p + w])
      if (nearBg) {
        const k = Math.min(1, Math.max(0, (dist(i) - T) / F))
        d[i + 3] = Math.round(d[i + 3] * (0.25 + 0.75 * k))
      }
      if (d[i + 3] > 24) {
        const y = (p - x) / w
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    ctx.putImageData(image, 0, 0)
  }

  if (!clean || maxX < 0) {
    // Busy background: soft elliptical vignette over the central area.
    ctx.globalCompositeOperation = "destination-in"
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.55)
    grad.addColorStop(0, "rgba(0,0,0,1)")
    grad.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = "source-over"
    minX = Math.round(w * 0.06)
    minY = Math.round(h * 0.06)
    maxX = Math.round(w * 0.94)
    maxY = Math.round(h * 0.94)
  }

  const pad = 2
  const cx = Math.max(0, minX - pad)
  const cy = Math.max(0, minY - pad)
  const cw = Math.min(w, maxX + pad + 1) - cx
  const ch = Math.min(h, maxY + pad + 1) - cy
  const out = document.createElement("canvas")
  out.width = cw
  out.height = ch
  out.getContext("2d")!.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch)
  return { src: out.toDataURL("image/png"), aspect: cw / ch, clean: clean && maxX >= 0 }
}

/** Cut a garment out of its wardrobe photo. Results are cached per item for the session. */
export function getCutout(itemId: string, url: string): Promise<Cutout> {
  const hit = cache.get(itemId)
  if (hit) return hit
  const job = loadImage(url)
    .then(cutoutFromImage)
    .catch((err) => {
      cache.delete(itemId)
      throw err
    })
  cache.set(itemId, job)
  return job
}
