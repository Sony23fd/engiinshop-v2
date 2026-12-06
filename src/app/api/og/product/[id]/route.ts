import { NextRequest } from "next/server"
import { renderProductOgResponse } from "@/lib/og-renderers"

export const dynamic = "force-dynamic"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return renderProductOgResponse(id)
}
