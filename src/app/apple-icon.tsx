import { ImageResponse } from 'next/og'
import { Logo } from '../components/Logo'

// Home-screen icon for iOS, which rounds the corners itself
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0c0f' }}>
        <Logo size={126} />
      </div>
    ),
    size,
  )
}
