import { getShopProducts } from "@/app/actions/product-actions"
import { ShopClient } from "@/components/storefront/shop/ShopClient"
import { Metadata } from "next"
import { getSiteUrl, resolveAbsoluteUrl, SITE_NAME } from "@/lib/seo-utils"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Дэлгүүр — Бүх бүтээгдэхүүн",
  description:
    "Солонгосоос шууд таны гарт хүргэх чанарын баталгаат, трэнд гоо сайхан, хувцас, ахуйн бүтээгдэхүүнүүдийн нэгдсэн каталог.",
  alternates: {
    canonical: "/shop",
  },
  openGraph: {
    type: "website",
    locale: "mn_MN",
    url: "/shop",
    siteName: SITE_NAME,
    title: "Дэлгүүр — Бүх бүтээгдэхүүн | Anar Korea Shop",
    description:
      "Солонгосоос шууд таны гарт хүргэх чанарын баталгаат бүтээгдэхүүнүүдийн каталог. Бэлэн болон урьдчилсан захиалга.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Anar Korea Shop — Дэлгүүр",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Дэлгүүр — Бүх бүтээгдэхүүн | Anar Korea Shop",
    description:
      "Солонгосоос шууд таны гарт хүргэх чанарын баталгаат бүтээгдэхүүнүүдийн каталог.",
    images: ["/opengraph-image"],
  },
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = await searchParams
  const q = typeof resolvedParams.q === "string" ? resolvedParams.q : undefined
  const status = typeof resolvedParams.status === "string" ? (resolvedParams.status as any) : undefined
  const freeCargo = resolvedParams.freeCargo === "true"
  const inStock = resolvedParams.inStock === "true"
  const minPrice = typeof resolvedParams.minPrice === "string" ? Number(resolvedParams.minPrice) : undefined
  const maxPrice = typeof resolvedParams.maxPrice === "string" ? Number(resolvedParams.maxPrice) : undefined
  const sort = typeof resolvedParams.sort === "string" ? (resolvedParams.sort as any) : "newest"
  const page = typeof resolvedParams.page === "string" ? Number(resolvedParams.page) : 1

  const res = await getShopProducts({
    search: q,
    status,
    isFreeCargo: freeCargo,
    inStockOnly: inStock,
    minPrice,
    maxPrice,
    sort,
    page,
    limit: 24,
  })

  const siteUrl = getSiteUrl()
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Дэлгүүр — Бүх бүтээгдэхүүн",
    url: `${siteUrl}/shop`,
    isPartOf: { "@id": `${siteUrl}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: res.products?.length || 0,
      itemListElement: (res.products || []).slice(0, 12).map((b: any, idx: number) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${siteUrl}/product/${b.id}`,
        name: b.product?.name || "Бараа",
        ...(resolveAbsoluteUrl(b.product?.imageUrl) ? { image: resolveAbsoluteUrl(b.product?.imageUrl) } : {}),
      })),
    },
  }

  return (
    <div className="bg-slate-50/50 min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <ShopClient
        initialBatches={res.products || []}
        initialTotalCount={res.totalCount || 0}
        initialTotalPages={res.totalPages || 0}
        initialCurrentPage={res.currentPage || 1}
      />
    </div>
  )
}
