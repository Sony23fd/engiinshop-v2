import type { MetadataRoute } from "next"
import { getSiteUrl } from "@/lib/seo-utils"

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl()

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/shop", "/product/", "/privacy", "/terms", "/track"],
        disallow: [
          "/admin",
          "/admin/",
          "/api/",
          "/courier",
          "/courier/",
          "/cart",
          "/order-manual/",
          "/order-pending/",
          "/order-success",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  }
}
