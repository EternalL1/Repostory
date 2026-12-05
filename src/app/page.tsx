import type { Metadata } from 'next'
import { SITE_DESCRIPTION, SITE_URL } from '../lib/site'
import App from '../components/App'

export const metadata: Metadata = { alternates: { canonical: '/' } }

// structured data so search engines can show Repostory as a web app
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Repostory',
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Any',
}

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      {/* rendered on the server too, so the landing's heading and copy are in the HTML before any JavaScript runs */}
      <App />
    </>
  )
}
