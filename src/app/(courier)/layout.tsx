import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Хүргэлтийн систем",
  description: "Хүргэлтийн ажилтанд зориулсан шуурхай удирдлагын систем",
  robots: { index: false, follow: false },
}

export default function CourierLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 antialiased selection:bg-indigo-500 selection:text-white">
      {children}
    </div>
  )
}
