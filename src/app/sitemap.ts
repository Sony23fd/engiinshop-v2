import type { MetadataRoute } from "next"
import { db } from "@/lib/db"
import { getSiteUrl, resolveAbsoluteUrl } from "@/lib/seo-utils"

export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl()
  const now = new Date()

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/shop`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/track`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ]

  try {
    const activeBatches = await db.batch.findMany({
      where: {
        isAvailableForSale: true,
        status: { not: "CLOSED" },
      },
      select: {
        id: true,
        updatedAt: true,
        product: {
          select: {
            imageUrl: true,
            images: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 1000,
    })

    const productRoutes: MetadataRoute.Sitemap = activeBatches.map((batch) => {
      const candidateImages = [
        batch.product?.imageUrl,
        ...(batch.product?.images || []),
      ]
        .map((img) => resolveAbsoluteUrl(img))
        .filter((img): img is string => Boolean(img))

      const uniqueImages = Array.from(new Set(candidateImages)).slice(0, 4)
      const lastMod =
        batch.product?.updatedAt && batch.product.updatedAt > batch.updatedAt
          ? batch.product.updatedAt
          : batch.updatedAt

      return {
        url: `${siteUrl}/product/${batch.id}`,
        lastModified: lastMod,
        changeFrequency: "daily",
        priority: 0.8,
        ...(uniqueImages.length > 0 ? { images: uniqueImages } : {}),
      }
    })

    return [...staticRoutes, ...productRoutes]
  } catch (error) {
    console.error("Failed to build sitemap product entries:", error)
    return staticRoutes
  }
}
