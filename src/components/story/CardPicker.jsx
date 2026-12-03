// The last slide: the share card. Swipe (or tap) through the layouts and pick a color; these canvases are drawn by
// lib/storyImage.ts, the same code that saves the image, so what the viewer picks is exactly what they get.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LAYOUTS, PALETTES, paintCard } from '../../lib/storyImage'

const u = (n) => `${n}cqw`
const d = (ms) => ({ '--d': `${ms}ms` })
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)' // --ease-out-strong
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
// the card's height: as tall as the slide allows around the title, the controls and the player's buttons
const CARD_H = 'min(108cqw, 57cqh)'

export default function CardPicker({ s, card, onCard }) {
  const scroller = useRef(null)
  const cards = useRef([])
  const canvases = useRef([])
  const [active, setActive] = useState(() => Math.max(0, LAYOUTS.findIndex((l) => l.id === card.layout)))
  const painted = useRef(false)

  // every layout in the chosen color; a recolor blurs through, so it reads as one card changing, not two swapping
  useEffect(() => {
    let live = true
    const first = !painted.current
    painted.current = true
    LAYOUTS.forEach((l, i) => {
      const c = canvases.current[i]
      if (!c) return
      paintCard(c, s, { layout: l.id, palette: card.palette }).then(() => {
        if (!live || first || reducedMotion()) return
        c.animate([{ filter: 'blur(2px)', opacity: 0.7 }, { filter: 'blur(0px)', opacity: 1 }], { duration: 220, easing: EASE_OUT })
      })
    })
    return () => {
      live = false
    }
  }, [s, card.palette])

  const offsetOf = (i) => {
    const el = cards.current[i]
    const box = scroller.current
    return el.offsetLeft - (box.clientWidth - el.clientWidth) / 2
  }

  // open on the layout picked last time, without scrolling to it
  useLayoutEffect(() => {
    if (scroller.current && cards.current[active]) scroller.current.scrollLeft = offsetOf(active)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const select = (i) => {
    scroller.current?.scrollTo({ left: offsetOf(i), behavior: reducedMotion() ? 'auto' : 'smooth' })
    setActive(i)
    onCard({ ...card, layout: LAYOUTS[i].id })
  }

  // the card nearest the middle is the one picked, while the viewer swipes
  const frame = useRef(0)
  const onScroll = () => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const box = scroller.current
      if (!box) return
      const mid = box.scrollLeft + box.clientWidth / 2
      let best = 0
      cards.current.forEach((el, i) => {
        if (el && Math.abs(el.offsetLeft + el.clientWidth / 2 - mid) < Math.abs(cards.current[best].offsetLeft + cards.current[best].clientWidth / 2 - mid)) best = i
      })
      if (best !== active) {
        setActive(best)
        onCard({ ...card, layout: LAYOUTS[best].id })
      }
    })
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  // presses here pick a card or a color; they must not reach the player as a tap to go back
  const stop = (e) => e.stopPropagation()

  return (
    <div className="relative flex h-full flex-col items-center" style={{ paddingTop: u(17), '--card-h': CARD_H }}>
      <p className="story-rise m-0 font-mono font-medium uppercase opacity-70" style={{ ...d(0), fontSize: u(3.2), letterSpacing: '0.2em' }}>
        Pick your card
      </p>
      <div
        ref={scroller}
        onScroll={onScroll}
        onPointerDown={stop}
        onPointerUp={stop}
        className="flex w-full flex-none snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        style={{ gap: u(4), marginTop: u(4), padding: `${u(2)} calc(50% - var(--card-h) * 9 / 32)`, scrollbarWidth: 'none' }}
      >
        {LAYOUTS.map((l, i) => (
          <div key={l.id} ref={(el) => { cards.current[i] = el }} className="story-rise flex-none snap-center" style={d(120 + i * 70)}>
            <button
              type="button"
              onClick={() => select(i)}
              aria-label={`${l.label} card`}
              aria-pressed={i === active}
              className="block cursor-pointer overflow-hidden transition-[transform,opacity] duration-250 ease-out-strong"
              style={{
                height: 'var(--card-h)',
                aspectRatio: '9 / 16',
                borderRadius: u(2.4),
                boxShadow: `0 ${u(2)} ${u(6)} rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.12)`,
                transform: i === active ? 'none' : 'scale(0.9)',
                opacity: i === active ? 1 : 0.55,
              }}
            >
              <canvas ref={(el) => { canvases.current[i] = el }} aria-hidden="true" className="block h-full w-full" />
            </button>
          </div>
        ))}
      </div>

      <div className="story-rise flex" role="group" aria-label="Layout" onPointerDown={stop} onPointerUp={stop} style={{ ...d(380), gap: u(5), marginTop: u(3.5) }}>
        {LAYOUTS.map((l, i) => (
          <button
            key={l.id}
            type="button"
            onClick={() => select(i)}
            aria-pressed={i === active}
            className="press cursor-pointer font-bold"
            style={{ fontSize: u(3.6), opacity: i === active ? 1 : 0.5, borderBottom: `${u(0.5)} solid ${i === active ? 'currentColor' : 'transparent'}`, paddingBottom: u(0.6) }}
          >
            {l.label}
          </button>
        ))}
      </div>

      <div className="story-rise flex" role="group" aria-label="Color" onPointerDown={stop} onPointerUp={stop} style={{ ...d(460), gap: u(3), marginTop: u(3.5) }}>
        {PALETTES.map((p) => {
          const on = p.id === card.palette
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onCard({ ...card, palette: p.id })}
              aria-label={`${p.label} color`}
              aria-pressed={on}
              className="press cursor-pointer rounded-full transition-[box-shadow] duration-200 ease-out-strong"
              style={{
                width: u(8),
                height: u(8),
                background: `linear-gradient(135deg, ${p.bg} 55%, ${p.accent} 55%)`,
                boxShadow: on ? `0 0 0 ${u(0.7)} #15171c, 0 0 0 ${u(1.3)} #ffffff` : `inset 0 0 0 ${u(0.4)} rgba(255,255,255,0.3)`,
              }}
            />
          )
        })}
      </div>
    </div>
  )
}
