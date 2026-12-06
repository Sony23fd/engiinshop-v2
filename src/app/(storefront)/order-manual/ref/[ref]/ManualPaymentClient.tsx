"use client"
import { Copy, Check } from "lucide-react"
import { useState } from "react"
import { useToast } from "@/components/ui/use-toast"
import { copyTextSafe } from "@/lib/clipboard"

interface ManualPaymentClientProps {
  label?: string
  value: string
  large?: boolean
  copyToastTitle?: string
  copyToastDescription?: string
}

export function ManualPaymentClient({ 
  label, 
  value, 
  large = false,
  copyToastTitle,
  copyToastDescription
}: ManualPaymentClientProps) {
  const [copied, setCopied] = useState(false)
  const { toast } = useToast()

  async function handleCopy() {
    const ok = await copyTextSafe(value)
    if (ok) {
      setCopied(true)
      toast({ 
        title: copyToastTitle || "Хуулагдлаа 📋", 
        description: copyToastDescription || value 
      })
      setTimeout(() => setCopied(false), 2000)
    } else {
      toast({
        variant: "destructive",
        title: "Шууд хуулах боломжгүй байна",
        description: "Кодыг удаан дарж байгаад хуулж авна уу."
      })
    }
  }

  return (
    <div className="w-full max-w-full min-w-0">
      {label && <p className="text-xs text-slate-400 mb-1">{label}</p>}
      <div 
        className="w-full max-w-full min-w-0 flex items-center justify-between gap-2 sm:gap-3 bg-white border border-slate-200 rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 group cursor-pointer hover:bg-slate-50 active:scale-[0.995] transition-all shadow-2xs" 
        onClick={handleCopy}
      >
        <span className={`min-w-0 flex-1 font-mono select-all break-all leading-snug ${large ? 'text-[15px] sm:text-xl font-black tracking-normal sm:tracking-wider text-slate-900' : 'text-sm sm:text-base font-semibold text-slate-800'}`}>
          {value}
        </span>
        <button 
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            handleCopy()
          }}
          className={`shrink-0 whitespace-nowrap px-2.5 py-2 sm:px-3 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold ${
            copied 
              ? 'bg-green-100 text-green-700 border border-green-200' 
              : 'bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 border border-slate-200 text-slate-700'
          }`}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-green-600" />
              <span>Хуулсан</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Хуулах</span>
            </>
          )}
        </button>
      </div>
    </div>
  )
}
