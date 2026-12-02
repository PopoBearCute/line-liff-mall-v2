import React from "react"
import type { Metadata } from 'next'
import Script from 'next/script'
import { Toaster } from "@/components/ui/sonner"
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://cpcmall.shop'),
  title: '行動商城團購 DM 產生器',
  description: '當期團購品項一鍵勾選產出紙本 PDF、分享 LINE 下單圖卡',
  openGraph: {
    title: '行動商城團購 DM 產生器',
    description: '當期團購品項一鍵勾選產出紙本 PDF、分享 LINE 下單圖卡',
    images: [
      {
        url: '/mall-icon.png',
        width: 800,
        height: 800,
        alt: '行動商城團購',
      },
    ],
  },
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/mall-icon.png',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/mall-icon.png',
        sizes: '192x192',
        type: 'image/png',
      },
    ],
    apple: '/mall-icon.png',
    shortcut: '/mall-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-TW">
      <head>
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          strategy="afterInteractive"
        />
      </head>
      <body className={`font-sans antialiased`}>
        {children}
        <Toaster position="top-center" duration={2500} />
      </body>
    </html>
  )
}
