import { requireUser } from "@/lib/supabase/server"
import { getWardrobe } from "@/lib/data/queries"
import { getShoppingProvider, shoppingMarket } from "@/lib/shopping"
import { PageHeader } from "@/components/brand/primitives"
import { VirtualNav } from "@/components/virtual/virtual-nav"
import { getServerT } from "@/lib/i18n/server"
import { Discover } from "./discover"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("virtual.discover") }
}

export default async function DiscoverPage(props: PageProps<"/virtual/discover">) {
  const sp = await props.searchParams
  const { supabase } = await requireUser()
  const { t } = await getServerT()
  const wardrobe = await getWardrobe(supabase)
  const provider = getShoppingProvider()
  return (
    <>
      <PageHeader eyebrow={t("nav.virtual")} title={t("discover.title")} description={t("discover.intro")} />
      <VirtualNav />
      <Discover
        wardrobe={wardrobe}
        configured={!!provider}
        currency={shoppingMarket().currency}
        initialQuery={typeof sp.q === "string" ? sp.q.slice(0, 300) : ""}
      />
    </>
  )
}
