import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { fontVariables } from './fonts'
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from '../lib/site'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: 'Repostory',
  // shared Stories set their own title and description (see w/[slug]/page.tsx); the image files fill in og:image
  openGraph: { title: SITE_TITLE, description: SITE_DESCRIPTION, siteName: 'Repostory', type: 'website' },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION },
  // Google Search Console ownership check for gitlarp-repostory.vercel.app: keep it, Google re-checks it
  verification: { google: 'DSok_zwSBRIujrG8t5lftvJzBWLtJW388LKY9bLx7P4' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0c0f' },
    { media: '(prefers-color-scheme: light)', color: '#f5f6f8' },
  ],
}

// apply a saved theme choice before first paint (no flash of the wrong theme)
const themeScript = `try{const t=localStorage.getItem('repograph.theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch{}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // the theme script sets data-theme before React hydrates
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        {/* Vercel Web Analytics: page views and visitors, no cookies; does nothing until enabled in the Vercel project */}
        <Analytics />
      </body>
    </html>
  )
}
