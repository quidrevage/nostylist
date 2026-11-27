"use client"

import { Check } from "lucide-react"
import { COLORS } from "@/lib/constants"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"

export function ColorPicker({
  value,
  onChange,
  disabled = [],
  size = 32,
}: {
  value: string[]
  onChange: (v: string[]) => void
  disabled?: string[]
  size?: number
}) {
  const { label } = useI18n()
  return (
    <div className="flex flex-wrap gap-2.5" role="group">
      {COLORS.map((c) => {
        const selected = value.includes(c.name)
        const isDisabled = disabled.includes(c.name)
        const light = ["white", "ivory", "cream", "light gray", "beige", "blush", "silver", "light blue", "yellow"].includes(c.name)
        return (
          <button
            key={c.name}
            type="button"
            disabled={isDisabled}
            aria-pressed={selected}
            aria-label={label("colors", c.name)}
            title={label("colors", c.name)}
            onClick={() => onChange(selected ? value.filter((v) => v !== c.name) : [...value, c.name])}
            className={cn(
              "relative flex items-center justify-center rounded-full ring-1 ring-black/10 transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-25",
              selected && "ring-2 ring-primary ring-offset-2 ring-offset-background"
            )}
            style={{ width: size, height: size, background: c.hex }}
          >
            {selected && <Check className={cn("size-4", light ? "text-black" : "text-white")} strokeWidth={2.5} />}
          </button>
        )
      })}
    </div>
  )
}
