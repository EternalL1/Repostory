// Absolute base for share cards, canonical URLs, robots and sitemap: the production domain on Vercel, localhost in development
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:5173')

export const SITE_TITLE = 'Repostory: the story behind your Git history'
export const SITE_DESCRIPTION = 'Paste your git log and see its history as a graph, team insights and a tap-through Story you can share.'
