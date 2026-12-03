import { getCargoBillingData } from "@/app/actions/cargo-billing-actions"
import { CargoBillingClient } from "./CargoBillingClient"
import { AlertCircle } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function CargoBillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string
    dateFrom?: string
    dateTo?: string
    statusBucket?: string
    paymentFilter?: string
    q?: string
  }>
}) {
  const sp = await searchParams
  const filters = {
    period: sp.period || "active_and_30d",
    dateFrom: sp.dateFrom || "",
    dateTo: sp.dateTo || "",
    statusBucket: sp.statusBucket || "all",
    paymentFilter: sp.paymentFilter || "all",
    q: sp.q || "",
  }

  const res = await getCargoBillingData(filters)

  if (!res.success) {
    return (
      <div className="max-w-2xl mx-auto mt-12 bg-white border border-rose-200 rounded-xl p-8 text-center space-y-2 shadow-sm">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Хандах эрхгүй эсвэл алдаа гарлаа</h2>
        <p className="text-sm text-slate-500">{res.error}</p>
      </div>
    )
  }

  return <CargoBillingClient data={res} filters={filters} />
}
