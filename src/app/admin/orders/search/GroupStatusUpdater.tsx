"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { updateBatchOrderStatusesByIds } from "@/app/actions/order-actions"
import { calculateOrderCargo } from "@/lib/cargo-utils"
import { Loader2 } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { RejectionDialog } from "@/components/admin/RejectionDialog"

export function GroupStatusUpdater({
  selectedOrderIds,
  selectedOrders = [],
  defaultRatePerKg = 0,
  statuses,
  onUpdated
}: {
  selectedOrderIds: string[]
  selectedOrders?: any[]
  defaultRatePerKg?: number
  statuses: any[]
  onUpdated: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [selectedStatus, setSelectedStatus] = useState("")
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false)
  const [confirmCargoPaid, setConfirmCargoPaid] = useState(true)
  const [cargoPaymentMethod, setCargoPaymentMethod] = useState<"CASH" | "BANK_TRANSFER">("BANK_TRANSFER")
  const { toast } = useToast()

  const targetStatus = statuses.find(s => s.id === selectedStatus)
  const isToPickedUp = targetStatus?.name === "Өөрөө ирж авсан"
  const unpaidCargoTotal = selectedOrders.reduce((sum, o) => {
    const calc = calculateOrderCargo(o, defaultRatePerKg)
    return sum + calc.remainingFee
  }, 0)

  async function executeBulkUpdate(reason?: string) {
    setLoading(true)
    const res = await updateBatchOrderStatusesByIds(selectedOrderIds, selectedStatus, reason, {
      confirmCargoPaid: isToPickedUp && unpaidCargoTotal > 0 ? confirmCargoPaid : undefined,
      cargoPaymentMethod: isToPickedUp && unpaidCargoTotal > 0 && confirmCargoPaid ? cargoPaymentMethod : undefined,
    })
    setLoading(false)

    if (res.success) {
      const skippedMsg = res.skippedFinalCount ? ` (${res.skippedFinalCount} дууссан захиалга хамгаалагдаж алгасагдсан)` : ""
      toast({ 
        title: "Амжилттай", 
        description: `Сонгогдсон ${res.count ?? selectedOrderIds.length} захиалгын төлөв өөрчлөгдлөө.${skippedMsg}` 
      })
      setSelectedStatus("")
      onUpdated()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  async function handleBulkUpdate(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedStatus) {
      toast({ variant: "destructive", title: "Төлөв сонгоно уу", description: "Жагсаалтаас аль нэг төлөвийг сонгоно уу." })
      return
    }
    if (selectedOrderIds.length === 0) {
      toast({ variant: "destructive", title: "Захиалга сонгоно уу", description: "Өөрчлөх захиалгуудаа Checkbox-оор сонгоно уу." })
      return
    }

    const targetStatus = statuses.find(s => s.id === selectedStatus)
    if (targetStatus?.name === "Цуцлагдсан") {
      setIsRejectModalOpen(true)
    } else {
      executeBulkUpdate()
    }
  }

  return (
    <form onSubmit={handleBulkUpdate} className="flex flex-wrap items-center gap-3 w-full sm:w-auto p-3 bg-indigo-50/50 rounded-lg border border-indigo-100">
      <span className="text-sm font-semibold text-indigo-800 whitespace-nowrap">
        {selectedOrderIds.length} ш сонгогдсон
      </span>
      <select 
        value={selectedStatus}
        onChange={(e) => setSelectedStatus(e.target.value)}
        className="rounded-md border border-indigo-200 bg-white px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-400 min-w-[150px] shadow-sm"
      >
        <option value="">-- Төлөв рүү шилжүүлэх --</option>
        {statuses?.map((s: any) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      {isToPickedUp && unpaidCargoTotal > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 text-xs">
          <label className="flex items-center gap-1.5 font-semibold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmCargoPaid}
              onChange={(e) => setConfirmCargoPaid(e.target.checked)}
              className="rounded border-amber-400 text-emerald-600"
            />
            Карго ({unpaidCargoTotal.toLocaleString()}₮) төлөгдсөн
          </label>
          {confirmCargoPaid && (
            <select
              value={cargoPaymentMethod}
              onChange={(e) => setCargoPaymentMethod(e.target.value as "CASH" | "BANK_TRANSFER")}
              className="border border-amber-200 bg-white rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
            >
              <option value="BANK_TRANSFER">Данс 2</option>
              <option value="CASH">Бэлэн</option>
            </select>
          )}
        </div>
      )}
      <Button 
        type="submit" 
        disabled={loading || selectedOrderIds.length === 0 || !selectedStatus} 
        size="sm" 
        className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm transition-colors"
      >
        {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
        Хадгалах
      </Button>

      <RejectionDialog 
        isOpen={isRejectModalOpen}
        onClose={() => setIsRejectModalOpen(false)}
        onConfirm={executeBulkUpdate}
        isLoading={loading}
        title={`${selectedOrderIds.length} захиалга цуцлах`}
      />
    </form>
  )
}
