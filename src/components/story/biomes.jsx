// The When slide's landscapes: one pixel biome per time of day, standing on the horizon while the sky changes above
// it. Drawn like the rest of the Story's pixel art (crisp-edged SVG rects), 40 × 16 pixels, as wide as the slide.
// Each has one small, slow idle in the same spirit as the campfire's sparks.

const W = 40
const H = 16
const GROUND = H - 1

// a fixed pseudo-random sequence, so every biome looks the same on every load
const seeded = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/** A rolling hill: its top row at each x, filled down to the bottom. */
function hill(px, color, base, amp, freq, phase) {
  for (let x = 0; x < W; x++) {
    const top = Math.round(base + amp * Math.sin(x * freq + phase))
    for (let y = top; y < H; y++) px.push({ x, y, fill: color })
  }
}

/** A pine: a stepped triangle `h` tall with its trunk on the ground. */
function pine(px, cx, h, color, trunk) {
  for (let i = 0; i < h - 1; i++) {
    const y = GROUND - h + 1 + i
    const half = Math.min(3, Math.floor((i + 1) / 2))
    for (let x = cx - half; x <= cx + half; x++) if (x >= 0 && x < W) px.push({ x, y, fill: color })
  }
  px.push({ x: cx, y: GROUND, fill: trunk })
}

// Night: a pine forest, with fireflies drifting between the trees
function forest() {
  const px = []
  for (let x = 0; x < W; x++) px.push({ x, y: GROUND, fill: '#0a1a16' })
  ;[1, 7, 12, 18, 24, 29, 35].forEach((x, i) => pine(px, x, 7 + Math.round(seeded(i) * 2), '#1f4d40', '#1c130c'))
  ;[3, 9, 15, 21, 27, 32, 38].forEach((x, i) => pine(px, x, 9 + Math.round(seeded(i + 9) * 3), '#0c271f', '#1c130c'))
  const idle = [
    { x: 5, y: 9, d: 0, ms: 3400 },
    { x: 13, y: 7, d: 900, ms: 4100 },
    { x: 19, y: 11, d: 1800, ms: 3700 },
    { x: 26, y: 8, d: 400, ms: 4400 },
    { x: 33, y: 10, d: 1300, ms: 3900 },
    { x: 37, y: 6, d: 2400, ms: 4200 },
  ].map((f, i) => ({ x: f.x, y: f.y, fill: '#e8ff7a', className: 'story-firefly', style: { '--d': `${f.d}ms`, '--ms': `${f.ms}ms`, '--dx': `${i % 2 ? -1 : 1}px` } }))
  return { px, idle }
}

// Early morning: a meadow under drifting mist, flowers opening on the near hill
function meadow() {
  const px = []
  hill(px, '#86c97f', 8, 2.5, 1 / 6, 0)
  hill(px, '#55a95d', 12, 1.5, 1 / 5, 2)
  for (let x = 2; x < W; x += 5) {
    const top = Math.round(12 + 1.5 * Math.sin(x / 5 + 2))
    px.push({ x, y: top, fill: x % 10 === 2 ? '#ffd23f' : '#ff8fb1' })
  }
  // patches of mist, not a dotted line: runs of a few pixels with open sky between
  const mist = (y, shift) => {
    const row = []
    for (let x = 0; x < W; x++) if (Math.sin((x + shift) / 3.2) + Math.sin((x + shift) / 1.7) * 0.4 > 0.55) row.push({ x, y, fill: '#ffffff' })
    return row
  }
  return {
    px,
    groups: [
      { className: 'story-mist', style: { '--d': '0ms', opacity: 0.4 }, px: [...mist(10, 0), ...mist(11, 1)] },
      { className: 'story-mist', style: { '--d': '-3500ms', opacity: 0.3 }, px: mist(13, 9) },
    ],
  }
}

// Morning: green hills with a windmill turning slowly
const HUB = { x: 28, y: 6 }
function windmill() {
  const px = []
  hill(px, '#93d36c', 10, 1.5, 1 / 7, 1)
  hill(px, '#5fb95a', 13, 1, 1 / 4, 0)
  // the tower, widening toward the ground, with a door
  for (let y = HUB.y + 1; y < H; y++) {
    const half = y < 10 ? 0 : 1
    for (let x = HUB.x - half; x <= HUB.x + 1 + half; x++) px.push({ x, y, fill: '#f4efe6' })
  }
  px.push({ x: HUB.x, y: 13, fill: '#7a4a2a' }, { x: HUB.x + 1, y: 13, fill: '#7a4a2a' }, { x: HUB.x, y: 14, fill: '#7a4a2a' }, { x: HUB.x + 1, y: 14, fill: '#7a4a2a' })
  // a round tree or two
  for (const [cx, cy] of [[8, 10], [12, 11]]) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (Math.abs(dx) + Math.abs(dy) < 2 || dy === 0) px.push({ x: cx + dx, y: cy + dy, fill: '#3e8f4a' })
    px.push({ x: cx, y: cy + 2, fill: '#6b4423' })
  }
  const blades = []
  for (let i = 1; i <= 4; i++) {
    blades.push({ x: HUB.x, y: HUB.y - i, fill: '#e9dfcf' }, { x: HUB.x + 1, y: HUB.y + 1 + i, fill: '#e9dfcf' })
    blades.push({ x: HUB.x - i, y: HUB.y + 1, fill: '#e9dfcf' }, { x: HUB.x + 1 + i, y: HUB.y, fill: '#e9dfcf' })
  }
  blades.push({ x: HUB.x, y: HUB.y, fill: '#c9b89c' }, { x: HUB.x + 1, y: HUB.y, fill: '#c9b89c' }, { x: HUB.x, y: HUB.y + 1, fill: '#c9b89c' }, { x: HUB.x + 1, y: HUB.y + 1, fill: '#c9b89c' })
  return { px, groups: [{ className: 'story-windmill', style: { transformOrigin: `${HUB.x + 1}px ${HUB.y + 1}px` }, px: blades }] }
}

// Afternoon: a beach, sun glinting on the waves and a sailboat drifting along
function beach() {
  const px = []
  const sea = ['#2f8fd8', '#3a9fe5', '#47b0ef', '#5cc4f4']
  sea.forEach((fill, i) => {
    for (let x = 0; x < W; x++) px.push({ x, y: 9 + i, fill })
  })
  for (let y = 13; y < H; y++) for (let x = 0; x < W; x++) px.push({ x, y, fill: (x * 5 + y * 3) % 11 === 0 ? '#e2c071' : '#f2d48a' })
  // a palm on the left
  ;[[4, 14], [4, 13], [4, 12], [5, 11], [5, 10], [5, 9], [6, 8]].forEach(([x, y]) => px.push({ x, y, fill: '#8a5a2b' }))
  ;[[3, 7], [4, 6], [5, 6], [6, 6], [7, 6], [8, 7], [9, 8], [2, 8], [6, 7], [7, 7], [4, 7], [5, 7]].forEach(([x, y]) => px.push({ x, y, fill: '#2f9e5b' }))
  const idle = []
  for (let y = 9; y < 13; y++) for (let x = 0; x < W; x++) if ((x * 3 + y * 5) % 9 === 0) idle.push({ x, y, fill: '#ffffff', className: 'story-glint-px', style: { '--d': `${-((x * 37 + y * 11) % 3000)}ms` } })
  const boat = [
    ...[16, 17, 18, 19].map((x) => ({ x, y: 8, fill: '#7a3d1f' })),
    ...[17, 18].map((x) => ({ x, y: 9, fill: '#5a2c14' })),
    ...[4, 5, 6, 7].map((y) => ({ x: 18, y, fill: '#5a3214' })),
    { x: 17, y: 5, fill: '#ffffff' }, { x: 17, y: 6, fill: '#ffffff' }, { x: 16, y: 6, fill: '#ffffff' }, { x: 17, y: 7, fill: '#ffffff' }, { x: 16, y: 7, fill: '#ffffff' }, { x: 15, y: 7, fill: '#ffffff' },
  ]
  return { px, idle, groups: [{ className: 'story-sail', px: boat }] }
}

// Evening: a city skyline, its windows lighting up and going dark one by one
function city() {
  const px = []
  const idle = []
  const buildings = [[0, 4, 7], [4, 3, 10], [7, 5, 6], [12, 4, 12], [16, 3, 8], [19, 6, 10], [25, 3, 13], [28, 5, 7], [33, 3, 11], [36, 4, 8]]
  buildings.forEach(([bx, bw, bh], b) => {
    const body = b % 2 ? '#241d4a' : '#1b1638'
    for (let x = bx; x < bx + bw; x++) for (let y = H - bh; y < H; y++) px.push({ x, y, fill: body })
    for (let x = bx + 1; x < bx + bw - 1; x += 2)
      for (let y = H - bh + 1; y < GROUND; y += 2) {
        const r = seeded(x * 31 + y * 7)
        if (r < 0.3) idle.push({ x, y, fill: '#ffd27a', className: 'story-window', style: { '--d': `${-Math.round(r * 20000)}ms`, '--ms': `${4000 + Math.round(seeded(x + y) * 4000)}ms` } })
        else px.push({ x, y, fill: r < 0.62 ? '#ffd27a' : '#120e26' })
      }
  })
  // an antenna on the tallest tower, its light blinking
  px.push({ x: 26, y: 1, fill: '#3a3266' }, { x: 26, y: 2, fill: '#3a3266' })
  idle.push({ x: 26, y: 0, fill: '#ff5a4e', className: 'story-cursor' })
  return { px, idle }
}

/** The biome for each persona's hours: who's awake decides where the slide is. */
const BIOMES = {
  'Night Owl': forest(),
  'Early Bird': meadow(),
  'Morning Maker': windmill(),
  'Daytime Shipper': beach(),
  'Evening Hacker': city(),
}

const Pixel = ({ x, y, fill, className, style }) => <rect x={x} y={y} width="1" height="1" fill={fill} className={className} style={style} />

/**
 * The landscape on the horizon. All five stand stacked; the one for `name` shows and the rest fade out, so as the
 * clock sweeps through the day one place crossfades into the next (a transition, so a quick sweep retargets it
 * instead of restarting).
 */
export function Biome({ name }) {
  return (
    <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
      {Object.entries(BIOMES).map(([key, b]) => (
        <svg
          key={key}
          viewBox={`0 0 ${W} ${H}`}
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full transition-opacity duration-[400ms] ease-out-strong"
          style={{ opacity: key === name ? 1 : 0 }}
        >
          {b.px.map((p, i) => <Pixel key={i} {...p} />)}
          {b.groups?.map((g, i) => (
            <g key={i} className={g.className} style={g.style}>
              {g.px.map((p, j) => <Pixel key={j} {...p} />)}
            </g>
          ))}
          {b.idle?.map((p, i) => <Pixel key={`i${i}`} {...p} />)}
        </svg>
      ))}
    </div>
  )
}
