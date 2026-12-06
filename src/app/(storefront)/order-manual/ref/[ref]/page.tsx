import { getShopSettings } from "@/app/actions/settings-actions"
import { db } from "@/lib/db"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Clock, AlertCircle, Package } from "lucide-react"
import { ManualPaymentClient } from "./ManualPaymentClient"
import { PaymentConfirmationClient } from "./PaymentConfirmationClient"
import { formatSelectedOptions } from "@/lib/variant-utils"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Төлбөр төлөх заавар",
  robots: { index: false, follow: false },
}

export default async function ManualCheckoutPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params
  
  const orders = await db.order.findMany({
    where: { transactionRef: ref },
    include: {
      batch: {
        include: { product: true }
      }
    }
  })

  if (!orders || orders.length === 0) {
    notFound()
  }

  const settings = await getShopSettings()
  const totalAmount = orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)

  return (
    <div className="max-w-xl mx-auto px-3 py-6 sm:px-4 sm:py-16 min-h-screen">
      <div className="bg-white rounded-2xl shadow-sm border p-4 sm:p-8 space-y-6 sm:space-y-8 relative overflow-hidden">
        {/* Pending header */}
        <div className="text-center space-y-2.5 sm:space-y-3 relative z-10">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4">
            <Clock className="w-7 h-7 sm:w-8 sm:h-8 text-amber-600" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Таны захиалга хүлээн авлаа</h1>
          <p className="text-sm sm:text-base text-slate-500">
            Таны төлбөр төлөгдсөнөөр захиалга баталгаажна.
          </p>
        </div>

        {/* Amount */}
        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 sm:p-6 text-center space-y-4">
          <div>
            <p className="text-indigo-600 text-xs sm:text-sm font-semibold mb-1">ТӨЛБӨР ТӨЛӨХ ДҮН</p>
            <div className="text-3xl sm:text-4xl font-black text-indigo-900 font-mono">
              ₮{totalAmount.toLocaleString()}
            </div>
          </div>

          {/* Ordered items breakdown with options */}
          <div className="bg-white/80 rounded-lg p-3 border border-indigo-100 text-left divide-y divide-slate-100">
            {orders.map((o: any) => (
              <div key={o.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-slate-800 truncate">
                    {o.batch?.product?.name || "Бараа"}
                  </p>
                  {o.selectedOptions && Object.keys(o.selectedOptions).length > 0 && (
                    <div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                        🏷️ {formatSelectedOptions(o.selectedOptions)}
                      </span>
                    </div>
                  )}
                </div>
                <span className="font-extrabold text-slate-700 shrink-0">
                  {o.quantity} ш
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Step-by-step instructions */}
        <div className="space-y-6">
          {/* Step 1: Transaction Note First */}
          <div className="flex gap-3 sm:gap-4 min-w-0">
            <div className="hidden sm:flex w-8 h-8 rounded-full bg-red-100 text-red-600 font-bold items-center justify-center shrink-0 border border-red-200 mt-1">1</div>
            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex sm:hidden w-6 h-6 rounded-full bg-red-100 text-red-600 font-bold text-xs items-center justify-center shrink-0 border border-red-200">1</span>
                <h3 className="font-bold text-slate-800 text-base sm:text-lg">Гүйлгээний утга (Маш чухал!)</h3>
                <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">Эхлээд хуулна уу</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 font-medium">
                Банкны апп руугаа орохоос өмнө <strong>ЗӨВХӨН</strong> доорх кодыг эхлээд хуулж авна уу:
              </p>
              <div className="bg-red-50 border-2 border-red-300 p-3.5 sm:p-5 rounded-xl shadow-sm relative overflow-hidden min-w-0">
                <div className="hidden sm:block absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold px-3 py-1 rounded-bl-lg uppercase tracking-wider">1-р алхам</div>
                <div className="mb-3 sm:mt-2 min-w-0">
                  <ManualPaymentClient 
                    value={ref} 
                    large 
                    copyToastTitle="Гүйлгээний утга хуулагдлаа! 📋" 
                    copyToastDescription="Одоо доорх 2-р алхмын дансны дугаарыг хуулж шилжүүлэг хийнэ үү." 
                  />
                </div>
                <p className="text-xs text-red-700 leading-relaxed font-semibold">
                  ⚠️ Хэрэв та өөр зүйл бичвэл таны захиалга системд танигдахгүй бөгөөд баталгаажихгүй болохыг хатуу анхаарна уу!
                </p>
              </div>
            </div>
          </div>

          {/* Step 2: Account Details Second */}
          <div className="flex gap-3 sm:gap-4 min-w-0">
            <div className="hidden sm:flex w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 font-bold items-center justify-center shrink-0 border border-indigo-200 mt-1">2</div>
            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex sm:hidden w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-bold text-xs items-center justify-center shrink-0 border border-indigo-200">2</span>
                <h3 className="font-bold text-slate-800 text-base sm:text-lg">Дансны мэдээлэл</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-500">Гүйлгээний утгаа хуулсан бол доорх данс руу шилжүүлэг хийнэ үү.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200 min-w-0">
                <div className="min-w-0">
                  <p className="text-xs text-slate-400 mb-1">Хүлээн авагч банк</p>
                  <p className="font-bold text-slate-800 break-words">{settings.bank_name || "Хаан банк"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-slate-400 mb-1">Дансны нэр</p>
                  <p className="font-bold text-slate-800 break-words">{settings.bank_holder || "Байгууллага"}</p>
                </div>
                <div className="sm:col-span-2 pt-1 sm:pt-2 min-w-0">
                  <ManualPaymentClient 
                    label="Дансны дугаар" 
                    value={settings.bank_account || "Данс оруулаагүй байна"} 
                    copyToastTitle="Дансны дугаар хуулагдлаа! 🏦"
                    copyToastDescription={`${settings.bank_name || "Хаан банк"} - ${settings.bank_account || ""}`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Confirmation */}
          <div className="flex gap-3 sm:gap-4 min-w-0">
            <div className="hidden sm:flex w-8 h-8 rounded-full bg-slate-100 text-slate-500 font-bold items-center justify-center shrink-0 border border-slate-200 mt-1">3</div>
            <div className="flex-1 min-w-0 space-y-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex sm:hidden w-6 h-6 rounded-full bg-slate-100 text-slate-600 font-bold text-xs items-center justify-center shrink-0 border border-slate-200">3</span>
                <h3 className="font-bold text-slate-800 text-base sm:text-lg">Баталгаажуулах</h3>
              </div>
              <PaymentConfirmationClient />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
