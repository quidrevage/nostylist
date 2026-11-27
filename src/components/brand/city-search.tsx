"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, MapPin, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"

export type CityValue = { city: string; latitude: number; longitude: number; timezone?: string | null } | null

type Result = { name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string }

export function CitySearch({ value, onChange, id }: { value: CityValue; onChange: (v: CityValue) => void; id?: string }) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<Result[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const { t } = useI18n()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    if (query.trim().length < 2) return
    timer.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`)
        const j = await res.json()
        setResults(j.results ?? [])
        setActive(0)
        setOpen(true)
      } catch {
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 300)
  }, [query])

  const shown = query.trim().length < 2 ? [] : results

  function pick(r: Result) {
    onChange({
      city: [r.name, r.country].filter(Boolean).join(", "),
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone ?? null,
    })
    setQuery("")
    setResults([])
    setOpen(false)
  }

  if (value) {
    return (
      <div className="flex h-10 items-center justify-between rounded-lg border border-input bg-card px-3 text-sm">
        <span className="flex items-center gap-2">
          <MapPin className="size-4 text-muted-foreground" /> {value.city}
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded p-1 text-muted-foreground hover:text-foreground"
          aria-label={t("city.clear")}
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls="city-results"
        aria-autocomplete="list"
        placeholder={t("city.search")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => shown.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!shown.length) return
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, shown.length - 1))
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === "Enter") {
            e.preventDefault()
            pick(shown[active])
          }
        }}
      />
      {loading && <Loader2 className="absolute top-3 right-3 size-4 animate-spin text-muted-foreground" />}
      {open && shown.length > 0 && (
        <ul
          id="city-results"
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
        >
          {shown.map((r, i) => (
            <li
              key={`${r.latitude}-${r.longitude}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(r)
              }}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-muted" : "hover:bg-muted/60"
              )}
            >
              {r.name}
              <span className="text-muted-foreground">{[r.admin1, r.country].filter(Boolean).length ? ` · ${[r.admin1, r.country].filter(Boolean).join(", ")}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
      {!loading && query.trim().length >= 2 && shown.length === 0 && open && (
        <p className="mt-1.5 text-xs text-muted-foreground">{t("city.noMatches")}</p>
      )}
    </div>
  )
}
