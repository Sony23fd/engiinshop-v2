"use client"
import { useState } from "react"
import { RefreshCcw, Loader2, CheckCircle2 } from "lucide-react"
import { restoreGroupOrder } from "@/app/actions/order-actions"
import { markOrdersCargoPaid } from "@/app/actions/cargo-billing-actions"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/use-toast"

export function GroupPickedUpActions({
  orderIds,
  unpaidOrderIds = [],
  unpaidCargoAmount = 0,
}: {
  orderIds: string[]
  unpaidOrderIds?: string[]
  unpaidCargoAmount?: number
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [restoring, setRestoring] = useState(false)
  const [paying, setPaying] = useState(false)
  const [method, setMethod] = useState<"BANK_TRANSFER" | "CASH">("BANK_TRANSFER")

  async function handleMarkCargoPaid() {
    if (unpaidOrderIds.length === 0) return
    setPaying(true)
    const res = await markOrdersCargoPaid({
      orderIds: unpaidOrderIds,
      isPaid: true,
      paymentMethod: method,
    })
    setPaying(false)
    if (res.success) {
      toast({
        title: "Карго төлөгдлөө",
        description: `${unpaidCargoAmount.toLocaleString()}₮ төлбөр бүртгэгдэж тайланд туслаа.`,
      })
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  async function handleRestore() {
    if (!confirm(`Энэ хэрэглэгчийн ${orderIds.length} захиалгыг буцааж сэргээх үү (Алдаатай дарсан бол)?`)) return
    setRestoring(true)
    const res = await restoreGroupOrder(orderIds)
    setRestoring(false)
    if (res.success) {
      toast({ title: "Сэргээгдлээ", description: "Захиалгууд хүлээгдэж буй дараалал руу орлоо." })
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {unpaidOrderIds.length > 0 && unpaidCargoAmount > 0 && (
        <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as "BANK_TRANSFER" | "CASH")}
            className="text-xs bg-white border border-amber-200 rounded px-2 py-1 text-slate-700 font-medium"
          >
            <option value="BANK_TRANSFER">Данс 2 (Шилжүүлэг)</option>
            <option value="CASH">Салбарт бэлнээр</option>
          </select>
          <button
            onClick={handleMarkCargoPaid}
            disabled={paying}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 rounded-md font-bold text-xs transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {paying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Карго төлөгдсөн ({unpaidCargoAmount.toLocaleString()}₮)
          </button>
        </div>
      )}
      <button
        onClick={handleRestore}
        disabled={restoring}
        className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 px-4 py-2 rounded-lg font-semibold text-sm transition-colors disabled:opacity-60 whitespace-nowrap"
      >
        {restoring ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCcw className="w-4 h-4" />}
        {orderIds.length > 1 ? `${orderIds.length} ширхэгийг буцаах` : "Буцаах (Алдаатай бол)"}
      </button>
    </div>
  )
}
