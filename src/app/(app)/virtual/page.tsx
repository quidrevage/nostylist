import Link from "next/link"
import { ArrowRight, Camera, PersonStanding, Search } from "lucide-react"
import { PageHeader } from "@/components/brand/primitives"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.virtual") }
}

export default async function VirtualStudioPage() {
  const { t } = await getServerT()
  const cards = [
    { href: "/virtual/mannequin", icon: PersonStanding, title: t("virtual.mannequin"), body: t("virtual.mannequinBody"), cta: t("virtual.mannequinCta") },
    { href: "/virtual/recreate", icon: Camera, title: t("virtual.recreate"), body: t("virtual.recreateBody"), cta: t("virtual.recreateCta") },
    { href: "/virtual/discover", icon: Search, title: t("virtual.discover"), body: t("virtual.discoverBody"), cta: t("virtual.discoverCta") },
  ]
  return (
    <>
      <PageHeader eyebrow={t("virtual.eyebrow")} title={t("nav.virtual")} description={t("virtual.intro")} />
      <ul className="grid gap-4 md:grid-cols-3">
        {cards.map((c, i) => (
          <li key={c.href} className="animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
            <Link
              href={c.href}
              className="group flex h-full flex-col rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-[0_12px_32px_-18px_rgba(16,21,34,0.35)]"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-canvas">
                <c.icon className="size-5" strokeWidth={1.5} />
              </span>
              <h2 className="mt-6 font-display text-3xl leading-tight">{c.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium">
                {c.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
