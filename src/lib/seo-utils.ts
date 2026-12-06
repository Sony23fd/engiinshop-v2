export const SITE_NAME = "Anar Korea Shop"

export const DEFAULT_SEO_TITLE = "Anar Korea Shop | Солонгосоос шууд бараа захиалга"
export const DEFAULT_SEO_DESCRIPTION =
  "Солонгосоос гоо сайхан, хувцас, эрүүл мэнд, ахуйн хэрэглээний оригнал бүтээгдэхүүнийг хамгийн хурднаар, баталгаат каргогоор Улаанбаатарт хүргэнэ."
export const DEFAULT_SEO_KEYWORDS = [
  "Anar Korea Shop",
  "Солонгос бараа захиалга",
  "Солонгосоос бараа",
  "Солонгос гоо сайхан",
  "онлайн дэлгүүр",
  "урьдчилсан захиалга",
  "Улаанбаатар хүргэлт",
]

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    "https://anarkoreashop.mn"
  return raw.replace(/\/+$/, "")
}

export function resolveAbsoluteUrl(pathOrUrl?: string | null): string | null {
  if (!pathOrUrl) return null
  const trimmed = pathOrUrl.trim()
  if (!trimmed || trimmed.startsWith("data:")) return null
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed
  }
  const base = getSiteUrl()
  return `${base}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`
}

export function cleanTextForMeta(raw?: string | null, maxLen = 155): string {
  if (!raw) return ""
  const collapsed = raw
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (collapsed.length <= maxLen) return collapsed
  return `${collapsed.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`
}

export function getSeoDefaultsFromSettings(settings: Record<string, string>) {
  const title = settings.seo_title?.trim() || DEFAULT_SEO_TITLE
  const description =
    cleanTextForMeta(settings.seo_description, 160) || DEFAULT_SEO_DESCRIPTION
  const rawKeywords = settings.seo_keywords?.trim()
  const keywords = rawKeywords
    ? rawKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    : DEFAULT_SEO_KEYWORDS

  const ogImageUrl =
    resolveAbsoluteUrl(settings.seo_og_image) || `${getSiteUrl()}/opengraph-image`

  return {
    title,
    description,
    keywords,
    siteName: SITE_NAME,
    ogImageUrl,
  }
}
