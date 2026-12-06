import { ImageResponse } from "next/og"
import { db } from "@/lib/db"
import { getShopSettings } from "@/app/actions/settings-actions"
import { cleanTextForMeta, DEFAULT_SEO_DESCRIPTION, SITE_NAME } from "./seo-utils"
import { imageToPngDataUri, loadOgFonts, OG_SIZE, renderCustomBannerPngBuffer } from "./og-utils"

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`
}

export async function renderSiteOgResponse(): Promise<Response> {
  const settings = await getShopSettings()

  if (settings.seo_og_image) {
    const customBuf = await renderCustomBannerPngBuffer(settings.seo_og_image)
    if (customBuf) {
      return new Response(new Uint8Array(customBuf), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=3600, s-maxage=3600",
        },
      })
    }
  }

  const fonts = loadOgFonts()
  const logoUri = await imageToPngDataUri(settings.site_logo, {
    width: 140,
    height: 140,
    fit: "contain",
  })

  const headline = truncateText(
    settings.seo_title?.trim() ||
      settings.hero_title?.trim() ||
      "Солонгосоос шууд таны гарт хүргэнэ",
    72
  )
  const subtitle = truncateText(
    cleanTextForMeta(settings.seo_description, 140) ||
      cleanTextForMeta(settings.hero_subtitle, 140) ||
      DEFAULT_SEO_DESCRIPTION,
    140
  )
  const badgeText = truncateText(
    settings.hero_badge_text?.trim() || "Солонгос барааны онлайн дэлгүүр",
    40
  )

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "54px 64px",
          background: "linear-gradient(135deg, #271785 0%, #4e3dc7 55%, #6d28d9 100%)",
          color: "#ffffff",
          fontFamily: "NotoSans",
          position: "relative",
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "76px",
                height: "76px",
                borderRadius: "20px",
                background: "rgba(255,255,255,0.96)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "8px",
                boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
              }}
            >
              {logoUri ? (
                <img
                  src={logoUri}
                  alt={SITE_NAME}
                  width={60}
                  height={60}
                  style={{ objectFit: "contain" }}
                />
              ) : (
                <span style={{ fontSize: 36, fontWeight: 700, color: "#4e3dc7" }}>A</span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-0.5px" }}>
                {SITE_NAME}
              </span>
              <span style={{ fontSize: 18, color: "#c7d2fe", fontWeight: 400 }}>
                {badgeText}
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 22px",
              borderRadius: "999px",
              background: "rgba(255,255,255,0.16)",
              border: "1px solid rgba(255,255,255,0.28)",
              fontSize: 20,
              fontWeight: 700,
              color: "#ffffff",
            }}
          >
            anarkoreashop.mn
          </div>
        </div>

        {/* Center Hero Copy */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: headline.length > 42 ? 48 : 56,
              fontWeight: 700,
              lineHeight: 1.15,
              color: "#ffffff",
            }}
          >
            {headline}
          </div>
          <div
            style={{
              fontSize: 24,
              fontWeight: 400,
              lineHeight: 1.45,
              color: "#e0e7ff",
            }}
          >
            {subtitle}
          </div>
        </div>

        {/* Bottom Feature Badges */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "12px 22px",
              borderRadius: "14px",
              background: "rgba(255,255,255,0.14)",
              border: "1px solid rgba(255,255,255,0.22)",
              fontSize: 19,
              fontWeight: 700,
            }}
          >
            Солонгосоос шууд
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "12px 22px",
              borderRadius: "14px",
              background: "rgba(255,255,255,0.14)",
              border: "1px solid rgba(255,255,255,0.22)",
              fontSize: 19,
              fontWeight: 700,
            }}
          >
            100% Баталгаатай
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "12px 22px",
              borderRadius: "14px",
              background: "#ffffff",
              color: "#3c27c4",
              fontSize: 19,
              fontWeight: 700,
            }}
          >
            Дэлгүүр үзэх →
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "NotoSans", data: fonts.regular, style: "normal", weight: 400 },
        { name: "NotoSans", data: fonts.bold, style: "normal", weight: 700 },
      ],
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    }
  )
}

export async function renderProductOgResponse(batchId: string): Promise<Response> {
  const [batch, settings] = await Promise.all([
    db.batch.findUnique({
      where: { id: batchId },
      include: { product: true, category: true },
    }),
    getShopSettings(),
  ])

  if (!batch || !batch.isAvailableForSale) {
    return renderSiteOgResponse()
  }

  const fonts = loadOgFonts()
  const [productImgUri, logoUri] = await Promise.all([
    imageToPngDataUri(batch.product?.imageUrl, {
      width: 470,
      height: 490,
      fit: "contain",
      bg: { r: 255, g: 255, b: 255, alpha: 1 },
    }),
    imageToPngDataUri(settings.site_logo, {
      width: 80,
      height: 80,
      fit: "contain",
    }),
  ])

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

  const statusText = isClosed
    ? "Захиалга хаагдсан"
    : batch.isPreOrder
      ? "Урьдчилсан захиалга"
      : "Монголд бэлэн"

  const statusBg = isClosed ? "#e2e8f0" : batch.isPreOrder ? "#fef3c7" : "#dcfce7"
  const statusColor = isClosed ? "#475569" : batch.isPreOrder ? "#92400e" : "#166534"

  const productName = truncateText(batch.product?.name || "Бүтээгдэхүүн", 68)
  const snippet = truncateText(
    cleanTextForMeta(batch.description || batch.product?.description, 110) ||
      "Солонгосоос шууд баталгаат захиалга.",
    105
  )

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
          fontFamily: "NotoSans",
          position: "relative",
        }}
      >
        {/* Top brand accent bar */}
        <div
          style={{
            width: "100%",
            height: "10px",
            background: "linear-gradient(90deg, #3c27c4 0%, #6d28d9 100%)",
            display: "flex",
          }}
        />

        <div
          style={{
            flex: 1,
            display: "flex",
            padding: "42px 50px",
            gap: "44px",
            alignItems: "stretch",
          }}
        >
          {/* Left: Product Image Frame */}
          <div
            style={{
              width: "490px",
              height: "526px",
              borderRadius: "28px",
              background: "#ffffff",
              border: "2px solid #e2e8f0",
              boxShadow: "0 16px 40px rgba(30, 41, 59, 0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
            }}
          >
            {productImgUri ? (
              <img
                src={productImgUri}
                alt={productName}
                width={454}
                height={490}
                style={{ objectFit: "contain", borderRadius: "18px" }}
              />
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  color: "#94a3b8",
                  fontSize: 24,
                  fontWeight: 700,
                }}
              >
                Anar Korea Shop
              </div>
            )}
          </div>

          {/* Right: Product Details & Price */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              paddingTop: "6px",
              paddingBottom: "6px",
            }}
          >
            {/* Header Badges */}
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  {logoUri && (
                    <img
                      src={logoUri}
                      alt={SITE_NAME}
                      width={36}
                      height={36}
                      style={{ objectFit: "contain", borderRadius: "8px" }}
                    />
                  )}
                  <span style={{ fontSize: 22, fontWeight: 700, color: "#312e81" }}>
                    {SITE_NAME}
                  </span>
                </div>

                {batch.category?.name && (
                  <span
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: "#64748b",
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      padding: "6px 14px",
                      borderRadius: "999px",
                    }}
                  >
                    {truncateText(batch.category.name, 26)}
                  </span>
                )}
              </div>

              {/* Status + Free Cargo Pills */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "8px 16px",
                    borderRadius: "999px",
                    background: statusBg,
                    color: statusColor,
                    fontSize: 17,
                    fontWeight: 700,
                  }}
                >
                  {statusText}
                </div>
                {isFreeCargo && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      padding: "8px 16px",
                      borderRadius: "999px",
                      background: "#d1fae5",
                      color: "#065f46",
                      border: "1px solid #a7f3d0",
                      fontSize: 17,
                      fontWeight: 700,
                    }}
                  >
                    Карго 0₮ (Үнэгүй)
                  </div>
                )}
              </div>

              {/* Product Name */}
              <div
                style={{
                  fontSize: productName.length > 42 ? 32 : 38,
                  fontWeight: 700,
                  color: "#0f172a",
                  lineHeight: 1.22,
                }}
              >
                {productName}
              </div>

              {/* Description Snippet */}
              <div
                style={{
                  fontSize: 20,
                  fontWeight: 400,
                  color: "#475569",
                  lineHeight: 1.45,
                }}
              >
                {snippet}
              </div>
            </div>

            {/* Footer Price & CTA */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "#ffffff",
                border: "2px solid #e0e7ff",
                borderRadius: "22px",
                padding: "20px 26px",
                boxShadow: "0 10px 25px rgba(79, 70, 229, 0.08)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: "#64748b" }}>
                  ҮНЭ
                </span>
                <span style={{ fontSize: 48, fontWeight: 700, color: "#4338ca", lineHeight: 1.1 }}>
                  ₮{unitPrice.toLocaleString()}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: "6px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "12px 24px",
                    borderRadius: "14px",
                    background: "#4e3dc7",
                    color: "#ffffff",
                    fontSize: 20,
                    fontWeight: 700,
                  }}
                >
                  {isClosed ? "Дэлгэрэнгүй →" : "Захиалах →"}
                </div>
                <span style={{ fontSize: 14, color: "#94a3b8", fontWeight: 700 }}>
                  anarkoreashop.mn
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "NotoSans", data: fonts.regular, style: "normal", weight: 400 },
        { name: "NotoSans", data: fonts.bold, style: "normal", weight: 700 },
      ],
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    }
  )
}
