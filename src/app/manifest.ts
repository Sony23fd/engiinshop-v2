import type { MetadataRoute } from "next"
import { DEFAULT_SEO_DESCRIPTION, SITE_NAME } from "@/lib/seo-utils"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "AnarKorea",
    description: DEFAULT_SEO_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#4e3dc7",
    lang: "mn",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  }
}
