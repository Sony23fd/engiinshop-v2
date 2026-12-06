import { getShopSettings } from "@/app/actions/settings-actions"
import type { Metadata } from "next"
import { CartClient } from "./CartClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Таны сагс & Захиалга",
  description: "Сонгосон бараагаа баталгаажуулж захиалгаа өгнө үү.",
  robots: { index: false, follow: false },
}

export default async function CartPage() {
  const settings = await getShopSettings()
  return (
    <CartClient
      termsOfService={settings.terms_of_service}
      deliveryTerms={settings.delivery_terms}
      qpayEnabled={settings.qpay_enabled === "true"}
      globalDeliveryFee={Number(settings.delivery_fee || 0)}
      deliveryScheduleDays={settings.delivery_schedule_days || "3,6"}
    />
  )
}
