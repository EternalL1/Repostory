import { ImageResponse } from 'next/og'
import { Logo } from '../components/Logo'

// The browser-tab favicon: the pixel logo on the app's dark background
export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0c0f', borderRadius: 6 }}>
        <Logo size={27} />
      </div>
    ),
    size,
  )
}
