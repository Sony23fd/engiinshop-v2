import { db } from "@/lib/db"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Link from "next/link"
import { ProductDetailClient } from "@/components/storefront/product/ProductDetailClient"
import { RelatedBatches } from "@/components/storefront/product/RelatedBatches"
import { getShopSettings } from "@/app/actions/settings-actions"
import { BackButtonClient } from "@/components/storefront/product/BackButtonClient"
import { cleanTextForMeta, getSiteUrl, resolveAbsoluteUrl, SITE_NAME } from "@/lib/seo-utils"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const batch = await db.batch.findUnique({
    where: { id },
    include: { product: true, category: true },
  })

  if (!batch || !batch.isAvailableForSale) {
    return {
      title: "Бараа олдсонгүй",
      robots: { index: false, follow: false },
    }
  }

  const productName = batch.product?.name || "Бүтээгдэхүүн"
  const batchPrice = parseFloat(String(batch.price ?? 0))
  const productPrice = parseFloat(String(batch.product?.price ?? 0))
  const unitPrice = batchPrice > 0 ? batchPrice : productPrice
  const isFreeCargo = Boolean(batch.product?.isFreeCargo || batch.isFreeCargo)
  const isExpired = Boolean(batch.closingDate && new Date() > new Date(batch.closingDate))
  const isClosed =
    batch.status === "CLOSED" ||
    !batch.isAvailableForSale ||
    isExpired ||
    (!batch.isPreOrder && batch.remainingQuantity <= 0)

  const availabilityLabel = isClosed
    ? "Захиалга хаагдсан"
    : batch.isPreOrder
      ? "Урьдчилсан захиалга"
      : "Монголд бэлэн"

  const rawDesc = batch.description || batch.product?.description || ""
  const snippet = cleanTextForMeta(rawDesc, 110)

  const title = unitPrice > 0 ? `${productName} — ₮${unitPrice.toLocaleString()}` : productName
  const description = [
    availabilityLabel,
    unitPrice > 0 ? `Үнэ: ₮${unitPrice.toLocaleString()}` : null,
    isFreeCargo ? "✈️ Карго 0₮ (Үнэгүй)" : null,
    snippet || "Солонгосоос шууд захиалга, баталгаат хүргэлт.",
  ]
    .filter(Boolean)
    .join(" · ")

  const ogImagePath = `/api/og/product/${id}`

  return {
    title,
    description,
    alternates: {
      canonical: `/product/${id}`,
    },
    openGraph: {
      type: "website",
      locale: "mn_MN",
      url: `/product/${id}`,
      siteName: SITE_NAME,
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [
        {
          url: ogImagePath,
          width: 1200,
          height: 630,
          alt: productName,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [ogImagePath],
    },
  }
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const batch = await db.batch.findUnique({
    where: { id },
    include: { product: true, category: true }
  })

  if (!batch || !batch.isAvailableForSale) {
    notFound()
  }

  const [relatedBatches, shopSettings] = await Promise.all([
    db.batch.findMany({
      where: { 
        isAvailableForSale: true, 
        status: { not: "CLOSED" },
        id: { not: batch.id } 
      } as any,
      include: { product: true, category: true },
      take: 4,
      orderBy: { createdAt: "desc" }
    }),
    getShopSettings()
  ])

  const batchPrice = parseFloat(String(batch.price ?? 0))
  const productPrice = parseFloat(String(batch.product?.price ?? 0))
  const unitPrice = batchPrice > 0 ? batchPrice : productPrice
  const batchFee = Number((batch as any).deliveryFee || 0)
  const globalFee = Number(shopSettings.delivery_fee || 0)
  const deliveryFee = batchFee > 0 ? batchFee : globalFee

  const isExpired = Boolean(batch.closingDate && new Date() > new Date(batch.closingDate))
  const isClosed = batch.status === "CLOSED" || !batch.isAvailableForSale || isExpired || (!batch.isPreOrder && batch.remainingQuantity <= 0)

  // Serialize Prisma Decimal and Date fields to plain JSON object
  const serializedBatch = JSON.parse(JSON.stringify(batch))

  const siteUrl = getSiteUrl()
  const productUrl = `${siteUrl}/product/${id}`
  const productImages = [
    batch.product?.imageUrl,
    ...(batch.product?.images || []),
  ]
    .map((img) => resolveAbsoluteUrl(img))
    .filter((img): img is string => Boolean(img))

  const productJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        "@id": `${productUrl}#product`,
        name: batch.product?.name || "Бүтээгдэхүүн",
        description: cleanTextForMeta(batch.description || batch.product?.description, 300) || undefined,
        image: productImages.length > 0 ? productImages : [`${siteUrl}/api/og/product/${id}`],
        sku: `BATCH-${batch.batchNumber}`,
        ...(batch.category?.name ? { category: batch.category.name } : {}),
        brand: {
          "@type": "Brand",
          name: SITE_NAME,
        },
        offers: {
          "@type": "Offer",
          url: productUrl,
          priceCurrency: "MNT",
          price: unitPrice,
          availability: isClosed
            ? "https://schema.org/OutOfStock"
            : batch.isPreOrder
              ? "https://schema.org/PreOrder"
              : "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
          seller: {
            "@type": "Organization",
            name: SITE_NAME,
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Нүүр", item: siteUrl },
          { "@type": "ListItem", position: 2, name: "Дэлгүүр", item: `${siteUrl}/shop` },
          { "@type": "ListItem", position: 3, name: batch.product?.name || "Бараа", item: productUrl },
        ],
      },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <div className="max-w-4xl mx-auto px-4 py-12">
        <BackButtonClient />
        <ProductDetailClient
          batch={serializedBatch}
          unitPrice={unitPrice}
          deliveryFee={deliveryFee}
          shopSettings={shopSettings}
        />
      </div>

    {/* Sticky Mobile Buy Button */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t p-4 z-40 shadow-[0_-4px_15px_-3px_rgba(0,0,0,0.1)] pb-safe-bottom">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500 font-medium truncate mb-0.5">
              {batch.product?.name}
            </p>
            <p className="text-lg font-bold text-slate-900 leading-none">
              ₮{unitPrice.toLocaleString()}
            </p>
          </div>
          {isClosed ? (
            <span className="bg-slate-100 text-slate-400 px-6 py-3 rounded-xl font-bold text-sm shrink-0 border border-slate-200">
              Хаагдсан
            </span>
          ) : (
            <Link href="#order-form" className="bg-[#4F46E5] text-white px-8 py-3 rounded-xl font-bold text-sm shrink-0 shadow-sm shadow-indigo-200">
              Захиалах
            </Link>
          )}
        </div>
      </div>
      
      {relatedBatches.length > 0 && (
        <RelatedBatches 
          batches={relatedBatches as any} 
          title="Танд санал болгох" 
        />
      )}
    </>
  )
}
