// Absolute base for share cards, canonical URLs, robots and sitemap: the production domain on Vercel, localhost in development
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:5173')

export const SITE_TITLE = 'Repostory: visualize your Git repository’s history'
export const SITE_DESCRIPTION =
  'Visualize any Git repository’s history: an interactive commit graph, branch comparison and contributor insights. Paste a GitHub link or a git log. Free.'
