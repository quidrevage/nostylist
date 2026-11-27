import { AddClothing } from "./add-clothing"
import { getServerT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getServerT()
  return { title: t("nav.addClothing") }
}

export default async function NewItemPage(props: PageProps<"/wardrobe/new">) {
  const sp = await props.searchParams
  return <AddClothing welcome={sp.welcome === "1"} />
}
