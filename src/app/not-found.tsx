import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { Wordmark } from "@/components/brand/primitives"
import { getServerT } from "@/lib/i18n/server"

export default async function NotFound() {
  const { t } = await getServerT()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Wordmark className="text-2xl" />
      <h1 className="mt-10 font-display text-5xl">{t("notFound.title")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{t("notFound.body")}</p>
      <Link href="/" className={buttonVariants({ className: "mt-8" })}>
        {t("notFound.home")}
      </Link>
    </div>
  )
}
