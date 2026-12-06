import { renderSiteOgResponse } from "@/lib/og-renderers"

export const dynamic = "force-dynamic"
export const contentType = "image/png"
export const size = { width: 1200, height: 630 }

export default async function OpenGraphImage() {
  return renderSiteOgResponse()
}
