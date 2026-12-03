"use client"

import { useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2,
  Edit2,
  RotateCcw,
  Phone,
  Truck,
  Package,
  AlertTriangle,
  Download,
  Loader2,
  Tag,
  Banknote,
  Building2,
  Smartphone,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/components/ui/use-toast"
import { markOrdersCargoPaid, updateOrderCargoFee } from "@/app/actions/cargo-billing-actions"
import { formatSelectedOptions } from "@/lib/variant-utils"

interface CargoCustomerTabProps {
  groups: any[]
  defaultRatePerKg: number
}

const ITEMS_PER_PAGE = 25

function getMethodLabel(method?: string | null) {
  if (method === "CASH") return "Бэлэн"
  if (method === "BANK_TRANSFER") return "Данс 2"
  if (method === "QPAY") return "QPay"
  if (method === "FREE") return "Үнэгүй"
  return "Баталгаажсан"
}

export function CargoCustomerTab({ groups, defaultRatePerKg }: CargoCustomerTabProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [page, setPage] = useState(1)
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({})

  // Pay dialog state
  const [payDialog, setPayDialog] = useState<{
    customerName: string
    customerPhone: string
    orderIds: string[]
    suggestedAmount: number
    hasNonFinalOrders: boolean
  } | null>(null)
  const [payMethod, setPayMethod] = useState<"BANK_TRANSFER" | "CASH" | "QPAY">("BANK_TRANSFER")
  const [payAmountInput, setPayAmountInput] = useState("")
  const [alsoMarkPickedUp, setAlsoMarkPickedUp] = useState(false)
  const [payNote, setPayNote] = useState("")
  const [submittingPay, setSubmittingPay] = useState(false)

  // Edit fee dialog state
  const [editDialog, setEditDialog] = useState<{
    orderId: string
    orderNumber: number
    productName: string
    quantity: number
    cargoFee: number
    cargoFeeIsTotal: boolean
  } | null>(null)
  const [editFeeValue, setEditFeeValue] = useState("")
  const [editIsTotal, setEditIsTotal] = useState(false)
  const [submittingEdit, setSubmittingEdit] = useState(false)
  const [revertingId, setRevertingId] = useState<string | null>(null)

  const totalPages = Math.max(1, Math.ceil(groups.length / ITEMS_PER_PAGE))
  const safePage = Math.min(page, totalPages)
  const pagedGroups = useMemo(
    () => groups.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE),
    [groups, safePage]
  )

  function openPayModal(group: any, specificOrders?: any[]) {
    const targetOrders = (specificOrders || group.orders).filter(
      (o: any) => !o.cargoCalc.isPaid && !o.cargoCalc.isFreeCargo
    )
    if (targetOrders.length === 0) return

    const suggested = targetOrders.reduce((s: number, o: any) => s + o.cargoCalc.remainingFee, 0)
    const hasNonFinal = targetOrders.some((o: any) => !o.isFinal)

    setPayMethod("BANK_TRANSFER")
    setPayAmountInput(String(suggested))
    setAlsoMarkPickedUp(false)
    setPayNote("")
    setPayDialog({
      customerName: group.customerName,
      customerPhone: group.customerPhone,
      orderIds: targetOrders.map((o: any) => o.id),
      suggestedAmount: suggested,
      hasNonFinalOrders: hasNonFinal,
    })
  }

  async function handleConfirmPayment() {
    if (!payDialog) return
    setSubmittingPay(true)
    const parsedAmount = payAmountInput.trim() !== "" ? Number(payAmountInput) : null
    const res = await markOrdersCargoPaid({
      orderIds: payDialog.orderIds,
      isPaid: true,
      paymentMethod: payMethod,
      paidAmountOverride: parsedAmount,
      alsoMarkPickedUp,
      note: payNote,
    })
    setSubmittingPay(false)

    if (res.success) {
      toast({
        title: "Карго төлөгдсөнөөр бүртгэгдлээ",
        description: `${payDialog.customerName} (${payDialog.orderIds.length} захиалга)`,
      })
      setPayDialog(null)
      setSelectedByGroup({})
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  async function handleRevertPayment(orderIds: string[]) {
    if (!confirm("Энэ каргоны төлөлтийг цуцалж 'Төлөгдөөгүй' төлөвт буцаах уу?")) return
    setRevertingId(orderIds.join(","))
    const res = await markOrdersCargoPaid({ orderIds, isPaid: false })
    setRevertingId(null)
    if (res.success) {
      toast({ title: "Буцаагдлаа", description: "Төлөгдөөгүй төлөвт шилжүүллээ." })
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  function openEditModal(order: any) {
    const initialVal =
      order.cargoFee > 0 ? order.cargoFee : order.cargoCalc.unitFee > 0 ? order.cargoCalc.unitFee : 0
    setEditFeeValue(String(initialVal))
    setEditIsTotal(Boolean(order.cargoFeeIsTotal))
    setEditDialog({
      orderId: order.id,
      orderNumber: order.orderNumber,
      productName: order.productName,
      quantity: order.quantity,
      cargoFee: order.cargoFee,
      cargoFeeIsTotal: order.cargoFeeIsTotal,
    })
  }

  async function handleSaveCargoFee(e: React.FormEvent) {
    e.preventDefault()
    if (!editDialog) return
    setSubmittingEdit(true)
    const res = await updateOrderCargoFee({
      orderId: editDialog.orderId,
      cargoFee: Number(editFeeValue || 0),
      cargoFeeIsTotal: editIsTotal,
    })
    setSubmittingEdit(false)
    if (res.success) {
      toast({ title: "Хадгалагдлаа", description: `#${editDialog.orderNumber} карго үнэ шинэчлэгдлээ.` })
      setEditDialog(null)
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  function toggleOrderInGroup(groupKey: string, orderId: string) {
    setSelectedByGroup((prev) => {
      const curr = prev[groupKey] || []
      const next = curr.includes(orderId) ? curr.filter((x) => x !== orderId) : [...curr, orderId]
      return { ...prev, [groupKey]: next }
    })
  }

  function exportCustomersCsv() {
    const headers = [
      "Харилцагчийн нэр",
      "Утас",
      "Захиалгын тоо",
      "Нийт ширхэг",
      "Нийт жин (кг)",
      "Нийт карго (₮)",
      "Төлсөн (₮)",
      "Авах үлдэгдэл (₮)",
      "Үнэ дутуу эсэх",
      "Хүргэлттэй эсэх",
    ]
    const rows = groups.map((g) => [
      g.customerName || "",
      g.customerPhone || "",
      g.totalOrders,
      g.totalQuantity,
      g.totalWeightKg,
      g.totalCargoFee,
      g.paidCargoFee,
      g.remainingCargoFee,
      g.hasUnpriced ? "Тийм" : "Үгүй",
      g.wantsDelivery ? "Тийм" : "Үгүй",
    ])
    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `cargo_customers_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (groups.length === 0) {
    return (
      <div className="bg-white rounded-xl border p-12 text-center shadow-sm">
        <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-slate-600 font-semibold">Сонгосон шүүлтүүрт тохирох захиалга олдсонгүй.</p>
        <p className="text-xs text-slate-400 mt-1">Шүүлтүүр эсвэл хугацааны хүрээг өөрчилж шалгана уу.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-xl border shadow-2xs">
        <p className="text-sm text-slate-600">
          Нийт <strong className="text-slate-900">{groups.length}</strong> харилцагч{" "}
          <span className="text-xs text-slate-400">(Хуудас {safePage} / {totalPages})</span>
        </p>
        <Button variant="outline" size="sm" onClick={exportCustomersCsv} className="gap-1.5 text-xs font-semibold">
          <Download className="w-3.5 h-3.5" /> Авлага CSV татах
        </Button>
      </div>

      <div className="space-y-4">
        {pagedGroups.map((group) => {
          const unpaidOrders = group.orders.filter(
            (o: any) => !o.cargoCalc.isPaid && !o.cargoCalc.isFreeCargo
          )
          const paidOrders = group.orders.filter(
            (o: any) => o.cargoCalc.isPaid && !o.cargoCalc.isFreeCargo
          )
          const selectedIds = selectedByGroup[group.customerKey] || []
          const selectedUnpaidOrders = unpaidOrders.filter((o: any) => selectedIds.includes(o.id))

          return (
            <div
              key={group.customerKey}
              className={`bg-white rounded-xl border shadow-sm overflow-hidden border-l-4 ${
                group.allPaid
                  ? "border-l-emerald-500"
                  : group.hasArrivedInUb && group.remainingCargoFee > 0
                  ? "border-l-amber-500"
                  : group.hasUnpriced
                  ? "border-l-rose-500"
                  : "border-l-indigo-400"
              }`}
            >
              {/* Customer Header */}
              <div className="bg-slate-50/80 border-b px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-base">{group.customerName}</span>
                    <span className="inline-flex items-center gap-1 bg-indigo-100 text-indigo-800 text-xs px-2 py-0.5 rounded font-mono font-bold">
                      <Phone className="w-3 h-3" />
                      {group.customerPhone || "Утасгүй"}
                    </span>
                    {group.hasArrivedInUb && (
                      <span className="text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                        📍 УБ-т ирсэн ачаатай
                      </span>
                    )}
                    {group.wantsDelivery && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                        <Truck className="w-3 h-3" />
                        Хүргэлт ({group.deliveryFee.toLocaleString()}₮ — {group.deliveryFeePaid ? "Төлсөн" : "Шалгагдаж буй"})
                      </span>
                    )}
                    {group.allPaid && !group.allFreeCargo && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" /> Бүрэн төлөгдсөн
                      </span>
                    )}
                    {group.allFreeCargo && (
                      <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                        ✈️ Карго үнэгүй / Үнэд орсон
                      </span>
                    )}
                    {group.hasUnpriced && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
                        <AlertTriangle className="w-3 h-3" /> Жин/Үнэ дутуу
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                    <span>Бараа: <strong>{group.totalOrders}</strong> мөр ({group.totalQuantity} ш)</span>
                    <span>Нийт жин: <strong>{group.totalWeightKg} кг</strong></span>
                    {group.transactionRefs?.length > 0 && (
                      <span className="font-mono text-[11px] text-slate-400">
                        Ref: {group.transactionRefs.slice(0, 2).join(", ")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Group Financials & Bulk Pay Action */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-3 bg-white border rounded-lg px-3 py-1.5 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Нийт карго</span>
                      <span className="font-bold text-slate-800">{group.totalCargoFee.toLocaleString()}₮</span>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div>
                      <span className="text-slate-400 block text-[10px]">Төлсөн</span>
                      <span className="font-bold text-emerald-700">{group.paidCargoFee.toLocaleString()}₮</span>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div>
                      <span className="text-slate-400 block text-[10px]">Авах үлдэгдэл</span>
                      <span className={`font-black text-sm ${group.remainingCargoFee > 0 ? "text-amber-700" : "text-slate-400"}`}>
                        {group.remainingCargoFee.toLocaleString()}₮
                      </span>
                    </div>
                  </div>

                  {selectedUnpaidOrders.length > 0 ? (
                    <Button
                      size="sm"
                      onClick={() => openPayModal(group, selectedUnpaidOrders)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                      Сонгосон ({selectedUnpaidOrders.length}) төлөгдсөн болгох
                    </Button>
                  ) : unpaidOrders.length > 0 ? (
                    <Button
                      size="sm"
                      onClick={() => openPayModal(group)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs h-9"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                      Бүгдийг төлөгдсөн болгох ({group.remainingCargoFee.toLocaleString()}₮)
                    </Button>
                  ) : null}

                  {unpaidOrders.length === 0 && paidOrders.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={revertingId === paidOrders.map((o: any) => o.id).join(",")}
                      onClick={() => handleRevertPayment(paidOrders.map((o: any) => o.id))}
                      className="text-xs text-slate-600 h-9"
                    >
                      <RotateCcw className="w-3.5 h-3.5 mr-1" /> Төлбөр буцаах
                    </Button>
                  )}
                </div>
              </div>

              {/* Orders Table inside Group */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/50 border-b text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2 w-8"></th>
                      <th className="px-3 py-2">Бараа / Сонголт</th>
                      <th className="px-3 py-2">Төлөв</th>
                      <th className="px-3 py-2 text-right">Тоо / Жин</th>
                      <th className="px-3 py-2 text-right">Тооцоолол</th>
                      <th className="px-3 py-2 text-right">Карго дүн</th>
                      <th className="px-3 py-2">Төлбөр</th>
                      <th className="px-4 py-2 text-right">Үйлдэл</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.orders.map((order: any) => {
                      const calc = order.cargoCalc
                      const isChecked = selectedIds.includes(order.id)
                      return (
                        <tr key={order.id} className={isChecked ? "bg-indigo-50/30" : "hover:bg-slate-50/50"}>
                          <td className="px-4 py-2.5">
                            {!calc.isPaid && !calc.isFreeCargo && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleOrderInGroup(group.customerKey, order.id)}
                                className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2.5 max-w-[260px]">
                            <div className="font-semibold text-slate-800 truncate">{order.productName}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                              <span className="font-mono">#{order.orderNumber}</span>
                              <span>· Багц #{order.batchNumber}</span>
                              {order.selectedOptions && Object.keys(order.selectedOptions).length > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                  <Tag className="w-2.5 h-2.5" />
                                  {formatSelectedOptions(order.selectedOptions)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                order.readyInUb
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : order.isFinal
                                  ? "bg-slate-100 text-slate-700 border-slate-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }`}
                            >
                              {order.statusName}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <span className="font-bold text-slate-800">{order.quantity} ш</span>
                            <span className="block text-[10px] text-slate-400">
                              {calc.weight > 0 ? `${calc.totalWeight} кг` : "Жин 0"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-500">
                            {calc.status === "FREE" && <span className="text-emerald-600 font-semibold">Үнэгүй</span>}
                            {calc.status === "CUSTOM" && (
                              <span>{calc.isTotalOverride ? "Нийт тусгай дүн" : `${calc.unitFee.toLocaleString()}₮ × ${order.quantity}`}</span>
                            )}
                            {calc.status === "WEIGHT_BASED" && (
                              <span>
                                {calc.weight}кг × {calc.ratePerKg.toLocaleString()}₮
                                {calc.rateSource === "GLOBAL" ? " (Ерөнхий)" : ""}
                              </span>
                            )}
                            {calc.status === "UNPRICED" && (
                              <span className="text-rose-600 font-semibold">
                                {defaultRatePerKg > 0 && calc.weight === 0 ? "Жин 0" : "Жин/тариф дутуу"}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold whitespace-nowrap">
                            {calc.isFreeCargo ? (
                              <span className="text-emerald-700">0₮</span>
                            ) : calc.needsPricing ? (
                              <span className="text-rose-600">—</span>
                            ) : (
                              <span className="text-slate-900">{calc.totalFee.toLocaleString()}₮</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {calc.isFreeCargo ? (
                              <span className="text-emerald-700 font-medium">Карго орсон</span>
                            ) : calc.isPaid ? (
                              <div>
                                <span className="text-emerald-700 font-bold">
                                  ✓ {calc.paidAmount.toLocaleString()}₮ ({getMethodLabel(order.cargoPaymentMethod)})
                                </span>
                                {order.cargoPaidAt && (
                                  <span className="block text-[10px] text-slate-400">
                                    {new Date(order.cargoPaidAt).toLocaleDateString("mn-MN", {
                                      timeZone: "Asia/Ulaanbaatar",
                                    })}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-amber-700 font-bold">Төлөгдөөгүй</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            {!calc.isFreeCargo && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditModal(order)}
                                className="h-7 px-2 text-xs text-slate-600 hover:text-indigo-700"
                                title="Карго үнэ засах"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {!calc.isFreeCargo && !calc.isPaid && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openPayModal(group, [order])}
                                className="h-7 px-2 text-[11px] font-bold text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              >
                                Төлсөн
                              </Button>
                            )}
                            {!calc.isFreeCargo && calc.isPaid && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRevertPayment([order.id])}
                                className="h-7 px-2 text-[11px] text-slate-400 hover:text-rose-600"
                                title="Төлбөр буцаах"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Өмнөх
          </Button>
          <span className="text-sm font-medium text-slate-600">
            Хуудас {safePage} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Дараах
          </Button>
        </div>
      )}

      {/* Confirm Payment Dialog */}
      <Dialog open={!!payDialog} onOpenChange={(o) => !o && setPayDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Карго төлбөр баталгаажуулах</DialogTitle>
            <DialogDescription>
              {payDialog?.customerName} ({payDialog?.customerPhone}) — {payDialog?.orderIds.length} захиалга
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">Төлбөр хүлээн авсан хэлбэр</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod("BANK_TRANSFER")}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-bold transition-all ${
                    payMethod === "BANK_TRANSFER"
                      ? "bg-indigo-50 border-indigo-500 text-indigo-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  Карго данс (2)
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod("CASH")}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-bold transition-all ${
                    payMethod === "CASH"
                      ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  Бэлнээр
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod("QPAY")}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-bold transition-all ${
                    payMethod === "QPAY"
                      ? "bg-blue-50 border-blue-500 text-blue-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  QPay
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Бодит орсон дүн (₮) <span className="text-slate-400 font-normal">(Тооцогдсон: {payDialog?.suggestedAmount.toLocaleString()}₮)</span>
              </label>
              <Input
                type="number"
                min="0"
                step="100"
                value={payAmountInput}
                onChange={(e) => setPayAmountInput(e.target.value)}
                className="font-bold text-base"
              />
            </div>

            {payDialog?.hasNonFinalOrders && (
              <label className="flex items-center gap-2 p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoMarkPickedUp}
                  onChange={(e) => setAlsoMarkPickedUp(e.target.checked)}
                  className="rounded border-emerald-400 text-emerald-600"
                />
                Салбар дээр өөрөө ирж авсан → Захиалгын төлөвийг хамт "Өөрөө ирж авсан" болгох
              </label>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 block">Тэмдэглэл (заавал биш)</label>
              <Input
                placeholder="Шилжүүлгийн огноо эсвэл тайлбар..."
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog(null)}>
              Болих
            </Button>
            <Button
              disabled={submittingPay}
              onClick={handleConfirmPayment}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {submittingPay ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1.5" />}
              Төлөгдсөнөөр батлах
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Order Cargo Fee Dialog */}
      <Dialog open={!!editDialog} onOpenChange={(o) => !o && setEditDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Карго үнэ засах</DialogTitle>
            <DialogDescription>
              #{editDialog?.orderNumber} — {editDialog?.productName} ({editDialog?.quantity} ш)
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCargoFee} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">Карго үнийн дүн (₮)</label>
              <Input
                type="number"
                min="0"
                step="100"
                value={editFeeValue}
                onChange={(e) => setEditFeeValue(e.target.value)}
                required
              />
              <p className="text-[11px] text-slate-400">
                0 гэж хадгалбал жин × багцын/ерөнхий тарифаар автоматаар бодно.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editIsTotal}
                onChange={(e) => setEditIsTotal(e.target.checked)}
                className="rounded border-slate-300"
              />
              Энэ дүн нь бүх {editDialog?.quantity} ширхэгийн нийт уут/багцын үнэ (чагтлахгүй бол × {editDialog?.quantity} ш үржинэ)
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditDialog(null)}>
                Болих
              </Button>
              <Button type="submit" disabled={submittingEdit} className="bg-indigo-600 hover:bg-indigo-700">
                {submittingEdit && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                Хадгалах
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
