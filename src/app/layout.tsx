import { ReactNode } from "react"
import type { Metadata, Viewport } from "next"
import { Outfit } from "next/font/google"
import { ToastProvider } from "@/components/ui/use-toast"
import { getShopSettings } from "@/app/actions/settings-actions"
import { getSeoDefaultsFromSettings, getSiteUrl } from "@/lib/seo-utils"
import "./globals.css"

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" })

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4e3dc7",
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getShopSettings()
  const seo = getSeoDefaultsFromSettings(settings)
  const siteUrl = getSiteUrl()

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: seo.title,
      template: `%s | ${seo.siteName}`,
    },
    description: seo.description,
    keywords: seo.keywords,
    applicationName: seo.siteName,
    authors: [{ name: seo.siteName, url: siteUrl }],
    creator: seo.siteName,
    publisher: seo.siteName,
    alternates: {
      canonical: "/",
    },
    openGraph: {
      type: "website",
      locale: "mn_MN",
      url: siteUrl,
      siteName: seo.siteName,
      title: seo.title,
      description: seo.description,
      images: [
        {
          url: seo.ogImageUrl,
          width: 1200,
          height: 630,
          alt: seo.title,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [seo.ogImageUrl],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    formatDetection: {
      telephone: false,
    },
  }
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="mn" className={`${outfit.variable} ${outfit.className}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var origError = console.error;
                  console.error = function() {
                    for (var i = 0; i < arguments.length; i++) {
                      var str = "";
                      try { str = String(arguments[i] || ""); } catch (e) {}
                      if (str.indexOf("bis_skin_checked") !== -1) {
                        return;
                      }
                    }
                    origError.apply(console, arguments);
                  };
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-slate-50 flex flex-col font-sans font-medium" suppressHydrationWarning>
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  )
}
