import type { Metadata, Viewport } from "next"
import { Cormorant_Garamond, Inter, Instrument_Serif } from "next/font/google"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { I18nProvider } from "@/lib/i18n/client"
import { getRequestLocale, getServerT } from "@/lib/i18n/server"
import { PwaProvider } from "@/components/pwa/pwa-provider"
import { OfflineBanner } from "@/components/pwa/offline-banner"
import "./globals.css"

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"] })
// Instrument Serif has no Cyrillic; Cormorant Garamond covers Ukrainian/Russian headlines per glyph.
const serif = Instrument_Serif({
  variable: "--font-serif-display",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
})
const serifCyrillic = Cormorant_Garamond({
  variable: "--font-serif-cyrillic",
  subsets: ["cyrillic"],
  weight: "500",
  style: ["normal", "italic"],
})

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT()
  return {
    title: { default: t("brand.metaTitle"), template: "%s · NoStylist" },
    description: t("brand.metaDescription"),
    applicationName: "NOSTYLIST",
    // iOS home-screen app: standalone window, light status bar matching the warm off-white canvas
    appleWebApp: { capable: true, title: "NOSTYLIST", statusBarStyle: "default" },
    formatDetection: { telephone: false, email: false, address: false },
  }
}

export const viewport: Viewport = {
  themeColor: "#F7F6F3",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getRequestLocale()
  return (
    <html lang={locale} className={`${inter.variable} ${serif.variable} ${serifCyrillic.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-sans text-foreground">
        <I18nProvider locale={locale}>
          <PwaProvider>
            <OfflineBanner />
            <TooltipProvider>{children}</TooltipProvider>
          </PwaProvider>
        </I18nProvider>
        <Toaster position="top-center" richColors={false} closeButton />
      </body>
    </html>
  )
}
