import { Wordmark } from "@/components/brand/primitives"
import { LanguageSwitcher } from "@/components/brand/language-switcher"
import { getServerT } from "@/lib/i18n/server"

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getServerT()
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-14">
        <Wordmark className="text-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]">
          <svg className="h-full w-full" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
            {Array.from({ length: 28 }).map((_, i) => (
              <line key={i} x1={i * 16} y1="0" x2={i * 16 - 160} y2="600" stroke="currentColor" strokeWidth="0.6" />
            ))}
          </svg>
        </div>
        <div className="relative max-w-md">
          <p className="eyebrow !text-primary-foreground/60">{t("brand.eyebrow")}</p>
          <h2 className="mt-5 font-display text-6xl leading-[1.02]">
            {t("brand.tagline1")}
            <br />
            {t("brand.tagline2")}
            <br />
            <em className="text-primary-foreground/70">{t("brand.tagline3")}</em>
          </h2>
          <p className="mt-6 text-sm leading-relaxed text-primary-foreground/70">{t("brand.body")}</p>
        </div>
        <p className="relative text-xs text-primary-foreground/50">© {new Date().getFullYear()} NoStylist</p>
      </section>
      <section className="relative flex flex-col items-center justify-center px-6 py-12">
        <LanguageSwitcher className="absolute top-5 right-6" />
        <div className="mb-10 lg:hidden">
          <Wordmark className="text-3xl" />
        </div>
        <div className="w-full max-w-sm animate-rise">{children}</div>
      </section>
    </div>
  )
}
