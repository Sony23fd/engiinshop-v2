import { getActiveProducts } from "@/app/actions/product-actions"
import { getShopSettings } from "@/app/actions/settings-actions"
import { getSiteUrl, getSeoDefaultsFromSettings, SITE_NAME } from "@/lib/seo-utils"
import { HeroSection } from "@/components/storefront/home/HeroSection"
import { HowItWorks } from "@/components/storefront/home/HowItWorks"
import { ActiveBatchesList } from "@/components/storefront/home/ActiveBatchesList"
import { ScrollRestorationClient } from "@/components/storefront/layout/ScrollRestorationClient"
import { LiveTicker } from "@/components/storefront/home/LiveTicker"

export const dynamic = "force-dynamic"

export default async function StorefrontHomePage() {
  const [{ products, success }, settings] = await Promise.all([
    getActiveProducts(),
    getShopSettings()
  ])

  const siteUrl = getSiteUrl()
  const seo = getSeoDefaultsFromSettings(settings)
  const sameAs = [settings.social_facebook, settings.social_instagram].filter(Boolean)

  const storeJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Store",
        "@id": `${siteUrl}/#store`,
        name: SITE_NAME,
        url: siteUrl,
        description: seo.description,
        image: seo.ogImageUrl,
        telephone: settings.shop_phone || undefined,
        email: settings.shop_email || undefined,
        address: settings.shop_address
          ? {
              "@type": "PostalAddress",
              streetAddress: settings.shop_address,
              addressLocality: "Улаанбаатар",
              addressCountry: "MN",
            }
          : undefined,
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: SITE_NAME,
        inLanguage: "mn",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${siteUrl}/shop?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  }

  return (
    <div className="bg-white min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeJsonLd) }}
      />
      <ScrollRestorationClient scrollKey="home" />
      <HeroSection />
      {/* Active Ready Stock */}
      <ActiveBatchesList 
        batches={success && products ? products.filter((p: any) => !p.isPreOrder) : []} 
        title="Монголд бэлэн байгаа"
        subtitle="Яг одоо бэлэн байгаа барааг шууд авах боломжтой"
        badge="Онцлох бараа"
        theme="ready"
      />
      
      {/* Pre-Orders */}
      <ActiveBatchesList 
        batches={success && products ? products.filter((p: any) => p.isPreOrder) : []} 
        title="Урьдчилсан захиалга"
        subtitle="Урьдчилж захиалаад илүү хямдаар аваарай"
        badge="Тун удахгүй ирэх"
        theme="preorder"
        preorderEstimateText={settings.preorder_estimate_text}
      />
      
      <HowItWorks />
    </div>
  )
}
