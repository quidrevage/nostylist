"use client"

import * as React from "react"
import { Shirt } from "lucide-react"
import { cn } from "@/lib/utils"
import { colorHex } from "@/lib/constants"

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-[1.75rem] leading-none tracking-[-0.01em] select-none", className)}>
      No<span className="italic">Stylist</span>
    </span>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <header className={cn("mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-4xl leading-[1.05] sm:text-5xl">{title}</h1>
        {description && <p className="mt-2 max-w-xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function ColorDot({ color, size = 14, className }: { color?: string | null; size?: number; className?: string }) {
  const hex = colorHex(color)
  const isGradient = hex.startsWith("conic")
  return (
    <span
      title={color ?? undefined}
      aria-label={color ?? undefined}
      className={cn("inline-block shrink-0 rounded-full ring-1 ring-black/10", className)}
      style={{ width: size, height: size, background: hex, ...(isGradient ? {} : {}) }}
    />
  )
}

export function Palette({ colors, size = 16 }: { colors: string[]; size?: number }) {
  if (!colors.length) return null
  return (
    <div className="flex items-center -space-x-1">
      {colors.slice(0, 6).map((c, i) => (
        <ColorDot key={c + i} color={c} size={size} className="ring-2 ring-card" />
      ))}
    </div>
  )
}

/** Clothing photo with graceful fallback. Uses multiply blending so white photo backgrounds melt into the canvas. */
export function ItemImage({
  src,
  alt,
  className,
  imgClassName,
  fit = "contain",
  eager,
}: {
  src?: string | null
  alt: string
  className?: string
  imgClassName?: string
  fit?: "contain" | "cover"
  eager?: boolean
}) {
  const [failed, setFailed] = React.useState(false)
  const [loaded, setLoaded] = React.useState(false)
  return (
    <div className={cn("relative overflow-hidden bg-canvas", className)}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full mix-blend-multiply transition-opacity duration-500",
            fit === "contain" ? "object-contain p-[8%]" : "object-cover",
            loaded ? "opacity-100" : "opacity-0",
            imgClassName
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
          <Shirt className="size-8" strokeWidth={1.2} />
        </div>
      )}
      {src && !failed && !loaded && <div className="shimmer absolute inset-0" />}
    </div>
  )
}

export function Chip({
  selected,
  onClick,
  children,
  className,
  size = "md",
}: {
  selected?: boolean
  onClick?: () => void
  children: React.ReactNode
  className?: string
  size?: "sm" | "md"
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border transition-colors focus-visible:outline-2",
        size === "sm" ? "h-7 px-3 text-xs" : "h-9 px-4 text-sm",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:border-foreground/30",
        className
      )}
    >
      {children}
    </button>
  )
}

export function ChipGroup({
  options,
  value,
  onChange,
  multiple,
  size,
  renderLabel,
  className,
}: {
  options: readonly string[]
  value: string[]
  onChange: (v: string[]) => void
  multiple?: boolean
  size?: "sm" | "md"
  renderLabel?: (o: string) => React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => {
        const selected = value.includes(o)
        return (
          <Chip
            key={o}
            size={size}
            selected={selected}
            onClick={() => {
              if (multiple) onChange(selected ? value.filter((v) => v !== o) : [...value, o])
              else onChange(selected ? [] : [o])
            }}
          >
            {renderLabel ? renderLabel(o) : o}
          </Chip>
        )
      })}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string
  description?: string
  action?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center",
        className
      )}
    >
      {icon && <div className="mb-5 text-muted-foreground">{icon}</div>}
      <h2 className="font-display text-3xl">{title}</h2>
      {description && <p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

/** Signature loading motif for AI work: a row of "threads" weaving. */
export function Weaving({ label, className }: { label?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-4", className)} role="status" aria-live="polite">
      <div className="flex h-10 items-end gap-1.5" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="animate-weave block w-[3px] rounded-full bg-primary"
            style={{ height: "100%", animationDelay: `${i * 0.12}s` }}
          />
        ))}
      </div>
      {label && <p className="text-sm text-muted-foreground">{label}</p>}
    </div>
  )
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="eyebrow">{label}</p>
      <p className="mt-3 font-display text-4xl leading-none">{value}</p>
      {hint && <p className="mt-2 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </label>
  )
}

export function NativeSelect({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-10 w-full appearance-none rounded-lg border border-input bg-card bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236E6A63%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-9 pl-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
        className
      )}
      {...props}
    />
  )
}
