"use client"

import { Copy, Check } from "lucide-react"
import { useState } from "react"
import { copyTextSafe } from "@/lib/clipboard"

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    const ok = await copyTextSafe(text)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold border transition-colors ${
        copied
          ? "bg-green-50 text-green-700 border-green-200"
          : "bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200"
      }`}
      title="Хуулах"
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-green-600" />
          <span>Хуулсан</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" />
          <span>Хуулах</span>
        </>
      )}
    </button>
  )
}
