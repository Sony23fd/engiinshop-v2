import { readFileSync, existsSync } from "fs"
import { join } from "path"
import sharp from "sharp"
import { getSiteUrl } from "./seo-utils"

export const OG_SIZE = { width: 1200, height: 630 }

let cachedFonts: {
  regular: Buffer
  bold: Buffer
} | null = null

export function loadOgFonts() {
  if (cachedFonts) return cachedFonts
  const fontsDir = join(process.cwd(), "src", "assets", "fonts")
  const regular = readFileSync(join(fontsDir, "NotoSans-Regular.ttf"))
  const bold = readFileSync(join(fontsDir, "NotoSans-Bold.ttf"))
  cachedFonts = { regular, bold }
  return cachedFonts
}

async function resolveImageBuffer(src?: string | null): Promise<Buffer | null> {
  if (!src || typeof src !== "string") return null
  const trimmed = src.trim()
  if (!trimmed) return null

  if (trimmed.startsWith("data:")) {
    const commaIdx = trimmed.indexOf(",")
    if (commaIdx === -1) return null
    const base64Part = trimmed.slice(commaIdx + 1)
    try {
      return Buffer.from(base64Part, "base64")
    } catch {
      return null
    }
  }

  if (trimmed.startsWith("/")) {
    const cleanRel = trimmed.replace(/^\/+/, "")
    const diskPath = join(process.cwd(), "public", cleanRel)
    if (existsSync(diskPath)) {
      try {
        return readFileSync(diskPath)
      } catch {
        return null
      }
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 4000)
      const res = await fetch(`${getSiteUrl()}/${cleanRel}`, { signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) return null
      return Buffer.from(await res.arrayBuffer())
    } catch {
      return null
    }
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 4000)
      const res = await fetch(trimmed, { signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) return null
      return Buffer.from(await res.arrayBuffer())
    } catch {
      return null
    }
  }

  return null
}

export async function imageToPngDataUri(
  src?: string | null,
  options: { width: number; height: number; fit?: "contain" | "cover"; bg?: { r: number; g: number; b: number; alpha: number } } = {
    width: 520,
    height: 520,
    fit: "contain",
  }
): Promise<string | null> {
  const buf = await resolveImageBuffer(src)
  if (!buf) return null

  try {
    const out = await sharp(buf)
      .resize(options.width, options.height, {
        fit: options.fit || "contain",
        background: options.bg || { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .png()
      .toBuffer()
    return `data:image/png;base64,${out.toString("base64")}`
  } catch {
    return null
  }
}

export async function renderCustomBannerPngBuffer(src?: string | null): Promise<Buffer | null> {
  const buf = await resolveImageBuffer(src)
  if (!buf) return null

  try {
    return await sharp(buf)
      .resize(OG_SIZE.width, OG_SIZE.height, {
        fit: "cover",
        position: "centre",
      })
      .png()
      .toBuffer()
  } catch {
    return null
  }
}
