"use client"

import { useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, Loader2, Save, Search, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useToast } from "@/components/ui/use-toast"
import { bulkUpdateBatchCargoPricing } from "@/app/actions/cargo-billing-actions"

interface CargoBatchPricingTabProps {
  batches: any[]
  defaultRatePerKg: number
}

type BatchSubFilter = "needs_pricing" | "free_suspects" | "plus_cargo" | "all"

export function CargoBatchPricingTab({ batches, defaultRatePerKg }: CargoBatchPricingTabProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [subFilter, setSubFilter] = useState<BatchSubFilter>("needs_pricing")
  const [search, setSearch] = useState("")
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkRateInput, setBulkRateInput] = useState("")
  const [saving, setSaving] = useState(false)

  // Track edits per batchId: { weight, cargoFeeStatus, isFreeCargo }
  const [drafts, setDrafts] = useState<Record<string, { weight: string; cargoFeeStatus: string; isFreeCargo: boolean }>>({})

  function getDraft(batch: any) {
    return (
      drafts[batch.id] || {
        weight: String(batch.weight || 0),
        cargoFeeStatus: String(batch.cargoFeeStatus || ""),
        isFreeCargo: Boolean(batch.isFreeCargo),
      }
    )
  }

  function updateDraft(batch: any, patch: Partial<{ weight: string; cargoFeeStatus: string; isFreeCargo: boolean }>) {
    setDrafts((prev) => ({
      ...prev,
      [batch.id]: {
        ...getDraft(batch),
        ...patch,
      },
    }))
  }

  const counts = useMemo(() => {
    return {
      needsPricing: batches.filter((b) => b.needsPricing && b.orderCount > 0).length,
      freeSuspects: batches.filter((b) => b.hasCargoIncludedKeyword && !b.isFreeCargo).length,
      plusCargo: batches.filter((b) => b.hasPlusCargoKeyword).length,
      all: batches.length,
    }
  }, [batches])

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase()
    return batches.filter((b) => {
      if (subFilter === "needs_pricing" && !(b.needsPricing && b.orderCount > 0)) return false
      if (subFilter === "free_suspects" && !(b.hasCargoIncludedKeyword && !b.isFreeCargo)) return false
      if (subFilter === "plus_cargo" && !b.hasPlusCargoKeyword) return false

      if (q) {
        const hay = `${b.productName} ${b.batchNumber} ${b.categoryName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [batches, subFilter, search])

  const dirtyBatchIds = Object.keys(drafts)

  async function saveBatchUpdates(targetIds: string[]) {
    if (targetIds.length === 0) return
    const batchMap = new Map(batches.map((b) => [b.id, b]))
    const payload = targetIds
      .map((id) => {
        const b = batchMap.get(id)
        if (!b) return null
        const d = getDraft(b)
        return {
          batchId: id,
          weight: Number(d.weight || 0),
          cargoFeeStatus: d.cargoFeeStatus,
          isFreeCargo: d.isFreeCargo,
        }
      })
      .filter(Boolean) as any[]

    setSaving(true)
    const res = await bulkUpdateBatchCargoPricing(payload)
    setSaving(false)

    if (res.success) {
      toast({
        title: "Шинэчлэгдлээ",
        description: `${payload.length} багцын жин/тариф амжилттай хадгалагдлаа.`,
      })
      setDrafts((prev) => {
        const next = { ...prev }
        targetIds.forEach((id) => delete next[id])
        return next
      })
      setSelectedIds([])
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  async function handleBulkMarkFree() {
    if (selectedIds.length === 0) return
    setSaving(true)
    const res = await bulkUpdateBatchCargoPricing(
      selectedIds.map((batchId) => ({ batchId, isFreeCargo: true }))
    )
    setSaving(false)
    if (res.success) {
      toast({
        title: "Карго үнэгүй болголоо",
        description: `${selectedIds.length} багц 'Карго үнэгүй / Үнэд орсон' төлөвт шилжлээ.`,
      })
      setSelectedIds([])
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  async function handleBulkApplyRate() {
    if (selectedIds.length === 0 || !bulkRateInput.trim()) return
    setSaving(true)
    const res = await bulkUpdateBatchCargoPricing(
      selectedIds.map((batchId) => ({ batchId, cargoFeeStatus: bulkRateInput.trim() }))
    )
    setSaving(false)
    if (res.success) {
      toast({
        title: "Тариф шинэчлэгдлээ",
        description: `${selectedIds.length} багцад ${Number(bulkRateInput).toLocaleString()}₮/кг тариф оноогдлоо.`,
      })
      setBulkRateInput("")
      setSelectedIds([])
      router.refresh()
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: res.error || "Алдаа гарлаа" })
    }
  }

  const visibleIds = filteredBatches.map((b) => b.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))

  return (
    <div className="space-y-4">
      {/* Sub-filter & Save Bar */}
      <div className="bg-white p-4 rounded-xl border shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubFilter("needs_pricing")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                subFilter === "needs_pricing"
                  ? "bg-rose-600 text-white border-rose-600"
                  : "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Жин/Тариф дутуу ({counts.needsPricing})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("free_suspects")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                subFilter === "free_suspects"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              &quot;Карго орсон&quot; сэжигтэй ({counts.freeSuspects})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("plus_cargo")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                subFilter === "plus_cargo"
                  ? "bg-amber-600 text-white border-amber-600"
                  : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
              }`}
            >
              +Карго бараа ({counts.plusCargo})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                subFilter === "all"
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              Бүх багцууд ({counts.all})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Бараа, багц хайх..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 text-xs w-[210px]"
              />
            </div>
            {dirtyBatchIds.length > 0 && (
              <Button
                size="sm"
                disabled={saving}
                onClick={() => saveBatchUpdates(dirtyBatchIds)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold h-8 text-xs"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}
                Өөрчилсөн {dirtyBatchIds.length} багцыг хадгалах
              </Button>
            )}
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 bg-indigo-50/50 p-2.5 rounded-lg">
            <span className="text-xs font-bold text-indigo-900">{selectedIds.length} багц сонгосон:</span>
            <Button
              size="sm"
              disabled={saving}
              onClick={handleBulkMarkFree}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 font-bold"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              Карго үнэгүй (Үнэд орсон) болгох
            </Button>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min="0"
                step="100"
                placeholder="Тариф ₮/кг"
                value={bulkRateInput}
                onChange={(e) => setBulkRateInput(e.target.value)}
                className="w-28 h-7 text-xs bg-white"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={saving || !bulkRateInput.trim()}
                onClick={handleBulkApplyRate}
                className="h-7 text-xs font-bold"
              >
                Тариф оноох
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border shadow-sm overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 w-8">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={() => setSelectedIds(allVisibleSelected ? [] : visibleIds)}
                  className="rounded border-slate-300"
                />
              </th>
              <th className="px-3 py-3">Багц & Бараа</th>
              <th className="px-3 py-3 text-center">Захиалга</th>
              <th className="px-3 py-3 text-right">Жин (кг)</th>
              <th className="px-3 py-3 text-right">Тариф (₮/кг)</th>
              <th className="px-3 py-3 text-center">Үнэгүй</th>
              <th className="px-3 py-3 text-right">1 ш карго</th>
              <th className="px-4 py-3 text-right">Хадгалах</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredBatches.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                  Энэ шүүлтүүрт багц олдсонгүй.
                </td>
              </tr>
            ) : (
              filteredBatches.slice(0, 150).map((batch) => {
                const draft = getDraft(batch)
                const isDirty = Boolean(drafts[batch.id])
                const weightNum = Math.max(0, Number(draft.weight || 0))
                const rateNum = Math.max(0, Number(draft.cargoFeeStatus || 0)) || defaultRatePerKg
                const previewFee = draft.isFreeCargo ? 0 : Math.round(weightNum * rateNum)

                return (
                  <tr key={batch.id} className={isDirty ? "bg-indigo-50/30" : "hover:bg-slate-50/60"}>
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(batch.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(batch.id) ? prev.filter((x) => x !== batch.id) : [...prev, batch.id]
                          )
                        }
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="px-3 py-2.5 max-w-[280px]">
                      <div className="font-semibold text-slate-800 truncate">{batch.productName}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                        <span className="font-mono font-bold text-slate-600">#{batch.batchNumber}</span>
                        <span>· {batch.categoryName}</span>
                        {batch.hasCargoIncludedKeyword && !draft.isFreeCargo && (
                          <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                            &quot;карго орсон&quot;
                          </span>
                        )}
                        {batch.hasPlusCargoKeyword && (
                          <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                            +КАРГО
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center font-bold text-slate-700">{batch.orderCount}</td>
                    <td className="px-3 py-2.5 text-right">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.weight}
                        onChange={(e) => updateDraft(batch, { weight: e.target.value })}
                        className="w-20 h-7 text-xs text-right ml-auto bg-white"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Input
                        type="number"
                        step="100"
                        min="0"
                        placeholder={defaultRatePerKg > 0 ? String(defaultRatePerKg) : "0"}
                        value={draft.cargoFeeStatus}
                        onChange={(e) => updateDraft(batch, { cargoFeeStatus: e.target.value })}
                        className="w-24 h-7 text-xs text-right ml-auto bg-white"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={draft.isFreeCargo}
                        onChange={(e) => updateDraft(batch, { isFreeCargo: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold whitespace-nowrap">
                      {draft.isFreeCargo ? (
                        <span className="text-emerald-700">Үнэгүй (0₮)</span>
                      ) : previewFee > 0 ? (
                        <span className="text-slate-900">{previewFee.toLocaleString()}₮</span>
                      ) : (
                        <span className="text-rose-600">Тодорхойгүй</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isDirty && (
                        <Button
                          size="sm"
                          disabled={saving}
                          onClick={() => saveBatchUpdates([batch.id])}
                          className="h-7 px-2.5 text-[11px] bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                          Хадгалах
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
