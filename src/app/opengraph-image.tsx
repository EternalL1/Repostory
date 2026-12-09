import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { Logo } from '../components/Logo'

// The link-preview card for the home page, in the same palette as a shared Story's card (see w/[slug]/opengraph-image.tsx)
export const alt = 'Repostory: visualize your Git repository’s history'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const BG = '#15171c'
const LIME = '#b8f34a'

const font = (file: string) => readFile(join(process.cwd(), 'src/assets/og-fonts', file))

export default async function Image() {
  const [mona500, mona800] = await Promise.all([font('mona-sans-latin-500-normal.woff'), font('mona-sans-latin-800-normal.woff')])
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: BG, color: '#fff', fontFamily: 'Mona Sans', padding: '64px 72px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <Logo size={54} />
          <span style={{ fontSize: 44, fontWeight: 800 }}>Repostory</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <span style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>Your Git repository’s history, visualized</span>
          <span style={{ fontSize: 32, fontWeight: 500, color: 'rgba(255,255,255,0.7)' }}>
            A commit graph, branch comparison, team insights and a recap to share.
          </span>
        </div>
        <span style={{ fontSize: 26, fontWeight: 500, color: LIME }}>Graph · Compare · Team · Story</span>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Mona Sans', data: mona500, weight: 500 },
        { name: 'Mona Sans', data: mona800, weight: 800 },
      ],
    },
  )
}
