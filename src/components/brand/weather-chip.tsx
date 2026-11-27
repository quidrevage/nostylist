"use client"

import { useEffect, useState } from "react"
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Moon, Sun } from "lucide-react"
import type { WeatherSnapshot } from "@/lib/types"

export function WeatherIcon({ code, isDay = true, className }: { code: number; isDay?: boolean; className?: string }) {
  const p = { className, strokeWidth: 1.4 }
  if (code === 0) return isDay ? <Sun {...p} /> : <Moon {...p} />
  if (code <= 2) return <CloudSun {...p} />
  if (code === 3) return <Cloud {...p} />
  if (code <= 48) return <CloudFog {...p} />
  if (code <= 57) return <CloudDrizzle {...p} />
  if (code <= 67 || (code >= 80 && code <= 82)) return <CloudRain {...p} />
  if (code <= 77 || code === 85 || code === 86) return <CloudSnow {...p} />
  return <CloudLightning {...p} />
}

type WeatherState = { weather: WeatherSnapshot | null; reason: "no_location" | "unavailable" | null; loading: boolean }

/** Client-side weather fetch (cached server-side for 30 minutes). */
export function useWeather(): WeatherState {
  const [state, setState] = useState<WeatherState>({ weather: null, reason: null, loading: true })
  useEffect(() => {
    let alive = true
    fetch("/api/weather")
      .then((r) => r.json())
      .then((j) => alive && setState({ weather: j.weather ?? null, reason: j.reason ?? null, loading: false }))
      .catch(() => alive && setState({ weather: null, reason: "unavailable", loading: false }))
    return () => {
      alive = false
    }
  }, [])
  return state
}
