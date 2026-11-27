"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Camera, PersonStanding, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"

export const VIRTUAL_TABS = [
  { href: "/virtual/mannequin", label: "virtual.mannequin", icon: PersonStanding },
  { href: "/virtual/recreate", label: "virtual.recreate", icon: Camera },
  { href: "/virtual/discover", label: "virtual.discover", icon: Search },
] as const

/** Segmented navigation between the three Virtual Studio experiences. */
export function VirtualNav({ className }: { className?: string }) {
  const pathname = usePathname()
  const { t } = useI18n()
  return (
    <nav aria-label={t("nav.virtual")} className={cn("scrollbar-none -mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <ul className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
        {VIRTUAL_TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(tab.href + "/")
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-2 text-sm whitespace-nowrap transition-colors",
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <tab.icon className="size-4" strokeWidth={1.6} />
                {t(tab.label)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
