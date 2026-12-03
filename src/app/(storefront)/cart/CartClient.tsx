"use client"

import { useCart } from "@/context/CartContext"
import { useState, useEffect, useRef } from "react"
import { Trash2, Minus, Plus, ShoppingCart, Truck, ShoppingBag, Package, AlertCircle, Info, AlertTriangle, RefreshCw } from "lucide-react"
import { createCartOrders } from "@/app/actions/order-actions"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/use-toast"
import { getUpcomingDeliveryDates } from "@/lib/utils"

export function CartClient({ termsOfService, deliveryTerms, qpayEnabled, globalDeliveryFee = 0, deliveryScheduleDays = "3,6" }: { 
  termsOfService?: string; 
  deliveryTerms?: string; 
  qpayEnabled?: boolean;
  globalDeliveryFee?: number;
  deliveryScheduleDays?: string;
}) {
  const { items, notices, syncing, removeItem, removeUnavailableItems, updateQty, clearCart, dismissNotices, refreshCartPrices, totalPrice } = useCart()
  const router = useRouter()
  const { toast } = useToast()
  const [wantsDelivery, setWantsDelivery] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState<string | null>(null)
  const [formattedPhone, setFormattedPhone] = useState("")
  const submittingRef = useRef(false)
  const checkoutRefMap = useRef<{ signature: string; ref: string } | null>(null)

  useEffect(() => {
    refreshCartPrices()
  }, [refreshCartPrices])

  const hasUnavailableItems = items.some(i => i.isUnavailable)

  function handlePhoneChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 8)
    let formatted = digits
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 4)}-${digits.slice(4)}`
    }
    setFormattedPhone(formatted)
    setPhoneError(digits.length > 0 && digits.length !== 8 ? "Утасны дугаар 8 оронтой байх ёстой" : null)
  }

  const hasPreOrder = items.some(i => i.isPreOrder)
  const hasInStock = items.some(i => !i.isPreOrder)
  const isMixedCart = hasPreOrder && hasInStock

  // One-time delivery fee = highest delivery fee among cart items, fallback to global if all are 0
  const maxItemFee = items.length > 0 ? Math.max(0, ...items.map(i => i.deliveryFee || 0)) : 0
  const singleDeliveryFee = (wantsDelivery && !hasPreOrder)
    ? (maxItemFee > 0 ? maxItemFee : globalDeliveryFee)
    : 0
  const grandTotal = totalPrice + singleDeliveryFee

  if (isRedirecting) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="relative w-24 h-24 mb-6">
          <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-[#4F46E5] rounded-full border-t-transparent animate-spin"></div>
          <Package className="absolute inset-0 m-auto w-8 h-8 text-[#4F46E5] animate-pulse" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-800 mb-2">Захиалга үүсгэж байна...</h2>
        <p className="text-slate-500 text-sm sm:text-base mb-8">Төлбөрийн хуудас руу шилжиж байна, түр хүлээнэ үү</p>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <ShoppingCart className="w-9 h-9 text-slate-300" />
        </div>
        <h1 className="text-2xl font-bold text-slate-800 mb-2">Таны сагс хоосон байна</h1>
        <p className="text-slate-500 mb-8 text-sm">Нүүр хуудсаас бараа сонгоорой</p>
        <Link href="/" className="inline-flex items-center gap-2 bg-[#4F46E5] text-white px-6 py-3 rounded-xl font-semibold hover:bg-[#4338ca] transition-colors">
          <Package className="w-4 h-4" /> Бараа үзэх
        </Link>
      </div>
    )
  }

  async function handleCheckout(formData: FormData) {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    try {
      // Sync live DB prices right before submitting checkout
      const syncResult = await refreshCartPrices()
      if (syncResult.hasPriceChanges) {
        setError("Зарим барааны үнэ шинэчлэгдсэн тул шинэчилсэн нийт дүнг шалгаад дахин 'Захиалга илгээх' товчийг дарна уу.")
        checkoutRefMap.current = null
        submittingRef.current = false
        setSubmitting(false)
        return
      }
      if (syncResult.hasUnavailable || items.some(i => i.isUnavailable)) {
        setError("Захиалах боломжгүй эсвэл үлдэгдэл хүрэлцэхгүй бараа сагсанд байна. Хасаад дахин оролдоно уу.")
        checkoutRefMap.current = null
        submittingRef.current = false
        setSubmitting(false)
        return
      }

      const customerName = formData.get("customerName") as string
      const phoneNumber = formattedPhone.replace(/\D/g, "")
      const accountNumber = formData.get("accountNumber") as string
      const deliveryAddress = formData.get("deliveryAddress") as string

      // Generate stable transactionRef for this cart payload (prevents double clicks creating duplicate orders)
      const signature = JSON.stringify({
        items: items.map(i => ({ b: i.batchId, q: i.qty, p: i.unitPrice, o: i.selectedOptions })),
        wantsDelivery: hasPreOrder ? false : wantsDelivery,
        deliveryDate: selectedDeliveryDate,
        phoneNumber,
      })
      if (!checkoutRefMap.current || checkoutRefMap.current.signature !== signature) {
        checkoutRefMap.current = {
          signature,
          ref: `ANR${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`
        }
      }
      const sharedRef = checkoutRefMap.current.ref

      const res = await createCartOrders({
        customerName,
        phoneNumber,
        accountNumber,
        deliveryAddress: (wantsDelivery && !hasPreOrder) ? deliveryAddress : "Өөрөө ирж авна",
        deliveryDate: (wantsDelivery && !hasPreOrder && selectedDeliveryDate) ? selectedDeliveryDate : undefined,
        wantsDelivery: hasPreOrder ? false : wantsDelivery,
        transactionRef: sharedRef,
        items: items.map(item => ({
          batchId: item.batchId,
          quantity: item.qty,
          selectedOptions: item.selectedOptions,
          expectedUnitPrice: item.unitPrice,
        }))
      })

      if (!res.success) {
        const msg = res.error ?? "Захиалга үүсгэхэд алдаа гарлаа"
        if (msg.startsWith("PRICE_CHANGED::")) {
          checkoutRefMap.current = null
          await refreshCartPrices()
          setError(msg.replace("PRICE_CHANGED::", ""))
        } else {
          setError(msg)
        }
        submittingRef.current = false
        setSubmitting(false)
        return
      }

      checkoutRefMap.current = null
      toast({ title: "Амжилттай", description: "Захиалгууд үүсгэгдлээ." })
      setIsRedirecting(true)
      clearCart()
      const finalRef = res.transactionRef || sharedRef
      if (qpayEnabled) {
        router.push(`/order-pending/ref/${finalRef}`)
      } else {
        router.push(`/order-manual/ref/${finalRef}`)
      }
    } catch (e: any) {
      setError(e.message || "Алдаа гарлаа")
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="flex items-center justify-between mb-6 gap-4">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
          <ShoppingCart className="w-6 h-6 text-indigo-500" />
          Миний сагс
          <span className="text-base font-normal text-slate-400">({items.length} бараа)</span>
        </h1>
        {syncing && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Үнэ шалгаж байна...
          </span>
        )}
      </div>

      {notices.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Сагсан дахь зарим барааны мэдээлэл шинэчлэгдсэн байна</span>
            </div>
            <button
              type="button"
              onClick={dismissNotices}
              className="text-xs font-semibold text-amber-700 hover:text-amber-950"
            >
              Хаах
            </button>
          </div>
          <ul className="space-y-1 text-xs text-amber-800 pl-6 list-disc">
            {notices.map((n, i) => (
              <li key={`${n.itemKey}-${i}`}>
                <span className="font-semibold">{n.name}:</span>{" "}
                {n.kind === "price_changed"
                  ? `Нэгж үнэ ₮${(n.oldPrice || 0).toLocaleString()} → ₮${(n.newPrice || 0).toLocaleString()} болон шинэчлэгдлээ`
                  : n.reason || "Захиалах боломжгүй болсон байна"}
              </li>
            ))}
          </ul>
          {hasUnavailableItems && (
            <button
              type="button"
              onClick={removeUnavailableItems}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 underline pt-1"
            >
              Захиалах боломжгүй бараануудыг сагснаас хасах
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Cart Items */}
        <div className="lg:col-span-3 space-y-3">
          {items.map((item, idx) => {
            const itemIdentifier = item.itemKey || `${item.batchId}-${idx}`
            return (
              <div key={itemIdentifier} className={`bg-white rounded-xl border p-4 flex gap-4 items-start ${item.isUnavailable ? "border-rose-200 bg-rose-50/30" : ""}`}>
                <div className="w-16 h-16 bg-slate-100 rounded-lg overflow-hidden flex-shrink-0">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300">
                      <Package className="w-6 h-6" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium text-slate-900 truncate">{item.name}</p>
                    {item.isPreOrder && (
                      <span className="shrink-0 px-1.5 py-0.5 bg-amber-100 text-amber-700 border border-amber-200 text-[10px] font-bold rounded uppercase">Урьдчилсан захиалга</span>
                    )}
                    {item.isUnavailable && (
                      <span className="shrink-0 px-1.5 py-0.5 bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold rounded">
                        ⚠️ {item.unavailableReason || "Захиалах боломжгүй"}
                      </span>
                    )}
                  </div>

                  {/* Selected options tags */}
                  {item.selectedOptions && Object.keys(item.selectedOptions).length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {Object.entries(item.selectedOptions).map(([optName, optVal]) => (
                        <span key={optName} className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {optName}: {optVal}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-sm text-indigo-600 font-semibold mt-1">₮{item.unitPrice.toLocaleString()}</p>

                  {/* Qty controls */}
                  <div className="flex items-center gap-2 mt-3">
                    <button
                      onClick={() => updateQty(itemIdentifier, item.qty - 1)}
                      className="w-7 h-7 rounded-full border flex items-center justify-center hover:bg-slate-100 transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[24px] text-center font-semibold text-slate-900 text-sm">{item.qty}</span>
                    <button
                      onClick={() => updateQty(itemIdentifier, item.qty + 1)}
                      className="w-7 h-7 rounded-full border flex items-center justify-center hover:bg-slate-100 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="text-right flex flex-col items-end gap-2">
                  <p className="font-bold text-slate-900">₮{(item.unitPrice * item.qty).toLocaleString()}</p>
                  <button
                    onClick={() => removeItem(itemIdentifier)}
                    className="text-slate-300 hover:text-red-400 transition-colors p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Checkout Form */}
        <div className="lg:col-span-2">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              const phone = (fd.get("phoneNumber") as string || "").replace(/\D/g, "")
              if (phone.length !== 8) {
                setPhoneError("Утасны дугаар заавал 8 оронтой байх ёстой")
                return
              }
              if (!agreedToTerms) { setError("Нөхцөлүүдтэй зөвшөөрнө үү"); return }
              await handleCheckout(fd)
            }}
            className="bg-white rounded-xl border p-6 space-y-5 sticky top-6"
          >
            <h2 className="font-bold text-slate-900 text-lg">Захиалгын мэдээлэл</h2>

            {/* Accuracy notice */}
            <div className="flex gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <p className="text-xs leading-relaxed">
                Мэдээллээ <strong>үнэн зөв</strong> оруулна уу. Утасны болон дансны дугаар нь захиалгыг баталгаажуулах гол баримт болно. Мөн хүргүүлэх хаягаа зөв бичнэ үү. Баярлалаа
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Таны нэр</label>
              <input name="customerName" required placeholder="Жишээ: Отгоо" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Утасны дугаар</label>
              <input
                name="phoneNumber"
                type="tel"
                inputMode="numeric"
                required
                maxLength={9} // 8 digits + 1 dash
                placeholder="9999-9999"
                value={formattedPhone}
                onChange={e => handlePhoneChange(e.target.value)}
                className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${phoneError ? "border-red-400 focus:ring-red-300 bg-red-50/50" : "focus:ring-indigo-300"}`}
              />
              {phoneError && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {phoneError}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Дансны дугаар</label>
              <input name="accountNumber" required placeholder="Төлбөр төлсөн дансны дугаар" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Info className="w-3 h-3 shrink-0" /> Үнэн зөв оруулна уу
              </p>
            </div>

            {/* Delivery toggle */}
            {!hasPreOrder ? (
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-700">Хүлээн авах хэлбэр</label>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setWantsDelivery(false)}
                    className={`border-2 rounded-xl p-3 text-center transition-all text-sm ${!wantsDelivery ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
                    <ShoppingBag className={`w-4 h-4 mx-auto mb-1 ${!wantsDelivery ? "text-indigo-500" : "text-slate-500"}`} />
                    <p className="font-semibold text-slate-700">Өөрөө ирнэ</p>
                    <p className="text-xs text-slate-400">Үнэгүй</p>
                  </button>
                  <button type="button" onClick={() => setWantsDelivery(true)}
                    className={`border-2 rounded-xl p-3 text-center transition-all text-sm ${wantsDelivery ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
                    <Truck className={`w-4 h-4 mx-auto mb-1 ${wantsDelivery ? "text-indigo-500" : "text-slate-500"}`} />
                    <p className="font-semibold text-slate-700">Хүргэлтээр</p>
                    {singleDeliveryFee > 0
                      ? <p className="text-xs text-indigo-500 font-medium">+₮{singleDeliveryFee.toLocaleString()}</p>
                      : <p className="text-xs text-green-500">+Хүргэлтийн үнэ</p>
                    }
                  </button>
                </div>
                {wantsDelivery && (
                  <div className="space-y-3 mt-4 border-t pt-4">
                    <label className="text-sm font-medium text-slate-700 block mb-2">Хүргүүлэх өдөр сонгох</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {getUpcomingDeliveryDates(deliveryScheduleDays, 2).map((opt, i) => (
                        <label key={i} className={`flex items-start gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors ${selectedDeliveryDate === opt.date.toISOString() ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                          <input 
                            type="radio" 
                            name="deliveryDateChoice" 
                            className="mt-1"
                            required
                            checked={selectedDeliveryDate === opt.date.toISOString()}
                            onChange={() => setSelectedDeliveryDate(opt.date.toISOString())}
                            value={opt.date.toISOString()} 
                          />
                          <div>
                            <p className={`text-sm font-bold ${selectedDeliveryDate === opt.date.toISOString() ? 'text-indigo-900' : 'text-slate-700'}`}>{opt.formatted}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">Товлосон өдрөөс хойш 24-72ц дотор</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {isMixedCart ? (
                  <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-2">
                    <div className="flex gap-2 items-start text-amber-800">
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <p className="text-xs font-semibold leading-relaxed">
                        Сагсанд урьдчилсан захиалгын бараа орсон тул шууд хүргэлт тохируулах боломжгүй.
                      </p>
                    </div>
                    <p className="text-xs text-amber-700 ml-7 leading-relaxed">
                      Урьдчилан захиалсан бараа Монголд ирсний дараа хүргэлтийг шийдэх бөгөөд бэлэн бараагаа <b>яг одоо хүргүүлэх бол урьдчилсан захиалгаа сагснаасаа устгаж тусад нь салгаж захиална уу!</b>
                    </p>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-3 items-start">
                    <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-800 leading-relaxed">
                      <strong>Урьдчилсан захиалга:</strong> Таны сонгосон бараануудыг Монголд ирсний дараа хүргэлтийн асуудлыг тусад нь шийдэх болно.
                    </div>
                  </div>
                )}
              </div>
            )}

            {wantsDelivery && !hasPreOrder && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Хүргүүлэх хаяг</label>
                  <textarea name="deliveryAddress" required={wantsDelivery} rows={2}
                    placeholder="Дүүрэг, Хороо, Байр, Тоот..."
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none" />
                </div>
              </div>
            )}

            {/* Combined Terms — ABOVE total */}
            {(termsOfService || (wantsDelivery && deliveryTerms)) && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                {termsOfService && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong>Үйлчилгээний нөхцөл:</strong> {termsOfService}
                  </p>
                )}
                {wantsDelivery && deliveryTerms && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong>Хүргэлтийн нөхцөл:</strong> {deliveryTerms}
                  </p>
                )}
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input type="checkbox" checked={agreedToTerms} onChange={e => setAgreedToTerms(e.target.checked)} className="accent-indigo-600" />
                  <span className="text-xs text-slate-700 font-medium">
                    Дээрх <a href="/terms" target="_blank" className="text-indigo-600 underline font-bold hover:text-indigo-800">үйлчилгээний нөхцөл</a> болон <a href="/privacy" target="_blank" className="text-indigo-600 underline font-bold hover:text-indigo-800">нууцлалын бодлого</a>-той танилцаж, зөвшөөрч байна
                  </span>
                </label>
              </div>
            )}

            {/* Price Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-4 space-y-2.5">
              <h3 className="font-bold text-slate-800 text-sm border-b border-slate-200/60 pb-2 mb-2">Төлбөрийн мэдээлэл</h3>
              <div className="flex justify-between text-sm text-slate-600 font-medium">
                <span>Барааны нийт үнэ ({items.length}ш)</span>
                <span>₮{totalPrice.toLocaleString()}</span>
              </div>
              {wantsDelivery && !hasPreOrder && singleDeliveryFee > 0 && (
                <div className="flex justify-between text-sm text-slate-600 font-medium">
                  <span>Хүргэлтийн төлбөр</span>
                  <span>+₮{singleDeliveryFee.toLocaleString()}</span>
                </div>
              )}
              {wantsDelivery && !hasPreOrder && singleDeliveryFee === 0 && (
                <div className="flex justify-between text-sm text-slate-600 font-medium">
                  <span>Хүргэлтийн төлбөр</span>
                  <span className="text-green-600">Үнэгүй</span>
                </div>
              )}
              <div className="flex justify-between font-black text-slate-900 text-lg pt-3 border-t border-slate-200/60 mt-2">
                <span>Нийт төлөх:</span>
                <span className="text-indigo-600">₮{grandTotal.toLocaleString()}</span>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 text-red-600 text-sm px-3 py-2 rounded-lg border border-red-100 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />{error}
              </div>
            )}

            <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2.5">
              <p className="text-xs text-blue-800 font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Info className="w-4 h-4" /> Чухал анхааруулга
              </p>
              <p className="text-xs text-blue-700 leading-relaxed">
                Та дараагийн хуудсанд гарах <strong>ГҮЙЛГЭЭНИЙ УТГЫГ</strong> банкныхаа шилжүүлэг хийхдээ заавал хуулж тавина уу. Энэ нь таны төлбөрийг автоматаар баталгаажуулах цор ганц арга юм!
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || syncing || hasUnavailableItems || !agreedToTerms || !!phoneError}
              className="w-full bg-[#4F46E5] hover:bg-[#4338ca] text-white py-3 rounded-xl font-bold text-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? "Илгээж байна..." : syncing ? "Үнэ шалгаж байна..." : "📦 Захиалга илгээх"}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
