import { requireUser } from "@/lib/supabase/server"
import { getOutfit, getOutfits, getWardrobe } from "@/lib/data/queries"
import { autoLayout, sanitizeLayout } from "@/lib/mannequin"
import { PageHeader } from "@/components/brand/primitives"
import { VirtualNav } from "@/components/virtual/virtual-nav"
import { getServerT } from "@/lib/i18n/server"
import { DressingRoom } from "./dressing-room"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("virtual.mannequin") }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function MannequinPage(props: PageProps<"/virtual/mannequin">) {
  const sp = await props.searchParams
  const { supabase } = await requireUser()
  const { t } = await getServerT()
  const outfitId = typeof sp.outfit === "string" && UUID.test(sp.outfit) ? sp.outfit : null
  const [wardrobe, outfits, outfit] = await Promise.all([
    getWardrobe(supabase),
    getOutfits(supabase),
    outfitId ? getOutfit(supabase, outfitId) : Promise.resolve(null),
  ])
  const active = new Map(wardrobe.map((i) => [i.id, i]))

  let initialLayers = outfit ? sanitizeLayout(outfit.layout, new Set(active.keys())) : null
  if (!initialLayers) {
    // Outfit saved elsewhere (Studio, chat, Recreate) or an explicit list of items: lay it out automatically.
    const ids = outfit
      ? outfit.items.map((i) => i.id)
      : typeof sp.items === "string"
        ? sp.items.split(",").filter((id) => UUID.test(id))
        : []
    initialLayers = autoLayout(ids.map((id) => active.get(id)).filter((i) => !!i))
  }

  return (
    <>
      <PageHeader eyebrow={t("nav.virtual")} title={t("mannequin.title")} description={t("mannequin.intro")} />
      <VirtualNav />
      <DressingRoom
        key={outfit?.id ?? "new"}
        wardrobe={wardrobe}
        outfits={outfits}
        initialOutfit={outfit}
        initialLayers={initialLayers}
      />
    </>
  )
}
