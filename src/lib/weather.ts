import "server-only"
import type { WeatherSnapshot } from "@/lib/types"

const CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Freezing fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Rain showers",
  81: "Rain showers",
  82: "Heavy showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Thunderstorm with hail",
}

export function describeWeatherCode(code: number) {
  return CODES[code] ?? "Unsettled"
}

function forecastBase() {
  // Open-Meteo is free without a key. With WEATHER_API_KEY set, the commercial endpoint is used.
  return process.env.WEATHER_API_KEY
    ? "https://customer-api.open-meteo.com/v1/forecast"
    : "https://api.open-meteo.com/v1/forecast"
}

export async function getWeather(
  lat: number,
  lon: number,
  location: string,
  unit: "C" | "F" = "C"
): Promise<WeatherSnapshot | null> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: unit === "F" ? "fahrenheit" : "celsius",
  })
  if (process.env.WEATHER_API_KEY) params.set("apikey", process.env.WEATHER_API_KEY)
  try {
    const res = await fetch(`${forecastBase()}?${params}`, {
      next: { revalidate: 1800 }, // cache 30 minutes
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const j = await res.json()
    const daily = (j.daily?.time ?? []).map((date: string, i: number) => ({
      date,
      high: j.daily.temperature_2m_max[i],
      low: j.daily.temperature_2m_min[i],
      rainProbability: j.daily.precipitation_probability_max?.[i] ?? null,
      code: j.daily.weather_code[i],
      condition: describeWeatherCode(j.daily.weather_code[i]),
    }))
    return {
      location,
      unit,
      current: {
        temperature: j.current.temperature_2m,
        feelsLike: j.current.apparent_temperature,
        code: j.current.weather_code,
        condition: describeWeatherCode(j.current.weather_code),
        windSpeed: j.current.wind_speed_10m,
        precipitation: j.current.precipitation,
        isDay: j.current.is_day === 1,
      },
      today: daily[0]
        ? { high: daily[0].high, low: daily[0].low, rainProbability: daily[0].rainProbability, condition: daily[0].condition }
        : { high: j.current.temperature_2m, low: j.current.temperature_2m, rainProbability: null, condition: "" },
      daily,
    }
  } catch (err) {
    console.warn("[weather] fetch failed", err instanceof Error ? err.message : err)
    return null
  }
}

export type GeoResult = {
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
  timezone?: string
}

export async function geocode(query: string): Promise<GeoResult[]> {
  const params = new URLSearchParams({ name: query, count: "6", language: "en", format: "json" })
  try {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    const j = await res.json()
    return (j.results ?? []).map((r: GeoResult) => ({
      name: r.name,
      admin1: r.admin1,
      country: r.country,
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone,
    }))
  } catch {
    return []
  }
}
