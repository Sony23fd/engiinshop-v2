import { getOrderStatuses } from "@/app/actions/order-status-actions"
import { getShopSettings } from "@/app/actions/settings-actions"
import SearchClient from "./SearchClient"

export const dynamic = "force-dynamic"

export default async function OrdersSearchPage() {
  const [{ statuses }, settings] = await Promise.all([
    getOrderStatuses(),
    getShopSettings()
  ])

  const serializedStatuses = statuses ? JSON.parse(JSON.stringify(statuses)) : []
  const defaultRatePerKg = Number(settings.cargo_rate_per_kg || 0)

  return (
    <SearchClient statuses={serializedStatuses} defaultRatePerKg={defaultRatePerKg} />
  )
}
