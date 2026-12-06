"use client"

import { useState } from "react"
import { Truck, Copy, CheckCircle2, QrCode } from "lucide-react"
import { requestDelivery, checkDeliveryPayment, confirmManualDeliveryRequest } from "@/app/actions/order-actions"
import Image from "next/image"
import { useToast } from "@/components/ui/use-toast"
import { getUpcomingDeliveryDates } from "@/lib/utils"
import { copyTextSafe } from "@/lib/clipboard"

export default function DeliveryRequestButton({ orderIds, deliveryScheduleDays = "3,6" }: { orderIds: string[], deliveryScheduleDays?: string }) {
  const [open, setOpen] = useState(false)
  const [address, setAddress] = useState("")
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()

  const [qrData, setQrData] = useState<{ text: string, urls: any[], invoiceId: string } | null>(null)
  const [manualData, setManualData] = useState<any>(null)
  const [senderAccount, setSenderAccount] = useState("")
  const [checkingPayment, setCheckingPayment] = useState(false)
  const [copiedData, setCopiedData] = useState("")

  async function copyToClipboard(text: string, customMsg?: string) {
    const ok = await copyTextSafe(text)
    if (ok) {
      setCopiedData(text)
      toast({ 
        title: "Хуулагдлаа!", 
        description: customMsg || text 
      })
      setTimeout(() => setCopiedData(""), 2000)
    } else {
      toast({
        variant: "destructive",
        title: "Шууд хуулах боломжгүй байна",
        description: "Кодыг удаан дарж байгаад хуулж авна уу."
      })
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!address.trim()) return
    setLoading(true)
    setError(null)
    const res = await requestDelivery(orderIds, address, selectedDeliveryDate || undefined)
    setLoading(false)
    if (res.success) {
      const data = res as any;
      if (data.directlyConfirmed) {
        setDone(true)
        setOpen(false)
      } else if (data.isManual) {
        setManualData(data.manualData)
      } else if (data.invoiceId) {
        setQrData({ text: data.qpayQrText, urls: data.qpayUrls, invoiceId: data.invoiceId })
      }
    } else {
      setError(res.error || "Алдаа гарлаа")
    }
  }

  async function verifyPayment() {
    if (!qrData) return
    setCheckingPayment(true)
    setError(null)
    const res = await checkDeliveryPayment(orderIds, qrData.invoiceId)
    setCheckingPayment(false)
    if (res.success && res.paid) {
      setDone(true)
      setQrData(null)
      setOpen(false)
    } else if (res.success && !res.paid) {
      setError("Төлбөр хараахан төлөгдөөгүй байна. Дахин шалгана уу.")
    } else {
      setError(res.error || "Төлбөр шалгах үед алдаа гарлаа")
    }
  }

  async function handleManualConfirm() {
    setLoading(true)
    setError(null)
    const res = await confirmManualDeliveryRequest(
      orderIds, 
      address, 
      selectedDeliveryDate || undefined,
      senderAccount || undefined
    )
    setLoading(false)
    if (res.success) {
      setDone(true)
      setManualData(null)
      setOpen(false)
    } else {
      setError(res.error || "Алдаа гарлаа")
    }
  }

  if (done) {
    return (
      <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 rounded-lg px-4 py-3">
        <Truck className="w-4 h-4 mt-0.5" />
        <div>
          <p className="font-semibold">Хүргэлт амжилттай захиалагдлаа!</p>
          <p className="text-xs text-green-600">Таны бараа удахгүй хүргэгдэх болно.</p>
        </div>
      </div>
    )
  }

  if (manualData) {
    return (
      <div className="space-y-4 bg-white rounded-xl border p-5 shadow-sm animate-in fade-in">
        <div className="text-center mb-3">
          <p className="font-bold text-slate-800 text-[15px] flex justify-center items-center gap-2">
            💳 Карго & Хүргэлтийн төлбөр төлөх
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Карго болон хүргэлтийн төлбөр зориулалтын тусдаа дансанд ордог болохыг анхаарна уу.
          </p>
        </div>

        {/* Amount Summary */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm">
          {Number(manualData.cargoFee) > 0 ? (
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs text-slate-600">
                <span>Каргоны төлбөр:</span>
                <span className="font-bold text-slate-800">{Number(manualData.cargoFee).toLocaleString()} ₮</span>
              </div>
              <div className="flex justify-between items-center text-xs text-slate-600">
                <span>Хүргэлтийн хураамж:</span>
                <span className="font-bold text-slate-800">{Number(manualData.deliveryFee).toLocaleString()} ₮</span>
              </div>
              <div className="flex justify-between items-center pt-1.5 border-t border-slate-200">
                <span className="text-slate-800 font-extrabold text-sm">Нийт төлөх дүн:</span>
                <span className="font-black text-xl text-indigo-600">{Number(manualData.fee).toLocaleString()} ₮</span>
              </div>
            </div>
          ) : (
            <div className="flex justify-between items-center">
              <span className="text-slate-600 font-medium">Төлөх дүн:</span>
              <span className="font-black text-xl text-indigo-600">{Number(manualData.fee).toLocaleString()} ₮</span>
            </div>
          )}
        </div>

        {/* Step 1: Transaction Note First */}
        <div className="bg-red-50 border-2 border-red-300 p-4 rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-red-700 font-extrabold uppercase tracking-wider">1. Гүйлгээний утга (Эхлээд хуулна уу!)</span>
            <span className="bg-red-600 text-white text-[9px] font-bold px-2 py-0.5 rounded uppercase">Маш чухал</span>
          </div>
          <div className="bg-white border border-red-200 rounded-lg p-3 flex justify-between items-center gap-2 min-w-0 shadow-2xs">
            <span className="min-w-0 flex-1 font-bold text-sm text-red-950 font-mono leading-tight select-all break-all">
              {manualData.bank_note}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(manualData.bank_note, "Гүйлгээний утга хуулагдлаа! Одоо 2-р алхмын данс руу шилжүүлнэ үү.")}
              className="flex items-center gap-1.5 bg-red-100 hover:bg-red-200 text-red-700 px-2.5 py-1.5 rounded text-xs uppercase font-bold transition-colors shrink-0 whitespace-nowrap"
            >
              {copiedData === manualData.bank_note ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedData === manualData.bank_note ? "Хуулсан" : "Хуулах"}
            </button>
          </div>
          {manualData.instruction && (
            <p className="text-[11px] text-red-800 mt-2 font-medium bg-red-100/60 p-2 rounded">
              ℹ️ {manualData.instruction}
            </p>
          )}
          <p className="text-[11px] text-red-700 mt-1.5 font-medium">
            ⚠️ Банкны апп дээрээ шилжүүлэг хийхдээ гүйлгээний утга дээр ЗӨВХӨН энэ утгыг тавина уу.
          </p>
        </div>

        {/* Step 2: Account Details Second */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm space-y-3">
          <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">2. Дансны мэдээлэл (Шилжүүлэг хийх)</p>
          <div className="flex justify-between items-center pt-1 border-t border-slate-200">
            <span className="text-slate-500 font-medium">Хүлээн авах банк:</span>
            <span className="font-bold text-slate-800">{manualData.bank_name}</span>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap justify-between items-center gap-2 pt-1 min-w-0">
            <span className="text-slate-500 font-medium shrink-0">Карго данс:</span>
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <span className="font-bold text-slate-900 text-sm sm:text-base font-mono break-all select-all">{manualData.bank_account}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(manualData.bank_account, "Дансны дугаар хуулагдлаа. Банкны апп дээрээ гүйлгээний утгаа заавал наана уу!")}
                className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-1.5 rounded text-xs uppercase font-bold transition-colors border border-indigo-100 shrink-0 whitespace-nowrap"
              >
                {copiedData === manualData.bank_account ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedData === manualData.bank_account ? "Хуулсан" : "Хуулах"}
              </button>
            </div>
          </div>
          <div className="flex justify-between items-center pt-1 pb-1">
            <span className="text-slate-500 font-medium">Данс эзэмшигч:</span>
            <span className="font-bold text-slate-800">{manualData.bank_holder}</span>
          </div>
        </div>

        {/* Step 3: Confirmation and Optional Sender Account */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
          <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">3. Баталгаажуулах</p>
          <label className="font-medium text-slate-600 block">
            Шилжүүлсэн дансны дугаар (Сүүлийн 4 орон эсвэл данс / Заавал биш):
          </label>
          <input
            type="text"
            value={senderAccount}
            onChange={e => setSenderAccount(e.target.value)}
            placeholder="Жишээ: 5011... эсвэл Хаан банк"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 font-mono"
          />
          <p className="text-[10px] text-slate-400">Төлбөр шалгах явцыг түргэсгэхэд тусална.</p>
        </div>

        {error && (
          <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-2 text-center">{error}</p>
        )}

        <div className="space-y-2 pt-2">
          <button
            type="button"
            onClick={handleManualConfirm}
            disabled={loading}
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-all shadow-md active:scale-[0.99] flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {loading ? "Түр хүлээнэ үү..." : "Шилжүүлэг хийсэн, хүргэлтээ баталгаажуулах"}
          </button>
          <button
            type="button"
            onClick={() => setManualData(null)}
            className="w-full text-slate-500 hover:text-slate-700 py-1.5 text-xs font-semibold text-center block transition-colors"
          >
            Буцах
          </button>
        </div>
      </div>
    )
  }

  if (qrData) {
    return (
      <div className="space-y-4 bg-white rounded-xl border p-4 shadow-sm animate-in fade-in">
        <div className="text-center">
          <p className="font-bold text-slate-800 text-sm">Хүргэлтийн хураамж төлөх</p>
          <p className="text-xs text-slate-500 mt-1">Доорх QR кодыг уншуулж төлбөрөө төлнө үү</p>
        </div>

        <div className="flex justify-center bg-white p-2 rounded-xl mx-auto w-fit border">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrData.text)}`}
            alt="QPay QR"
            className="w-40 h-40 object-contain"
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {qrData.urls?.map((item: any, idx: number) => (
            <a
              key={idx}
              href={item.link}
              className="flex flex-col items-center justify-center p-2 rounded-xl border bg-slate-50 hover:bg-slate-100 transition-colors"
            >
              <img src={item.logo} alt={item.name} className="w-8 h-8 rounded-lg mb-1" />
              <span className="text-[10px] text-slate-600 font-medium truncate w-full text-center">{item.name}</span>
            </a>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-2 text-center">{error}</p>
        )}

        <button
          onClick={verifyPayment}
          disabled={checkingPayment}
          className="w-full py-2.5 bg-[#002f5a] text-white text-sm font-semibold rounded-xl hover:bg-[#001f3f] transition-colors flex items-center justify-center gap-2"
        >
          {checkingPayment ? "Шалгаж байна..." : "Төлбөр төлсөн (Шалгах)"}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Truck className="w-4 h-4" />
          Хүргэлт захиалах
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 bg-indigo-50 rounded-xl border border-indigo-100 p-4 animate-in fade-in">
          <label className="block text-sm font-semibold text-slate-800">
            🏠 Хүргүүлэх хаяг оруулна уу
          </label>
          <textarea
            value={address}
            onChange={e => setAddress(e.target.value)}
            rows={3}
            required
            placeholder="Дүүрэг, хороо, хаяг, утасны дугаар..."
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />

          <label className="block text-sm font-semibold text-slate-800 mt-2">
            📅 Хүргэлт гарах өдрийг сонгоно уу.
          </label>
          <div className="grid grid-cols-1 gap-2">
            {getUpcomingDeliveryDates(deliveryScheduleDays, 2).map((opt, i) => (
              <label key={i} className={`flex items-start gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors ${selectedDeliveryDate === opt.date.toISOString() ? 'border-indigo-500 bg-white' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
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

          {error && (
            <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-2">{error}</p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading || !address.trim()}
              className="flex-1 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {loading ? "Захиалж байна..." : "Батлах"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-sm text-slate-600 bg-white border rounded-lg hover:bg-slate-50 transition-colors"
            >
              Болих
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
