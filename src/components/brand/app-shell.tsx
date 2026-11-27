"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Bookmark,
  CalendarDays,
  Home,
  Menu,
  MessageCircle,
  PersonStanding,
  Plus,
  Settings,
  Shirt,
  Sparkles,
  UserRound,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Wordmark } from "./primitives"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useRouter } from "next/navigation"
import { useI18n } from "@/lib/i18n/client"
import { InstallPrompt } from "@/components/pwa/install-prompt"

const NAV = [
  { href: "/", label: "nav.home", icon: Home },
  { href: "/wardrobe", label: "nav.wardrobe", icon: Shirt },
  { href: "/studio", label: "nav.studio", icon: Sparkles },
  { href: "/virtual", label: "nav.virtual", icon: PersonStanding },
  { href: "/chat", label: "nav.chat", icon: MessageCircle },
  { href: "/calendar", label: "nav.calendar", icon: CalendarDays },
  { href: "/outfits", label: "nav.outfits", icon: Bookmark },
  { href: "/profile", label: "nav.profile", icon: UserRound },
  { href: "/settings", label: "nav.settings", icon: Settings },
] as const

const MOBILE = [
  { href: "/", label: "nav.home", icon: Home },
  { href: "/wardrobe", label: "nav.wardrobeShort", icon: Shirt },
  { href: "/studio", label: "nav.create", icon: Plus, primary: true },
  { href: "/calendar", label: "nav.calendar", icon: CalendarDays },
  { href: "/profile", label: "nav.profileShort", icon: UserRound },
] as const

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/")
}

export function AppShell({ children, displayName }: { children: React.ReactNode; displayName?: string | null }) {
  const pathname = usePathname()
  const router = useRouter()
  const { t } = useI18n()

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("nav.skip")}
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-background px-5 pt-[calc(env(safe-area-inset-top)+1.75rem)] pb-7 lg:flex">
        <Link href="/" className="mb-10 px-2" aria-label={t("nav.homeAria")}>
          <Wordmark />
        </Link>
        <nav aria-label={t("nav.main")} className="flex flex-1 flex-col gap-0.5">
          {NAV.map((n) => {
            const active = isActive(pathname, n.href)
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active ? "bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-border" : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                )}
              >
                <n.icon className="size-[18px]" strokeWidth={1.6} />
                {t(n.label)}
              </Link>
            )
          })}
        </nav>
        <Link
          href="/wardrobe/new"
          className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="size-4" /> {t("nav.addClothing")}
        </Link>
        {displayName && <p className="mt-5 truncate px-2 text-xs text-muted-foreground">{t("nav.signedInAs", { name: displayName })}</p>}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b border-border/70 bg-background/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden">
        <Link href="/" aria-label={t("nav.homeAria")}>
          <Wordmark className="text-[1.5rem]" />
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href="/chat"
            aria-label={t("nav.chat")}
            className="flex size-10 items-center justify-center rounded-full hover:bg-card"
          >
            <MessageCircle className="size-5" strokeWidth={1.6} />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("nav.more")}
              className="flex size-10 items-center justify-center rounded-full hover:bg-card"
            >
              <Menu className="size-5" strokeWidth={1.6} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => router.push("/virtual")}>
                <PersonStanding /> {t("nav.virtual")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/outfits")}>
                <Bookmark /> {t("nav.outfits")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/wardrobe/new")}>
                <Plus /> {t("nav.addClothing")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/chat")}>
                <MessageCircle /> {t("nav.chat")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/settings")}>
                <Settings /> {t("nav.settings")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <main id="main" className="lg:pl-60">
        <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-12 lg:pb-16">{children}</div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
          {MOBILE.map((n) => {
            const active = isActive(pathname, n.href)
            if ("primary" in n && n.primary) {
              return (
                <li key={n.href} className="flex justify-center">
                  <Link
                    href={n.href}
                    aria-label={t("nav.createAria")}
                    aria-current={active ? "page" : undefined}
                    className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_-8px_rgba(16,21,34,0.6)] transition-transform active:scale-95"
                  >
                    <Sparkles className="size-6" strokeWidth={1.6} />
                  </Link>
                </li>
              )
            }
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1 py-1 text-[10px] tracking-wide",
                    active ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  <n.icon className="size-5" strokeWidth={active ? 2 : 1.6} />
                  {t(n.label)}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <InstallPrompt />
    </div>
  )
}
