"use client"

/** Load a File into an ImageBitmap/HTMLImageElement, resize, and export WebP. */
async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = "async"
    img.src = url
    await img.decode()
    return img
  } finally {
    // revoke after decode; the decoded image stays usable
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function drawTo(img: HTMLImageElement, maxSide: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img, 0, 0, w, h)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode image"))), "image/webp", quality)
  )
}

export type ProcessedImage = {
  full: Blob
  thumb: Blob
  previewUrl: string
}

/** Compress a photo to a 1400px WebP plus a 480px thumbnail. */
export async function processImage(file: File): Promise<ProcessedImage> {
  const img = await loadImage(file)
  const [full, thumb] = await Promise.all([drawTo(img, 1400, 0.85), drawTo(img, 480, 0.8)])
  return { full, thumb, previewUrl: URL.createObjectURL(thumb) }
}

/** Smaller version for AI analysis (keeps request payloads small). */
export async function toAnalysisDataUrl(blob: Blob): Promise<string> {
  const img = await loadImage(blob)
  const small = await drawTo(img, 768, 0.8)
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(small)
  })
}
