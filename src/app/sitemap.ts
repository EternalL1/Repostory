import type { MetadataRoute } from 'next'
import { SITE_URL } from '../lib/site'

// The home page is the only public page; shared Stories are private links and expire
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE_URL, changeFrequency: 'monthly', priority: 1 }]
}
