"use client"

import { Download, Calendar, Layers, FolderTree, Plane } from "lucide-react"
import { Button } from "@/components/ui/button"

interface CargoReportsTabProps {
  reports: {
    dailyCollections: any[]
    byStatus: any[]
    byCategory: any[]
    byShipment: any[]
  }
}

export function CargoReportsTab({ reports }: CargoReportsTabProps) {
  function downloadCsv(filename: string, headers: string[], rows: any[][]) {
    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
        .join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const dailyTotal = reports.dailyCollections.reduce((s, d) => s + d.totalCollected, 0)
  const dailyBank = reports.dailyCollections.reduce((s, d) => s + d.bankAmount, 0)
  const dailyCash = reports.dailyCollections.reduce((s, d) => s + d.cashAmount, 0)
  const dailyQpay = reports.dailyCollections.reduce((s, d) => s + d.qpayAmount, 0)

  return (
    <div className="space-y-6">
      {/* 1. Daily Collected Cargo Report (by cargoPaidAt) */}
      <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Calendar className="w-4 h-4 text-emerald-600" />
              Өдөр бүрийн цугларсан карго орлогын тайлан (Төлөгдсөн огноогоор)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Нийт орлого: <strong className="text-emerald-700">{dailyTotal.toLocaleString()}₮</strong>{" "}
              (Данс 2: {dailyBank.toLocaleString()}₮ · Бэлэн: {dailyCash.toLocaleString()}₮ · QPay: {dailyQpay.toLocaleString()}₮)
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsv(
                `cargo_daily_collections_${new Date().toISOString().slice(0, 10)}.csv`,
                ["Огноо", "Захиалга", "Хүн", "Жин (кг)", "Карго данс (₮)", "Бэлэн (₮)", "QPay (₮)", "Нийт цугларсан (₮)"],
                reports.dailyCollections.map((d) => [
                  d.date,
                  d.orderCount,
                  d.customerCount,
                  d.weightKg,
                  d.bankAmount,
                  d.cashAmount,
                  d.qpayAmount,
                  d.totalCollected,
                ])
              )
            }
            className="text-xs gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Өдрийн тайлан татах
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Огноо (УБ)</th>
                <th className="px-3 py-2.5 text-right">Хүн / Захиалга</th>
                <th className="px-3 py-2.5 text-right">Жин (кг)</th>
                <th className="px-3 py-2.5 text-right">Карго данс (2)</th>
                <th className="px-3 py-2.5 text-right">Бэлнээр</th>
                <th className="px-3 py-2.5 text-right">QPay</th>
                <th className="px-4 py-2.5 text-right">Нийт орлого</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.dailyCollections.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Одоогоор төлөгдсөнөөр бүртгэгдсэн карго орлого алга байна.
                  </td>
                </tr>
              ) : (
                reports.dailyCollections.map((d) => (
                  <tr key={d.date} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-800">{d.date}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {d.customerCount} хүн · {d.orderCount} ш
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">{d.weightKg} кг</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-indigo-700">
                      {d.bankAmount.toLocaleString()}₮
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                      {d.cashAmount.toLocaleString()}₮
                    </td>
                    <td className="px-3 py-2.5 text-right text-blue-700">{d.qpayAmount.toLocaleString()}₮</td>
                    <td className="px-4 py-2.5 text-right font-black text-slate-900">
                      {d.totalCollected.toLocaleString()}₮
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Breakdown by Order Status */}
      <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
            <Layers className="w-4 h-4 text-indigo-600" />
            Захиалгын төлөв бүрийн карго тооцоо
          </h3>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsv(
                `cargo_by_status_${new Date().toISOString().slice(0, 10)}.csv`,
                ["Төлөв", "Захиалга", "Тоо ширхэг", "Жин (кг)", "Нийт карго (₮)", "Цугларсан (₮)", "Үлдэгдэл (₮)", "Үнэгүй", "Жин дутуу"],
                reports.byStatus.map((s) => [
                  s.statusName,
                  s.orderCount,
                  s.totalQuantity,
                  s.weightKg,
                  s.expectedCargo,
                  s.collectedCargo,
                  s.remainingCargo,
                  s.freeCount,
                  s.unpricedCount,
                ])
              )
            }
            className="text-xs gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> CSV татах
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Төлөв</th>
                <th className="px-3 py-2.5 text-right">Захиалга (ш)</th>
                <th className="px-3 py-2.5 text-right">Жин (кг)</th>
                <th className="px-3 py-2.5 text-right">Нийт карго</th>
                <th className="px-3 py-2.5 text-right">Төлөгдсөн</th>
                <th className="px-3 py-2.5 text-right">Үлдэгдэл авлага</th>
                <th className="px-4 py-2.5 text-right">Үнэгүй / Дутуу</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.byStatus.map((s) => (
                <tr key={s.statusName} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{s.statusName}</td>
                  <td className="px-3 py-2.5 text-right">
                    {s.orderCount} ({s.totalQuantity} ш)
                  </td>
                  <td className="px-3 py-2.5 text-right">{s.weightKg} кг</td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-800">
                    {s.expectedCargo.toLocaleString()}₮
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                    {s.collectedCargo.toLocaleString()}₮
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                    {s.remainingCargo.toLocaleString()}₮
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-500">
                    {s.freeCount} үнэгүй · <span className={s.unpricedCount > 0 ? "text-rose-600 font-bold" : ""}>{s.unpricedCount} дутуу</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Breakdown by Category & Shipments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b bg-slate-50/70">
            <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <FolderTree className="w-4 h-4 text-amber-600" />
              Ангилал бүрийн карго
            </h3>
          </div>
          <div className="overflow-x-auto max-h-[360px]">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2">Ангилал</th>
                  <th className="px-3 py-2 text-right">Нийт</th>
                  <th className="px-3 py-2 text-right">Төлсөн</th>
                  <th className="px-4 py-2 text-right">Үлдэгдэл</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.byCategory.map((c) => (
                  <tr key={c.categoryName} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2 font-medium text-slate-800">{c.categoryName}</td>
                    <td className="px-3 py-2 text-right font-semibold">{c.expectedCargo.toLocaleString()}₮</td>
                    <td className="px-3 py-2 text-right text-emerald-700 font-semibold">{c.collectedCargo.toLocaleString()}₮</td>
                    <td className="px-4 py-2 text-right text-amber-700 font-bold">{c.remainingCargo.toLocaleString()}₮</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b bg-slate-50/70">
            <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Plane className="w-4 h-4 text-blue-600" />
              Илгээмж (Shipment) бүрийн карго
            </h3>
          </div>
          <div className="overflow-x-auto max-h-[360px]">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2">Илгээмж</th>
                  <th className="px-3 py-2 text-right">Захиалга</th>
                  <th className="px-3 py-2 text-right">Тээврийн зардал</th>
                  <th className="px-3 py-2 text-right">Тооцогдсон</th>
                  <th className="px-4 py-2 text-right">Цугларсан</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.byShipment.map((shp) => (
                  <tr key={shp.shipmentId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2">
                      <span className="font-semibold text-slate-800 block">{shp.name}</span>
                      <span className="text-[10px] font-mono text-slate-400">{shp.code}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{shp.orderCount}</td>
                    <td className="px-3 py-2 text-right text-slate-600">
                      {shp.shippingCost > 0 ? `${shp.shippingCost.toLocaleString()} ${shp.costCurrency}` : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{shp.expectedCargo.toLocaleString()}₮</td>
                    <td className="px-4 py-2 text-right font-bold text-emerald-700">{shp.collectedCargo.toLocaleString()}₮</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
