"use client"

import { useRef, useState } from "react"
import { ImagePlus, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif"

/** Click, drop or paste an image. Shows the preview once chosen. */
export function ImageDrop({
  preview,
  onFile,
  onClear,
  title,
  hint,
  className,
  compact,
}: {
  preview: string | null
  onFile: (file: File) => void
  onClear?: () => void
  title: string
  hint?: string
  className?: string
  compact?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { t } = useI18n()

  function pick(files: FileList | null | undefined) {
    const f = files?.[0]
    if (f && f.type.startsWith("image/")) onFile(f)
  }

  if (preview) {
    return (
      <div className={cn("relative overflow-hidden rounded-2xl border border-border bg-canvas", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview} alt={t("recreate.referenceAlt")} className="h-full w-full object-contain" />
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label={t("recreate.removeImage")}
            className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-card/90 shadow-sm backdrop-blur hover:bg-card"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
    )
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        pick(e.dataTransfer.files)
      }}
      onPaste={(e) => pick(e.clipboardData.files)}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed bg-card/60 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
        over ? "border-primary bg-card" : "border-border hover:border-foreground/30",
        compact ? "gap-1 px-3 py-3" : "gap-3 px-6 py-14",
        className
      )}
    >
      <ImagePlus className={cn("text-muted-foreground", compact ? "size-5" : "size-9")} strokeWidth={1.2} />
      <span className={cn(compact ? "text-xs" : "font-display text-2xl")}>{title}</span>
      {hint && !compact && <span className="max-w-xs text-xs text-muted-foreground">{hint}</span>}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = ""
        }}
      />
    </div>
  )
}
