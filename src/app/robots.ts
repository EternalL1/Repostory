import type { MetadataRoute } from 'next'
import { SITE_URL } from '../lib/site'

// Shared Stories stay crawlable so link-preview bots (X, Slack) can read their cards; their pages opt out of
// search results with a noindex tag instead (see w/[slug]/page.tsx)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/kpi/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
