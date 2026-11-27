import { requireUser } from "@/lib/supabase/server"
import { getWardrobe } from "@/lib/data/queries"
import { PageHeader } from "@/components/brand/primitives"
import { VirtualNav } from "@/components/virtual/virtual-nav"
import { getServerT } from "@/lib/i18n/server"
import { RecreateLook } from "./recreate-look"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("virtual.recreate") }
}

export default async function RecreatePage() {
  const { supabase } = await requireUser()
  const { t } = await getServerT()
  const wardrobe = await getWardrobe(supabase)
  return (
    <>
      <PageHeader eyebrow={t("nav.virtual")} title={t("recreate.title")} description={t("recreate.intro")} />
      <VirtualNav />
      <RecreateLook wardrobe={wardrobe} />
    </>
  )
}
