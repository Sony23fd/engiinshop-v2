import assert from "node:assert/strict"
import {
  cleanTextForMeta,
  getSeoDefaultsFromSettings,
  getSiteUrl,
  resolveAbsoluteUrl,
  DEFAULT_SEO_TITLE,
} from "../seo-utils"

// 1. Site URL & URL resolution
{
  const siteUrl = getSiteUrl()
  assert.ok(siteUrl.startsWith("https://") || siteUrl.startsWith("http://"))
  assert.equal(siteUrl.endsWith("/"), false)

  assert.equal(resolveAbsoluteUrl("/uploads/products/a.webp"), `${siteUrl}/uploads/products/a.webp`)
  assert.equal(resolveAbsoluteUrl("https://cdn.example.com/img.png"), "https://cdn.example.com/img.png")
  assert.equal(resolveAbsoluteUrl("data:image/webp;base64,ABC"), null)
  assert.equal(resolveAbsoluteUrl(""), null)
}

// 2. Clean text truncation
{
  const raw = "  Сайн\nбайна   уу\n\nСолонгосоос шууд захиалга   "
  assert.equal(cleanTextForMeta(raw, 100), "Сайн байна уу Солонгосоос шууд захиалга")
  const clipped = cleanTextForMeta("А".repeat(50), 20)
  assert.equal(clipped.length, 20)
  assert.ok(clipped.endsWith("…"))
}

// 3. SEO settings fallback and overrides
{
  const defaults = getSeoDefaultsFromSettings({})
  assert.equal(defaults.title, DEFAULT_SEO_TITLE)
  assert.equal(defaults.ogImageUrl, `${getSiteUrl()}/opengraph-image`)

  const custom = getSeoDefaultsFromSettings({
    seo_title: "Тусгай гарчиг",
    seo_description: "Тусгай тайлбар",
    seo_keywords: "түлхүүр 1, түлхүүр 2",
    seo_og_image: "/uploads/settings/banner.png",
  })
  assert.equal(custom.title, "Тусгай гарчиг")
  assert.deepEqual(custom.keywords, ["түлхүүр 1", "түлхүүр 2"])
  assert.equal(custom.ogImageUrl, `${getSiteUrl()}/uploads/settings/banner.png`)
}

console.log("ALL_SEO_UTILS_TESTS_PASSED")
