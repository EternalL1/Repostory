import { STORY_LANES } from './story/art'

// The 9×9 pixel logo, drawn with rects so next/og (Satori) can render it in the icons and preview cards
const LOGO = ['BBB......', 'BBB......', 'BBB......', '.BPP.....', '.B..PPPPP', '.B....PPP', 'GGG...PPP', 'GGG......', 'GGG......']
const LOGO_COLORS: Record<string, string> = { B: STORY_LANES[0], G: STORY_LANES[1], P: STORY_LANES[2] }

export const Logo = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 9 9" shapeRendering="crispEdges">
    {LOGO.flatMap((row, y) => [...row].map((ch, x) => (LOGO_COLORS[ch] ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={LOGO_COLORS[ch]} /> : null)))}
  </svg>
)
