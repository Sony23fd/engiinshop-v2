"use client"

import { useState, useEffect } from "react"
import { Search, Loader2, Package, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { searchOrders, updateOrderStatus } from "@/app/actions/order-actions"
import { formatSelectedOptions } from "@/lib/variant-utils"
import { calculateOrderCargo } from "@/lib/cargo-utils"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { Badge } from "@/components/ui/badge"

import { StatusBadge } from "@/components/admin/StatusBadge"
import { GroupStatusUpdater } from "./GroupStatusUpdater"
import { GroupAdminDeliveryButton } from "./GroupAdminDeliveryButton"
import { RejectionDialog } from "@/components/admin/RejectionDialog"
import { CustomerProfileModal } from "@/components/admin/CustomerProfileModal"
import { PrintLabelsButton } from "@/components/admin/PrintLabelsButton"
import { GlobalAddOrderModal } from "@/components/admin/orders/GlobalAddOrderModal"

export default function SearchClient({ statuses, defaultRatePerKg = 0 }: { statuses: any[]; defaultRatePerKg?: number }) {
  const [query, setQuery] = useState("")
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [confirmChange, setConfirmChange] = useState<{orderId: string, newStatusId: string, oldStatusId: string | null} | null>(null)
  const [pendingRejection, setPendingRejection] = useState<{orderId: string, newStatusId: string} | null>(null)
  const [profilePhone, setProfilePhone] = useState<string | null>(null)
  const { toast } = useToast()

  async function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault()
    
    setLoading(true)
    try {
      const result = await searchOrders(query)
      setLoading(false)
      setHasSearched(true)
      
      if (result.success && result.orders) {
        setOrders(result.orders)
      } else {
        toast({
          variant: "destructive",
          title: "Алдаа",
          description: result.error || "Жагсаалт унших үед алдаа гарлаа",
        })
      }
    } catch (err: any) {
      setLoading(false)
      const isActionError = err?.message?.includes("Failed to find Server Action") || err?.message?.includes("fetch")
      toast({
        variant: "destructive",
        title: isActionError ? "Систем шинэчлэгдсэн байна" : "Алдаа гарлаа",
        description: isActionError ? "Систем шинэчлэгдсэн тул хуудсыг (Refresh хийж) дахин ачаална уу." : "Сүлжээ эсвэл серверийн алдаа гарлаа.",
      })
    }
  }

  async function handleStatusChange(orderId: string, newStatusId: string, oldStatusId: string | null) {
    const statusName = statuses.find(s => s.id === newStatusId)?.name
    
    if (statusName === "Цуцлагдсан") {
      setPendingRejection({ orderId, newStatusId })
    } else {
      setConfirmChange({ orderId, newStatusId, oldStatusId })
    }
  }

  async function handleRejectionConfirm(reason: string) {
    if (!pendingRejection) return
    const { orderId, newStatusId } = pendingRejection
    setLoading(true)
    
    const result = await updateOrderStatus(orderId, newStatusId, reason)
    setLoading(false)
    setPendingRejection(null)

    if (result.success) {
      toast({ title: "Амжилттай", description: "Захиалга цуцлагдаж, шалтгаан хадгалагдлаа." })
      handleSearch() // Refresh data
    } else {
      toast({ variant: "destructive", title: "Алдаа", description: result.error || "Алдаа гарлаа" })
    }
  }

  async function executeStatusChange() {
    if (!confirmChange) return;
    const { orderId, newStatusId } = confirmChange;
    const prevOrders = [...orders]
    
    // Optimistic UI
    setOrders(orders.map(o => 
      o.id === orderId ? { ...o, statusId: newStatusId, status: statuses.find(s => s.id === newStatusId) } : o
    ))
    setConfirmChange(null)

    const result = await updateOrderStatus(orderId, newStatusId)
    
    if (result.success) {
      toast({
        title: "Амжилттай",
        description: "Захиалгын төлөв өөрчлөгдлөө.",
      })
    } else {
      setOrders(prevOrders)
      toast({
        variant: "destructive",
        title: "Алдаа",
        description: "Захиалгын төлөв өөрчлөх боломжгүй байна.",
      })
    }
  }

  // Grouping logic based on `customerPhone` or `transactionRef` fallback
  const groupedOrders: Record<string, any[]> = {}
  orders.forEach((o) => {
    const key = o.customerPhone || o.transactionRef || o.id
    if (!groupedOrders[key]) groupedOrders[key] = []
    groupedOrders[key].push(o)
  })
  const groups = Object.values(groupedOrders)

  // Multi-select logic per group
  const [selectedIds, setSelectedIds] = useState<Record<string, string[]>>({})

  function toggleOrderSelection(groupKey: string, orderId: string) {
    setSelectedIds(prev => {
      const current = prev[groupKey] || []
      const next = current.includes(orderId) 
        ? current.filter(id => id !== orderId) 
        : [...current, orderId]
      return { ...prev, [groupKey]: next }
    })
  }

  function toggleGroupAll(groupKey: string, allIds: string[]) {
    setSelectedIds(prev => {
      const current = prev[groupKey] || []
      const allSelected = current.length === allIds.length
      return { ...prev, [groupKey]: allSelected ? [] : allIds }
    })
  }

  function refreshSearchData() {
    setSelectedIds({})
    handleSearch() // Re-fetch the orders to reflect new statuses
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto mt-4">
      {!!confirmChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setConfirmChange(null)} />
          <div className="relative z-10 bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden p-6 border animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-bold text-slate-800 mb-2">Төлөв өөрчлөхийг баталгаажуулах</h3>
            <p className="text-sm text-slate-500 mb-6">
              Та энэхүү захиалгын төлөвийг <strong className="text-slate-700">{confirmChange ? statuses.find(s => s.id === confirmChange.newStatusId)?.name : ''}</strong> болгон өөрчлөхдөө итгэлтэй байна уу?
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setConfirmChange(null)}>Буцах</Button>
              <Button onClick={executeStatusChange} className="bg-[#4e3dc7] hover:bg-[#4338ca] text-white">Тийм, өөрчлөх</Button>
            </div>
          </div>
        </div>
      )}

      {/* Search Header */}
      <div className="bg-white p-6 rounded-xl border shadow-sm">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
            <Search className="w-4 h-4 text-indigo-600" /> Захиалга хайх
          </label>
          <GlobalAddOrderModal onSuccess={refreshSearchData} />
        </div>
        <form onSubmit={handleSearch} className="flex gap-3">
          <Input 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-slate-50 border-slate-200 focus-visible:ring-1 text-lg py-6" 
            placeholder="Дансны дугаар, утасны дугаар эсвэл нэрээр хайх..." 
          />
          <Button type="submit" disabled={loading} className="bg-[#4F46E5] hover:bg-[#4338ca] text-white px-8 h-auto font-medium shadow-sm transition-all">
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Search className="w-4 h-4 mr-2" />}
            Хайх
          </Button>
        </form>
        <p className="text-xs text-slate-400 mt-2">💡 Хайлтын утга хоосон орхиход сүүлийн 100 захиалга харагдана. Илүү оновчтой хайхын тулд утас эсвэл дансны 4+ орон оруулна уу.</p>
      </div>

      {!hasSearched ? null : groups.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border shadow-sm border-dashed flex flex-col items-center justify-center text-center space-y-3 min-h-[400px]">
          <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mb-2">
            <Search className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-medium text-slate-700">Илэрц олдсонгүй</h3>
          <p className="text-muted-foreground">Таны хайлтад тохирох захиалга олдсонгүй.</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="text-sm font-medium text-slate-500 pb-2 border-b">
            Олдсон үр дүн: <span className="font-bold text-slate-800">{orders.length}</span> захиалга ({groups.length} хэрэглэгч)
          </div>
          
          {groups.map((group) => {
            const first = group[0]
            const groupKey = first.customerPhone || first.transactionRef || first.id
            const selectedInGroup = selectedIds[groupKey] || []
            const groupIds = group.map(o => o.id)
            const allSelected = groupIds.every(id => selectedInGroup.includes(id)) && groupIds.length > 0
            const someSelected = selectedInGroup.length > 0 && !allSelected

            // Calculate total cargo fee for the group
            const groupCargoStats = group.reduce(
              (acc, order) => {
                const calc = calculateOrderCargo(order, defaultRatePerKg)
                return {
                  total: acc.total + calc.totalFee,
                  remaining: acc.remaining + calc.remainingFee,
                  allFree: acc.allFree && calc.isFreeCargo,
                }
              },
              { total: 0, remaining: 0, allFree: true }
            );
            const totalGroupCargoFee = groupCargoStats.total;

            return (
              <div key={groupKey} className="bg-white rounded-xl border shadow-sm overflow-hidden border-l-4 border-l-indigo-400">
                
                {/* Customer Header */}
                <div className="bg-slate-50 border-b px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center flex-shrink-0 text-indigo-700 font-bold text-lg">
                      {(first.customerName || "Х").charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-900 text-lg">{first.customerName || "Нэр тодорхойгүй"}</span>
                        <span 
                          className="bg-indigo-100 text-indigo-800 text-xs px-2 py-0.5 rounded font-mono font-bold tracking-wider cursor-pointer hover:bg-indigo-200 transition-colors"
                          onClick={(e) => { e.stopPropagation(); setProfilePhone(first.customerPhone); }}
                        >
                          {first.customerPhone}
                        </span>
                      </div>
                      <div className="text-sm text-slate-500 mt-1 flex flex-wrap gap-2 items-center">
                        {first.accountNumber && (
                          <span className="font-mono bg-slate-200/50 px-1 rounded">Данс: {first.accountNumber}</span>
                        )}
                        <span className="text-slate-400">Сүүлд: {new Date(first.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <Package className="w-3.5 h-3.5 text-amber-600" />
                        {totalGroupCargoFee > 0 ? (
                          <span className="text-sm font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            📦 Каргоны нийт: ₮{totalGroupCargoFee.toLocaleString()}
                            {groupCargoStats.remaining === 0 ? " (Төлөгдсөн ✓)" : groupCargoStats.remaining < totalGroupCargoFee ? ` (Үлдэгдэл: ₮${groupCargoStats.remaining.toLocaleString()})` : ""}
                          </span>
                        ) : groupCargoStats.allFree ? (
                          <span className="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            ✈️ Карго үнэгүй
                          </span>
                        ) : (
                          <span className="text-sm font-medium text-slate-400 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md">
                            📦 Карго: Одоогоор тодорхойгүй
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-3">
                     <PrintLabelsButton orders={group.filter(o => selectedInGroup.includes(o.id))} />
                     <GroupAdminDeliveryButton 
                       selectedOrderIds={selectedInGroup}
                       onUpdated={refreshSearchData}
                     />
                     <GroupStatusUpdater 
                       selectedOrderIds={selectedInGroup}
                       selectedOrders={group.filter(o => selectedInGroup.includes(o.id))}
                       defaultRatePerKg={defaultRatePerKg}
                       statuses={statuses} 
                       onUpdated={refreshSearchData} 
                     />
                  </div>
                </div>

                {/* Orders List with Checkboxes */}
                <div className="divide-y divide-slate-100">
                  <div className="px-5 py-2.5 bg-slate-50/50 flex items-center gap-3 border-b border-slate-100">
                    <input 
                      type="checkbox" 
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 ml-1 cursor-pointer"
                      checked={allSelected}
                      ref={input => { if (input) input.indeterminate = someSelected }}
                      onChange={() => toggleGroupAll(groupKey, groupIds)}
                    />
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider cursor-pointer select-none" onClick={() => toggleGroupAll(groupKey, groupIds)}>
                      Бүгдийг сонгох
                    </span>
                  </div>
                  
                  {group.map((order) => {
                    const isChecked = selectedInGroup.includes(order.id)
                    return (
                      <div 
                        key={order.id} 
                        className={`px-5 py-4 flex items-center gap-4 transition-colors ${isChecked ? 'bg-indigo-50/20' : 'hover:bg-slate-50'}`}
                      >
                        <input 
                          type="checkbox" 
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 ml-1 cursor-pointer mt-1"
                          checked={isChecked}
                          onChange={() => toggleOrderSelection(groupKey, order.id)}
                        />
                        
                        <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                          {/* Product Info */}
                          <div className="md:col-span-5 flex flex-col cursor-pointer" onClick={() => toggleOrderSelection(groupKey, order.id)}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-800 line-clamp-1">{order.batch?.product?.name}</span>
                              <span className="text-slate-400 text-xs font-mono bg-slate-100 px-1 rounded">#{order.orderNumber}</span>
                              {order.selectedOptions && Object.keys(order.selectedOptions).length > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <Tag className="w-3 h-3 text-indigo-500" />
                                  {formatSelectedOptions(order.selectedOptions)}
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-semibold text-slate-500 mt-1 uppercase tracking-wider">{order.quantity} ширхэг</span>
                          </div>
                          
                          {/* Price, Cargo & Date */}
                          <div className="md:col-span-4 flex flex-col text-sm space-y-1">
                            <span className="text-slate-500">
                              Төлбөр: <strong className="text-slate-700">₮{Number(order.totalAmount || 0).toLocaleString()}</strong>
                            </span>
                            {(() => {
                              const calc = calculateOrderCargo(order, defaultRatePerKg);
                              if (calc.isFreeCargo) {
                                return (
                                  <span className="text-emerald-600 text-xs font-medium">
                                    Карго: Үнэгүй
                                  </span>
                                );
                              }
                              return calc.totalFee > 0 ? (
                                <span className={`text-xs font-medium ${calc.isPaid ? "text-emerald-700" : "text-amber-600"}`}>
                                  Карго: ₮{calc.totalFee.toLocaleString()} {calc.isPaid ? "(Төлсөн ✓)" : ""}
                                </span>
                              ) : null;
                            })()}
                            <span className="text-slate-400 text-xs">
                              Захиалсан: {new Date(order.createdAt).toLocaleDateString("mn-MN")}
                            </span>
                          </div>
                          
                          {/* Status Dropdown */}
                          <div className="md:col-span-3 flex justify-end">
                            <Select 
                              defaultValue={order.statusId || "none"} 
                              onValueChange={(val) => {
                                if (val === "none") return;
                                handleStatusChange(order.id, val, order.statusId)
                              }}
                            >
                              <SelectTrigger className="w-full sm:w-[160px] bg-slate-50 border-slate-200 h-9">
                                <SelectValue placeholder="Төлөв сонгох">
                                  {order.statusId ? (
                                    <StatusBadge status={statuses.find(s => s.id === order.statusId)?.name || ""} color={statuses.find(s => s.id === order.statusId)?.color} />
                                  ) : "Сонгох..."}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {statuses.map((s) => (
                                  <SelectItem key={s.id} value={String(s.id)}>
                                    <StatusBadge status={s.name} color={s.color} />
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <RejectionDialog 
        isOpen={!!pendingRejection}
        onClose={() => setPendingRejection(null)}
        onConfirm={handleRejectionConfirm}
        isLoading={loading}
      />

      <CustomerProfileModal phone={profilePhone} isOpen={!!profilePhone} onClose={() => setProfilePhone(null)} />
    </div>
  )
}

