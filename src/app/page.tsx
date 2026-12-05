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
  browserRequirements: 'Requires JavaScript',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  featureList: [
    'A tap-through Story of a repository’s history, with a card to share',
    'An interactive commit graph',
    'Team insights: who committed what, and when',
    'Side-by-side comparison of two commits',
  ],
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
