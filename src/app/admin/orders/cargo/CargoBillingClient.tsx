"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Calculator,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Truck,
  Users,
  Scale,
  BarChart3,
  Search,
  Settings,
  Building2,
  Plane,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CargoCustomerTab } from "./CargoCustomerTab"
import { CargoBatchPricingTab } from "./CargoBatchPricingTab"
import { CargoReportsTab } from "./CargoReportsTab"

interface CargoBillingClientProps {
  data: any
  filters: {
    period: string
    dateFrom: string
    dateTo: string
    statusBucket: string
    paymentFilter: string
    q: string
  }
}

export function CargoBillingClient({ data, filters }: CargoBillingClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [activeTab, setActiveTab] = useState<"customers" | "batches" | "reports">("customers")
  const [searchInput, setSearchInput] = useState(filters.q || "")
  const [customFrom, setCustomFrom] = useState(filters.dateFrom || "")
  const [customTo, setCustomTo] = useState(filters.dateTo || "")

  const { settings, summary, customerGroups, batchesForEditor, reports } = data

  function applyFilters(patch: Partial<typeof filters>) {
    const merged = {
      ...filters,
      q: searchInput,
      dateFrom: customFrom,
      dateTo: customTo,
      ...patch,
    }
    const sp = new URLSearchParams()
    if (merged.period) sp.set("period", merged.period)
    if (merged.period === "custom" && merged.dateFrom) sp.set("dateFrom", merged.dateFrom)
    if (merged.period === "custom" && merged.dateTo) sp.set("dateTo", merged.dateTo)
    if (merged.statusBucket && merged.statusBucket !== "all") sp.set("statusBucket", merged.statusBucket)
    if (merged.paymentFilter && merged.paymentFilter !== "all") sp.set("paymentFilter", merged.paymentFilter)
    if (merged.q) sp.set("q", merged.q)

    startTransition(() => {
      router.push(`/admin/orders/cargo?${sp.toString()}`)
    })
  }

  const collectedPercent =
    summary.totalExpectedCargo > 0
      ? Math.min(100, Math.round((summary.totalCollectedCargo / summary.totalExpectedCargo) * 100))
      : 0

  const unpricedBatchCount = batchesForEditor.filter((b: any) => b.needsPricing && b.orderCount > 0).length

  return (
    <div className="space-y-6 max-w-7xl mx-auto mt-2 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Calculator className="w-6 h-6 text-indigo-600" />
            Карго тооцоо, Авлага & Санхүүгийн Тайлан
          </h1>
          <p className="text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-2">
            <span>Захиалгын карго төлбөр тооцох, харилцагчаас авах авлагыг хянах, төлөгдсөнийг баталгаажуулах.</span>
            {settings.cargoBankAccount && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                <Building2 className="w-3 h-3" />
                Данс 2: {settings.cargoBankName} {settings.cargoBankAccount} ({settings.cargoBankHolder})
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isPending && <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />}
          <Link
            href="/admin/cargo-settings"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs"
          >
            <Settings className="w-3.5 h-3.5 text-indigo-600" />
            Карго тохиргоо ({settings.defaultRatePerKg > 0 ? `${settings.defaultRatePerKg.toLocaleString()}₮/кг` : "Тарифгүй"})
          </Link>
        </div>
      </div>

      {/* Warning if global cargo_rate_per_kg not configured yet */}
      {settings.defaultRatePerKg <= 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Ерөнхий 1 кг каргоны суурь тариф (<code>cargo_rate_per_kg</code>) хараахан тохируулаагүй байна. Багцад тусгай тарифгүй үед 1 кг-д бодох суурь тарифаа тохируулна уу.
            </span>
          </div>
          <Link
            href="/admin/cargo-settings"
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-lg shrink-0 text-center"
          >
            Тариф тохируулах →
          </Link>
        </div>
      )}

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          applyFilters({ q: searchInput })
        }}
        className="bg-white p-4 rounded-xl border shadow-2xs flex flex-wrap items-end gap-3"
      >
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-500 uppercase">Хугацаа</label>
          <select
            value={filters.period}
            onChange={(e) => applyFilters({ period: e.target.value })}
            className="flex h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
          >
            <option value="active_and_30d">Идэвхтэй ачаа + 30 хоног</option>
            <option value="today">Өнөөдөр</option>
            <option value="7d">Сүүлийн 7 хоног</option>
            <option value="30d">Сүүлийн 30 хоног</option>
            <option value="month">Энэ сар</option>
            <option value="90d">Сүүлийн 90 хоног</option>
            <option value="all">Бүх хугацаа</option>
            <option value="custom">Огноо сонгох</option>
          </select>
        </div>

        {filters.period === "custom" && (
          <>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">Эхлэх</label>
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 text-xs w-36"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">Дуусах</label>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 text-xs w-36"
              />
            </div>
          </>
        )}

        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-500 uppercase">Ачааны төлөв</label>
          <select
            value={filters.statusBucket}
            onChange={(e) => applyFilters({ statusBucket: e.target.value })}
            className="flex h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
          >
            <option value="all">Бүх төлөв</option>
            <option value="ub_ready">Улаанбаатарт ирсэн (Яг авах)</option>
            <option value="in_transit">Замдаа яваа / Солонгост</option>
            <option value="active_only">Идэвхтэй бүгд (Хаагдаагүй)</option>
            <option value="picked_up">Өөрөө ирж авсан</option>
            <option value="delivered">Хүргэгдсэн</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-500 uppercase">Карго төлөв</label>
          <select
            value={filters.paymentFilter}
            onChange={(e) => applyFilters({ paymentFilter: e.target.value })}
            className="flex h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
          >
            <option value="all">Бүгд</option>
            <option value="unpaid">Төлөгдөөгүй (Авлагатай)</option>
            <option value="paid">Төлөгдсөн</option>
            <option value="unpriced">Жин/Үнэ дутуу</option>
            <option value="free">Карго үнэгүй / Үнэд орсон</option>
          </select>
        </div>

        <div className="flex-1 min-w-[200px] space-y-1">
          <label className="text-[11px] font-bold text-slate-500 uppercase">Хайлт</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Утас, нэр, барааны нэр, гүйлгээний код..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button type="submit" size="sm" className="h-9 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold">
              Шүүх
            </Button>
          </div>
        </div>
      </form>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1">
            <Calculator className="w-3.5 h-3.5 text-indigo-500" /> Нийт тооцогдсон карго
          </span>
          <p className="text-2xl font-black text-slate-900">{summary.totalExpectedCargo.toLocaleString()}₮</p>
          <p className="text-[11px] text-slate-500">
            Нийт жин: <strong>{summary.totalWeightKg} кг</strong> · {summary.validChargeableOrderCount} төлбөртэй (+{summary.freeCargoOrderCount} үнэгүй)
          </p>
        </div>

        <div className="bg-white rounded-xl border p-4 shadow-2xs space-y-1 border-l-4 border-l-emerald-500">
          <span className="text-[11px] font-bold text-emerald-700 uppercase flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Цугларсан / Төлөгдсөн
          </span>
          <p className="text-2xl font-black text-emerald-700">{summary.totalCollectedCargo.toLocaleString()}₮</p>
          <p className="text-[11px] text-slate-500">
            Данс 2: <strong>{summary.collectedBankCargo.toLocaleString()}₮</strong> · Бэлэн: <strong>{summary.collectedCashCargo.toLocaleString()}₮</strong> ({collectedPercent}%)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab("customers")
            applyFilters({ statusBucket: "ub_ready", paymentFilter: "unpaid" })
          }}
          className="text-left bg-amber-50/70 hover:bg-amber-50 rounded-xl border border-amber-200 p-4 shadow-2xs space-y-1 transition-colors"
        >
          <span className="text-[11px] font-bold text-amber-800 uppercase flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> УБ-т ирсэн бэлэн авлага
          </span>
          <p className="text-2xl font-black text-amber-800">{summary.readyReceivableCargo.toLocaleString()}₮</p>
          <p className="text-[11px] text-amber-700 font-medium">
            {summary.readyReceivableCustomerCount} харилцагчаас яг одоо авах →
          </p>
        </button>

        <div className="bg-white rounded-xl border p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-blue-700 uppercase flex items-center gap-1">
            <Plane className="w-3.5 h-3.5" /> Замдаа яваа (Төлөвтэй)
          </span>
          <p className="text-2xl font-black text-slate-900">{summary.inTransitExpectedCargo.toLocaleString()}₮</p>
          <p className="text-[11px] text-slate-500">
            Солонгосоос ирэхэд нэмэгдэнэ
            {summary.completedUnpaidCargo > 0 ? ` · Дууссан бүртгэлгүй: ${summary.completedUnpaidCargo.toLocaleString()}₮` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab("batches")}
          className={`text-left rounded-xl border p-4 shadow-2xs space-y-1 transition-colors ${
            summary.unpricedOrderCount > 0
              ? "bg-rose-50/80 hover:bg-rose-50 border-rose-200"
              : "bg-white hover:bg-slate-50"
          }`}
        >
          <span className={`text-[11px] font-bold uppercase flex items-center gap-1 ${summary.unpricedOrderCount > 0 ? "text-rose-700" : "text-slate-400"}`}>
            <AlertTriangle className="w-3.5 h-3.5" /> Жин / Үнэ дутуу
          </span>
          <p className={`text-2xl font-black ${summary.unpricedOrderCount > 0 ? "text-rose-700" : "text-slate-700"}`}>
            {summary.unpricedOrderCount} ш
          </p>
          <p className={`text-[11px] font-medium ${summary.unpricedOrderCount > 0 ? "text-rose-700" : "text-slate-400"}`}>
            {unpricedBatchCount > 0 ? `${unpricedBatchCount} багцад жин оруулах →` : "Бүгд тодорхой ✓"}
          </p>
        </button>
      </div>

      {/* Account 2 Delivery Fee Separate Summary Strip */}
      <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900">
        <div className="flex items-center gap-2 font-semibold">
          <Truck className="w-4 h-4 text-indigo-600" />
          <span>УБ хот доторх хүргэлтийн хураамж (Данс 2 дотор каргоноос тусдаа тооцогдоно):</span>
        </div>
        <div className="flex items-center gap-4">
          <span>Хүлээгдэж буй: <strong>{summary.deliveryFeeExpected.toLocaleString()}₮</strong></span>
          <span>Төлөгдсөн: <strong className="text-emerald-700">{summary.deliveryFeePaidTotal.toLocaleString()}₮</strong></span>
        </div>
      </div>

      {/* 3 Tabs */}
      <div className="flex border-b border-slate-200 gap-2 sm:gap-6 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab("customers")}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
            activeTab === "customers"
              ? "border-indigo-600 text-indigo-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Хэрэглэгчээр (Авлага & Төлбөр)</span>
          <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-800">
            {customerGroups.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("batches")}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
            activeTab === "batches"
              ? "border-indigo-600 text-indigo-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>Бараа & Багцаар (Жин / Тариф)</span>
          {unpricedBatchCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs bg-rose-100 text-rose-700 font-bold">
              {unpricedBatchCount} дутуу
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("reports")}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
            activeTab === "reports"
              ? "border-indigo-600 text-indigo-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Санхүүгийн Тайлан & Excel</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === "customers" && (
        <CargoCustomerTab
          key={`${filters.period}-${filters.dateFrom}-${filters.dateTo}-${filters.statusBucket}-${filters.paymentFilter}-${filters.q}`}
          groups={customerGroups}
          defaultRatePerKg={settings.defaultRatePerKg}
        />
      )}
      {activeTab === "batches" && (
        <CargoBatchPricingTab batches={batchesForEditor} defaultRatePerKg={settings.defaultRatePerKg} />
      )}
      {activeTab === "reports" && <CargoReportsTab reports={reports} />}
    </div>
  )
}
