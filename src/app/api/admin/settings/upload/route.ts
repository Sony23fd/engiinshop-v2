import { NextRequest, NextResponse } from "next/server"
import { writeFile, mkdir } from "fs/promises"
import { join } from "path"
import { getSession } from "@/lib/session"

const EXT_MAP: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session.isLoggedIn || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get("file") as File

    if (!file) {
      return NextResponse.json({ error: "File is required" }, { status: 400 })
    }

    const isImage = file.type.startsWith("image/")
    if (!isImage) {
      return NextResponse.json({ error: "Only image files are allowed" }, { status: 400 })
    }

    const maxSize = 5 * 1024 * 1024 // 5MB limit
    if (file.size > maxSize) {
      return NextResponse.json({ error: "Зургийн хэмжээ 5MB-аас хэтрэхгүй байх ёстой" }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const ext = EXT_MAP[file.type] || ".png"
    const filename = `setting-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`

    try {
      const uploadDir = join(process.cwd(), "public", "uploads", "settings")
      await mkdir(uploadDir, { recursive: true })
      await writeFile(join(uploadDir, filename), buffer)
      return NextResponse.json({ success: true, url: `/uploads/settings/${filename}` })
    } catch {
      const base64String = `data:${file.type};base64,${buffer.toString("base64")}`
      return NextResponse.json({ success: true, url: base64String })
    }
  } catch (e) {
    console.error("Settings upload error:", e)
    return NextResponse.json({ error: "Upload failed" }, { status: 500 })
  }
}
