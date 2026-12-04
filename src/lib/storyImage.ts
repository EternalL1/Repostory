// Draws the Story's share card to a 1080×1920 canvas (the size stories use). Three layouts in five colors; the card
// picker on the last slide paints these same canvases, so what the viewer picks is exactly what they save.
import { LANGUAGE_COLORS, STORY_LANES } from '../components/story/art'
import { GREENS } from '../components/story/CalendarGrid'
import { MASCOTS } from '../components/story/pixelArt'
import { HERO } from '../components/story/slides'
import { badge, clock12, fileLabels, fmt, isSolo, type StoryStats, summaryLabels } from './story'

const W = 1080
const H = 1920
const U = W / 100 // 1cqw
const SANS = '"Mona Sans Variable", -apple-system, "Segoe UI", Helvetica, Arial, sans-serif'
const MONO = '"Monaspace Neon", ui-monospace, Menlo, Consolas, monospace'
const LOGO = ['BBB......', 'BBB......', 'BBB......', '.BPP.....', '.B..PPPPP', '.B....PPP', 'GGG...PPP', 'GGG......', 'GGG......']
const LOGO_COLORS: Record<string, string> = { B: STORY_LANES[0], G: STORY_LANES[1], P: STORY_LANES[2] }
const langColor = (name: string, i: number) => (LANGUAGE_COLORS as Record<string, string>)[name] || STORY_LANES[i % STORY_LANES.length]

export type CardLayout = 'poster' | 'tiles' | 'headline'
export const LAYOUTS: { id: CardLayout; label: string }[] = [
  { id: 'poster', label: 'Poster' },
  { id: 'tiles', label: 'Tiles' },
  { id: 'headline', label: 'Headline' },
]

/** A card's colors: text, the accent and the text on it, and the second number's color. From the slides' own palette. */
export type Palette = { id: string; label: string; bg: string; fg: string; accent: string; onAccent: string; num: string }
export const PALETTES: Palette[] = [
  { id: 'night', label: 'Night', bg: '#15171c', fg: '#ffffff', accent: '#b8f34a', onAccent: '#0e2a04', num: GREENS[4] },
  { id: 'pink', label: 'Pink', bg: '#ff4fa3', fg: '#16030c', accent: '#ffd23f', onAccent: '#2b1600', num: '#7a0a3d' },
  { id: 'lime', label: 'Lime', bg: '#b8f34a', fg: '#0e2a04', accent: '#2d3cff', onAccent: '#ffffff', num: '#2d3cff' },
  { id: 'blue', label: 'Blue', bg: '#2d3cff', fg: '#ffffff', accent: '#ffd23f', onAccent: '#2b1600', num: '#ffd23f' },
  { id: 'paper', label: 'Paper', bg: '#fff6e5', fg: '#1a1028', accent: '#d6286b', onAccent: '#ffffff', num: '#d6286b' },
]

export type CardStyle = { layout: CardLayout; palette: string }
export const DEFAULT_CARD: CardStyle = { layout: 'poster', palette: 'night' }
export const paletteOf = (id: string) => PALETTES.find((p) => p.id === id) || PALETTES[0]

/** `hex` at opacity `a`, for the softer text and the tiles. */
function alpha(hex: string, a: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r},${g},${b},${a})`
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

/** Fits a file label, shortening its folder before its file name ("repo…/README.md"). */
function fitPath(ctx: CanvasRenderingContext2D, label: string, max: number): string {
  if (ctx.measureText(label).width <= max) return label
  const cut = label.lastIndexOf('/') + 1
  if (!cut) return fit(ctx, label, max)
  const name = label.slice(cut)
  let folder = label.slice(0, cut - 1)
  while (folder.length > 1 && ctx.measureText(`${folder}…/${name}`).width > max) folder = folder.slice(0, -1)
  return ctx.measureText(`${folder}…/${name}`).width <= max ? `${folder}…/${name}` : fit(ctx, name, max)
}

/** The largest size up to `max` (in px) at which `text` fits `width` in this weight and family. */
function sizeToFit(ctx: CanvasRenderingContext2D, text: string, width: number, max: number, font: (px: number) => string) {
  ctx.font = font(max)
  const w = ctx.measureText(text).width
  return w <= width ? max : Math.max(max * 0.4, (max * width) / w)
}

let fontsReady: Promise<unknown> | null = null
const loadFonts = () =>
  (fontsReady ??= Promise.all([document.fonts.load(`800 40px ${SANS}`), document.fonts.load(`500 40px ${SANS}`), document.fonts.load(`500 40px ${MONO}`), document.fonts.load(`700 40px ${MONO}`)]).catch(() => {
    /* fall back to whatever font is there */
  }))

const pct = (x: number) => (x > 0 && x < 0.01 ? '<1' : String(Math.round(x * 100)))

// ── shared pieces ──────────────────────────────────────────────────────────────────────────────────────────────

const PAD = 7 * U

/** Repository name on the left, year in the accent on the right; returns the baseline. */
function header(ctx: CanvasRenderingContext2D, s: StoryStats, p: Palette) {
  const y = 13 * U + 3.4 * U
  ctx.font = `500 ${3.4 * U}px ${MONO}`
  ctx.fillStyle = alpha(p.fg, 0.8)
  ctx.fillText(fit(ctx, s.name, W - PAD * 2 - 15 * U), PAD, y)
  ctx.font = `700 ${3.4 * U}px ${MONO}`
  ctx.fillStyle = p.id === 'night' ? p.accent : p.fg
  ctx.textAlign = 'right'
  ctx.fillText(s.year, W - PAD, y)
  ctx.textAlign = 'left'
  return y
}

/** Logo and name bottom left, the date range bottom right. */
function footer(ctx: CanvasRenderingContext2D, s: StoryStats, p: Palette) {
  const fy = H - 6 * U
  const lp = (3.4 * U * 1.1) / 9
  LOGO.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (!LOGO_COLORS[ch]) return
      ctx.fillStyle = LOGO_COLORS[ch]
      ctx.fillRect(PAD + i * lp, fy - 9 * lp + j * lp + 0.3 * U, Math.ceil(lp), Math.ceil(lp))
    }),
  )
  ctx.font = `700 ${3.4 * U}px ${SANS}`
  ctx.fillStyle = p.fg
  ctx.fillText('Repostory', PAD + 9 * lp + 2 * U, fy)
  ctx.font = `500 ${3.4 * U}px ${MONO}`
  ctx.fillStyle = alpha(p.fg, 0.7)
  ctx.textAlign = 'right'
  ctx.fillText(s.range, W - PAD, fy)
  ctx.textAlign = 'left'
}

/** The persona's pixel mascot, `size` px wide, top left at x, y. */
function mascot(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number) {
  const m = MASCOTS[name as keyof typeof MASCOTS]
  const px = size / 16
  m.map.forEach((row: string, j: number) =>
    [...row.padEnd(16, '.')].forEach((ch, i) => {
      const c = (m.colors as Record<string, string>)[ch]
      if (!c) return
      ctx.fillStyle = c
      ctx.fillRect(x + i * px, y + j * px, Math.ceil(px), Math.ceil(px))
    }),
  )
}

function tile(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 3 * U)
  ctx.fill()
}

/** The languages as one bar of colored segments, a hairline apart. */
function languageBar(ctx: CanvasRenderingContext2D, langs: StoryStats['languages'], x: number, y: number, w: number, h: number) {
  const total = langs.reduce((n, l) => n + l.share, 0) || 1
  const gap = 0.5 * U
  let at = x
  langs.forEach((l, i) => {
    const sw = Math.max(h * 0.5, (l.share / total) * (w - gap * (langs.length - 1)))
    ctx.fillStyle = langColor(l.name, i)
    ctx.beginPath()
    ctx.roundRect(at, y, Math.min(sw, x + w - at), h, h / 2)
    ctx.fill()
    at += sw + gap
  })
}

// ── layouts ────────────────────────────────────────────────────────────────────────────────────────────────────

/** The Summary slide as a poster: the persona's mascot in its sky, names, files and two big numbers. */
function poster(ctx: CanvasRenderingContext2D, s: StoryStats, p: Palette) {
  let y = header(ctx, s, p)

  y += 3 * U
  const m = MASCOTS[s.persona.name as keyof typeof MASCOTS]
  const heroW = W - PAD * 2
  const heroH = HERO.h * U
  const sky = ctx.createLinearGradient(0, y, 0, y + heroH)
  sky.addColorStop(0, m.sky[0])
  sky.addColorStop(1, m.sky[1])
  ctx.fillStyle = sky
  ctx.fillRect(PAD, y, heroW, heroH)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(PAD, y + heroH - HERO.ground * U, heroW, HERO.ground * U)
  mascot(ctx, s.persona.name, PAD + (heroW - HERO.mascot * U) / 2, y + heroH - (HERO.ground - 2) * U - HERO.mascot * U, HERO.mascot * U)
  // the name on its sticker, bottom left; the peak hour, bottom right
  ctx.font = `800 ${4 * U}px ${SANS}`
  const tw = ctx.measureText(s.persona.name).width
  ctx.fillStyle = m.accent
  ctx.beginPath()
  ctx.roundRect(PAD + 3 * U, y + heroH - 2 * U - 5.6 * U, tw + 3.2 * U, 5.6 * U, 1.2 * U)
  ctx.fill()
  ctx.fillStyle = '#1a1028'
  ctx.fillText(s.persona.name, PAD + 4.6 * U, y + heroH - 2 * U - 1.5 * U)
  ctx.font = `700 ${3 * U}px ${MONO}`
  ctx.fillStyle = m.light ? '#1a1028' : '#ffffff'
  ctx.textAlign = 'right'
  ctx.fillText(`PEAK ${clock12(s.peakHour)}`, PAD + heroW - 3 * U, y + heroH - 2.6 * U - 0.6 * U)
  ctx.textAlign = 'left'
  y += heroH + 7 * U

  // two columns, ranked 1, 2, 3… unless it is a single name (a Story about one person)
  const colW = (W - PAD * 2 - 5 * U) / 2
  const col = (x: number, title: string, items: string[], paths = false, ranked = true) => {
    ctx.font = `500 ${3.4 * U}px ${SANS}`
    ctx.fillStyle = alpha(p.fg, 0.7)
    ctx.fillText(title, x, y + 3.4 * U)
    ctx.font = `700 ${4 * U}px ${SANS}`
    ctx.fillStyle = p.fg
    items.forEach((t, i) => {
      const ly = y + 3.4 * U + 1.5 * U + (i + 1) * 6 * U - 1.2 * U
      const tx = ranked ? x + 5 * U : x
      if (ranked) ctx.fillText(String(i + 1), x, ly)
      ctx.fillText(paths ? fitPath(ctx, t, colW - 5 * U) : fit(ctx, t, x + colW - tx), tx, ly)
    })
  }
  col(PAD, summaryLabels(s).people, s.top.map((t) => t.name), false, !isSolo(s))
  col(PAD + colW + 5 * U, 'Most-changed files', s.hotspots.length ? fileLabels(s.hotspots.map((f) => f.path)) : ['—'], true)
  y += 3.4 * U + 1.5 * U + Math.max(s.top.length, s.hotspots.length, 1) * 6 * U + 5 * U

  ctx.font = `500 ${3.4 * U}px ${SANS}`
  ctx.fillStyle = alpha(p.fg, 0.7)
  ctx.fillText('Commits', PAD, y + 3.4 * U)
  ctx.fillText('Days in the green', PAD + colW + 5 * U, y + 3.4 * U)
  ctx.fillStyle = p.fg
  ctx.font = `800 ${9 * U}px ${SANS}`
  ctx.fillText(fmt(s.commits), PAD, y + 3.4 * U + 9 * U)
  ctx.fillStyle = p.num
  ctx.fillText(s.cal ? fmt(s.cal.activeDays) : '—', PAD + colW + 5 * U, y + 3.4 * U + 9 * U)

  footer(ctx, s, p)
}

/** Everything as a grid of tiles: commits in the accent, then streak, green days, peak hour, month, languages, badge. */
function tiles(ctx: CanvasRenderingContext2D, s: StoryStats, p: Palette) {
  header(ctx, s, p)
  const x0 = PAD
  const w = W - PAD * 2
  const gap = 2.4 * U
  const faint = alpha(p.fg, p.id === 'night' || p.id === 'blue' ? 0.08 : 0.07)
  const label = (text: string, x: number, y: number, color = alpha(p.fg, 0.7)) => {
    ctx.font = `500 ${3.2 * U}px ${MONO}`
    ctx.fillStyle = color
    ctx.fillText(text.toUpperCase(), x, y)
  }
  const big = (text: string, x: number, y: number, width: number, max: number, color = p.fg) => {
    const px = sizeToFit(ctx, text, width, max, (n) => `800 ${n}px ${SANS}`)
    ctx.font = `800 ${px}px ${SANS}`
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
  }
  const inset = 4 * U
  let y = 22 * U

  // row 1: commits (two thirds, in the accent) and the streak
  const h1 = 40 * U
  const wA = (w - gap) * 0.64
  tile(ctx, x0, y, wA, h1, p.accent)
  label('Commits', x0 + inset, y + 7 * U, alpha(p.onAccent, 0.75))
  big(fmt(s.commits), x0 + inset, y + 27 * U, wA - inset * 2, 17 * U, p.onAccent)
  ctx.font = `500 ${3.6 * U}px ${SANS}`
  ctx.fillStyle = alpha(p.onAccent, 0.8)
  ctx.fillText(`in ${fmt(s.spanDays)} days`, x0 + inset, y + 34 * U)
  const xB = x0 + wA + gap
  const wB = w - wA - gap
  tile(ctx, xB, y, wB, h1, faint)
  const streak = s.cal?.streak.len ?? 0
  label('Streak', xB + inset, y + 7 * U)
  big(streak ? fmt(streak) : '—', xB + inset, y + 27 * U, wB - inset * 2, 14 * U)
  ctx.font = `500 ${3.6 * U}px ${SANS}`
  ctx.fillStyle = alpha(p.fg, 0.7)
  ctx.fillText(streak === 1 ? 'day' : 'days in a row', xB + inset, y + 34 * U, wB - inset * 2)
  y += h1 + gap

  // row 2: days in the green, the peak hour with its mascot, the busiest month
  const h2 = 34 * U
  const w3 = (w - gap * 2) / 3
  const small = [
    { k: 'Green days', v: s.cal ? fmt(s.cal.activeDays) : '—', color: p.num },
    { k: 'Peak', v: clock12(s.peakHour), mascot: true },
    { k: 'Top month', v: s.peakMonth.slice(0, 3) },
  ]
  small.forEach((t, i) => {
    const x = x0 + i * (w3 + gap)
    tile(ctx, x, y, w3, h2, faint)
    label(t.k, x + inset * 0.8, y + 7 * U)
    if (t.mascot) mascot(ctx, s.persona.name, x + w3 - inset * 0.8 - 9 * U, y + 3 * U, 9 * U)
    big(t.v, x + inset * 0.8, y + 24 * U, w3 - inset * 1.6, 9.5 * U, t.color)
    if (t.mascot) {
      // the persona's name shrinks to fit the narrow tile rather than lose its end
      const px = sizeToFit(ctx, s.persona.name, w3 - inset * 1.6, 3 * U, (n) => `500 ${n}px ${SANS}`)
      ctx.font = `500 ${px}px ${SANS}`
      ctx.fillStyle = alpha(p.fg, 0.7)
      ctx.fillText(s.persona.name, x + inset * 0.8, y + 30 * U)
    }
  })
  y += h2 + gap

  // row 3: the languages, or else the word commits open with
  const h3 = 30 * U
  tile(ctx, x0, y, w, h3, faint)
  if (s.languages.length) {
    label('Languages', x0 + inset, y + 7 * U)
    languageBar(ctx, s.languages, x0 + inset, y + 11 * U, w - inset * 2, 4 * U)
    // the top three as a legend: dot, name, share
    let lx = x0 + inset
    ctx.font = `700 ${3.6 * U}px ${SANS}`
    s.languages.slice(0, 3).forEach((l, i) => {
      const text = `${l.name} ${pct(l.share)}%`
      ctx.fillStyle = langColor(l.name, i)
      ctx.beginPath()
      ctx.arc(lx + 1.2 * U, y + 22 * U - 1.2 * U, 1.2 * U, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = p.fg
      ctx.fillText(text, lx + 3.4 * U, y + 22 * U)
      lx += 3.4 * U + ctx.measureText(text).width + 4 * U
    })
  } else if (s.topWord) {
    label('Favorite first word', x0 + inset, y + 7 * U)
    big(`“${s.topWord.word}”`, x0 + inset, y + 21 * U, w * 0.6, 11 * U)
    ctx.font = `500 ${3.6 * U}px ${SANS}`
    ctx.fillStyle = alpha(p.fg, 0.7)
    ctx.textAlign = 'right'
    ctx.fillText(`${fmt(s.topWord.count)} times`, x0 + w - inset, y + 21 * U)
    ctx.textAlign = 'left'
  } else {
    label('Most commits on', x0 + inset, y + 7 * U)
    big(s.peakWeekday, x0 + inset, y + 21 * U, w - inset * 2, 11 * U)
  }
  y += h3 + gap

  // row 4: the badge
  const h4 = 26 * U
  tile(ctx, x0, y, w, h4, faint)
  const b = badge(s)
  label(isSolo(s) ? 'You are' : 'This repo is', x0 + inset, y + 7 * U, p.id === 'night' ? p.accent : alpha(p.fg, 0.7))
  big(b.name, x0 + inset, y + 16.5 * U, w - inset * 2, 8 * U)
  ctx.font = `500 ${3.6 * U}px ${SANS}`
  ctx.fillStyle = alpha(p.fg, 0.75)
  ctx.fillText(fit(ctx, b.line, w - inset * 2), x0 + inset, y + 22 * U)

  footer(ctx, s, p)
}

/** One giant number and a few big lines, like a magazine cover, with the badge as a sticker. */
function headline(ctx: CanvasRenderingContext2D, s: StoryStats, p: Palette) {
  header(ctx, s, p)
  const w = W - PAD * 2
  let y = 28 * U

  ctx.font = `500 ${3.6 * U}px ${MONO}`
  ctx.fillStyle = alpha(p.fg, 0.7)
  ctx.fillText(isSolo(s) ? 'YOU SHIPPED' : 'THIS REPO SHIPPED', PAD, y)
  const num = fmt(s.commits)
  const px = sizeToFit(ctx, num, w, 36 * U, (n) => `800 ${n}px ${SANS}`)
  y += px * 0.92
  ctx.font = `800 ${px}px ${SANS}`
  ctx.fillStyle = p.id === 'night' ? p.accent : p.fg
  ctx.fillText(num, PAD - px * 0.04, y)
  y += 10 * U
  ctx.font = `800 ${9 * U}px ${SANS}`
  ctx.fillStyle = p.fg
  ctx.fillText('commits', PAD, y)
  y += 5.5 * U
  ctx.font = `500 ${3.6 * U}px ${SANS}`
  ctx.fillStyle = alpha(p.fg, 0.7)
  ctx.fillText(`in ${fmt(s.spanDays)} days`, PAD, y)

  // the facts, one big line each, with a pixel bullet in the accent
  const streak = s.cal?.streak.len ?? 0
  const facts = [
    streak >= 2 && `${fmt(streak)}-day streak`,
    `${s.persona.name}, ${clock12(s.peakHour)}`,
    s.languages[0] ? `Mostly ${s.languages[0].name}` : s.topWord && `“${s.topWord.word}” ×${fmt(s.topWord.count)}`,
    s.cal && `${fmt(s.cal.activeDays)} days in the green`,
  ].filter(Boolean) as string[]
  y += 9 * U
  facts.slice(0, 4).forEach((f) => {
    y += 9.5 * U
    ctx.fillStyle = p.accent
    ctx.fillRect(PAD, y - 4.6 * U, 2.6 * U, 2.6 * U)
    const fpx = sizeToFit(ctx, f, w - 5 * U, 6.6 * U, (n) => `800 ${n}px ${SANS}`)
    ctx.font = `800 ${fpx}px ${SANS}`
    ctx.fillStyle = p.fg
    ctx.fillText(f, PAD + 5 * U, y)
  })

  // the badge sticker, tilted a little, above the footer
  const b = badge(s)
  ctx.save()
  ctx.font = `800 ${6 * U}px ${SANS}`
  const label = `★ ${b.name}`
  const bw = ctx.measureText(label).width + 6 * U
  const bh = 10 * U
  const bx = PAD
  const by = H - 34 * U
  ctx.translate(bx + bw / 2, by + bh / 2)
  ctx.rotate((-3 * Math.PI) / 180)
  ctx.fillStyle = p.accent
  ctx.beginPath()
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 2 * U)
  ctx.fill()
  ctx.fillStyle = p.onAccent
  ctx.fillText(label, -bw / 2 + 3 * U, bh / 2 - 3 * U)
  ctx.restore()
  ctx.font = `500 ${3.8 * U}px ${SANS}`
  ctx.fillStyle = alpha(p.fg, 0.8)
  ctx.fillText(fit(ctx, b.line, w), PAD, by + bh + 7 * U)

  footer(ctx, s, p)
}

const DRAW: Record<CardLayout, (ctx: CanvasRenderingContext2D, s: StoryStats, p: Palette) => void> = { poster, tiles, headline }

/** Paints the card onto `canvas` (sized to 1080×1920 here) once the fonts are in. */
export async function paintCard(canvas: HTMLCanvasElement, s: StoryStats, style: CardStyle = DEFAULT_CARD) {
  await loadFonts()
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const p = paletteOf(style.palette)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, W, H)
  DRAW[style.layout](ctx, s, p)
}

export async function renderCardPng(s: StoryStats, style: CardStyle = DEFAULT_CARD): Promise<Blob | null> {
  const c = document.createElement('canvas')
  await paintCard(c, s, style)
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'))
}

/**
 * Shares the card where the browser can (phones), otherwise downloads it. Says which happened, or null when nothing
 * left the page (the share sheet was closed, or the card couldn't be drawn).
 */
export async function savePoster(s: StoryStats, style: CardStyle = DEFAULT_CARD): Promise<'shared' | 'saved' | null> {
  const blob = await renderCardPng(s, style)
  if (!blob) return null
  const file = new File([blob], `${s.name.replace(/[^\w.-]+/g, '-')}-story.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file], title: `${s.name} on Repostory` })
      return 'shared'
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return null // the viewer closed the share sheet
      /* refused: fall through to a download */
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'saved'
}
