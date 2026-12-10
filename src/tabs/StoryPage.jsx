import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import '../components/story/story.css'
import { Backdrop } from '../components/story/art'
import { slidesFor, StoryHold, StoryPaused, Summary } from '../components/story/slides'
import { Button, CopyButton, fieldClass } from '../components/ui'
import { onlyAuthors } from '../lib/git'
import { namesInShare, storyStats, toSnapshot } from '../lib/story'
import { teamStats } from '../lib/team'
import { count } from '../lib/kpi'
import { deleteLink, rememberToken } from '../lib/shareTokens'
import { DEFAULT_CARD, savePoster } from '../lib/storyImage'

/** Saves or shares the Story's image and counts it: with share links, the second half of the main KPI. */
async function shareImage(stats, card) {
  const done = await savePoster(stats, card)
  if (done) count(done === 'shared' ? 'poster_shared' : 'poster_saved')
}

const DURATION = 6500 // ms per slide, unless the slide sets its own (a calendar or a list needs longer)
const HOLD_MS = 220 // a press longer than this pauses instead of moving on

const Icon = ({ children, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)
const PauseIcon = () => <Icon><path d="M8 5v14M16 5v14" /></Icon>
const PlayIcon = ({ size }) => <Icon size={size}><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></Icon>
const CloseIcon = () => <Icon><path d="M6 6l12 12M18 6L6 18" /></Icon>
const ChevronIcon = ({ dir }) => <Icon size={20}>{dir === 'left' ? <path d="M15 5l-7 7 7 7" /> : <path d="M9 5l7 7-7 7" />}</Icon>
const ShareIcon = () => <Icon size={16}><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></Icon>
const ReplayIcon = () => <Icon size={16}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></Icon>

// light slide backgrounds get dark chrome (progress, buttons), dark ones get white
const isLight = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 140
}

/**
 * One slide on its card: color, backdrop, content. Re-keyed per slide so the entrance plays going forward; going back
 * (`settled`) it's already been seen, so its entrances jump to their end. The idles (infinite) keep running.
 */
function SlideView({ slide, stats, card, onCard, settled }) {
  const { theme, backdrop, render: Render } = slide
  const root = useRef(null)
  useLayoutEffect(() => {
    if (!settled) return
    for (const a of root.current.getAnimations({ subtree: true })) {
      if (a.effect?.getTiming().iterations !== Infinity) a.finish()
    }
  }, [settled])
  return (
    <div ref={root} className="absolute inset-0 overflow-hidden" style={{ background: theme.bg, color: theme.fg }}>
      {backdrop && <Backdrop {...backdrop} />}
      <Render s={stats} theme={theme} card={card} onCard={onCard} />
    </div>
  )
}

/** Full-screen story player: auto-advances, tap right/left to move, hold to pause, arrows and Esc on a keyboard. */
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)' // --ease-out-strong
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the cover card is, relative to the player: the transform that shrinks the player onto it. */
function toCover(cover, player) {
  if (!cover || !player) return null
  const a = cover.getBoundingClientRect()
  const b = player.getBoundingClientRect()
  if (!a.width || !b.width) return null
  const dx = a.left + a.width / 2 - (b.left + b.width / 2)
  const dy = a.top + a.height / 2 - (b.top + b.height / 2)
  return `translate(${dx}px, ${dy}px) scale(${a.width / b.width})`
}

export function StoryPlayer({ stats, onClose, onShare = null, origin = null, shared = false, card = DEFAULT_CARD, onCard = () => {} }) {
  const slides = useMemo(() => slidesFor(stats), [stats])
  const [index, setIndex] = useState(0)
  const [settled, setSettled] = useState(false)
  const at = useRef(0)
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  // > 0 while the viewer scrolls something on the slide (the calendar); holds the Story like a press does
  const [exploring, setExploring] = useState(0)
  const hold = useCallback((on) => setExploring((n) => Math.max(0, n + (on ? 1 : -1))), [])
  const [saving, setSaving] = useState(false)
  const bars = useRef([])
  const progress = useRef(0)
  const press = useRef(null)
  const dialog = useRef(null)
  const shell = useRef(null)
  const closing = useRef(false)
  const last = index === slides.length - 1

  // the player grows out of the cover card you clicked, the backdrop and side buttons fading in around it
  useLayoutEffect(() => {
    const d = dialog.current
    const around = [...shell.current.children].filter((el) => el !== d)
    const from = reducedMotion() ? null : toCover(origin?.current, d)
    if (from) d.animate([{ transform: from, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 350, easing: EASE_OUT })
    else d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE_OUT })
    for (const el of around) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: EASE_OUT })
  }, [origin])

  // and shrinks back into it, a little quicker than it came. Esc closes at once: keys should feel instant
  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    const d = dialog.current
    shell.current.style.pointerEvents = 'none'
    const around = [...shell.current.children].filter((el) => el !== d)
    const to = reducedMotion() ? null : toCover(origin?.current, d)
    const opts = { duration: to ? 250 : 150, easing: EASE_OUT, fill: 'forwards' }
    const anim = d.animate(to ? [{ transform: 'none', opacity: 1 }, { transform: to, opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], opts)
    for (const el of around) el.animate([{ opacity: 1 }, { opacity: 0 }], opts)
    anim.finished.then(onClose, onClose)
  }, [origin, onClose])

  // a KPI: the Story reached its last slide (once per time it's opened)
  const finished = useRef(false)
  useEffect(() => {
    if (!last || finished.current) return
    finished.current = true
    count(shared ? 'shared_story_finished' : 'story_finished')
  }, [last, shared])

  // stepping back lands on a finished slide; forward, or a replay, plays it
  const go = useCallback(
    (to, settle = to < at.current) => {
      if (to < 0) to = 0
      if (to >= slides.length) return
      progress.current = 0
      at.current = to
      setExploring(0)
      setSettled(settle)
      setIndex(to)
    },
    [slides.length],
  )

  // progress bars are painted straight to the DOM each frame, so the slide itself does not re-render
  useEffect(() => {
    let raf = 0
    let prev = performance.now()
    const tick = (now) => {
      const dt = now - prev
      prev = now
      if (!paused && !held && !exploring && !last) progress.current = Math.min(1, progress.current + dt / (slides[index].duration || DURATION))
      if (last) progress.current = 1
      bars.current.forEach((el, i) => {
        if (el) el.style.transform = `scaleX(${i < index ? 1 : i > index ? 0 : progress.current})`
      })
      if (progress.current >= 1 && !last) go(index + 1)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [index, paused, held, exploring, last, go, slides])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(index + 1)
      else if (e.key === 'ArrowLeft') go(index - 1)
      else if (e.key === ' ' && e.target === dialog.current) {
        e.preventDefault()
        setPaused((p) => !p)
      } else return
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, go, onClose])

  // lock page scroll and take focus while open; give focus back on close
  useEffect(() => {
    const before = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])

  const onPointerDown = (e) => {
    if (e.button !== 0) return
    press.current = { t: performance.now(), x: e.clientX, timer: setTimeout(() => setHeld(true), HOLD_MS) }
  }
  const onPointerUp = (e) => {
    const p = press.current
    press.current = null
    if (!p) return
    clearTimeout(p.timer)
    setHeld(false)
    if (performance.now() - p.t >= HOLD_MS) return // that was a hold
    const rect = e.currentTarget.getBoundingClientRect()
    if (p.x - rect.left < rect.width * 0.3) go(index - 1)
    else go(index + 1)
  }
  const onPointerCancel = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
    setHeld(false)
  }
  const stop = (e) => e.stopPropagation()

  const save = async () => {
    setSaving(true)
    try {
      await shareImage(stats, card)
    } finally {
      setSaving(false)
    }
  }

  const slide = slides[index]
  // the chrome takes the slide's own text color, so the two always agree (the When sky picks its text per hour)
  const light = !isLight(slide.theme.fg)
  const chrome = light ? 'text-black/80' : 'text-white/90'
  const roundBtn = `press grid size-9 cursor-pointer place-items-center rounded-full ${light ? 'hover:bg-black/10' : 'hover:bg-white/15'}`

  return (
    <div
      ref={shell}
      className="fixed inset-0 z-50 grid place-items-center"
      onClick={(e) => (e.target === e.currentTarget || e.target.dataset.backdrop) && close()}
    >
      <div data-backdrop="true" aria-hidden="true" className="absolute inset-0 bg-black/85 backdrop-blur-md" />
      <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous" className="press absolute left-[max(16px,calc(50%-min(46dvh,440px)*9/16-72px))] grid size-11 cursor-pointer place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:invisible max-sm:hidden">
        <ChevronIcon dir="left" />
      </button>
      <button type="button" onClick={() => go(index + 1)} disabled={last} aria-label="Next" className="press absolute right-[max(16px,calc(50%-min(46dvh,440px)*9/16-72px))] grid size-11 cursor-pointer place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:invisible max-sm:hidden">
        <ChevronIcon dir="right" />
      </button>

      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={`${stats.name} story`}
        tabIndex={-1}
        className={`relative h-dvh w-screen touch-manipulation select-none overflow-hidden font-sans outline-none sm:aspect-[9/16] sm:h-[min(92dvh,880px)] sm:w-auto sm:rounded-[22px] sm:shadow-[0_30px_80px_rgba(0,0,0,0.6)] ${paused || held || exploring ? 'story-paused' : ''}`}
        style={{ containerType: 'size' }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <StoryPaused.Provider value={paused || held || exploring > 0}>
          <StoryHold.Provider value={hold}>
            <SlideView key={slide.id} slide={slide} stats={stats} card={card} onCard={onCard} settled={settled} />
          </StoryHold.Provider>
        </StoryPaused.Provider>

        {/* chrome: progress, logo, pause, close. Fades while held so the slide can be read. */}
        <div className={`absolute inset-x-0 top-0 z-10 px-3 pt-3 transition-opacity duration-200 ease-out-strong ${held ? 'opacity-0' : ''}`} style={{ background: `linear-gradient(${light ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.35)'}, transparent)` }}>
          <div className="flex gap-1">
            {slides.map((s, i) => (
              <div key={s.id} className={`h-[3px] flex-1 overflow-hidden rounded-full ${light ? 'bg-black/20' : 'bg-white/30'}`}>
                <div ref={(el) => {
                  bars.current[i] = el
                }} className={`h-full origin-left rounded-full ${light ? 'bg-black/80' : 'bg-white'}`} style={{ transform: 'scaleX(0)' }} />
              </div>
            ))}
          </div>
          <div className={`mt-2 flex items-center gap-1 ${chrome}`} onPointerDown={stop} onPointerUp={stop}>
            <span className="mr-auto pl-1 font-mono text-xs opacity-80">
              {index + 1} / {slides.length} · {slide.label}
            </span>
            {!last && (
              <button type="button" className={roundBtn} onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'}>
                {paused ? <PlayIcon size={18} /> : <PauseIcon />}
              </button>
            )}
            <button type="button" className={roundBtn} onClick={close} aria-label="Close story">
              <CloseIcon />
            </button>
          </div>
        </div>

        {last && (
          <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center gap-2 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-5" onPointerDown={stop} onPointerUp={stop}>
            <button type="button" onClick={save} disabled={saving} className="press inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black hover:bg-white/90 disabled:opacity-60">
              <ShareIcon />
              {saving ? 'Saving…' : 'Save image'}
            </button>
            {/* a link goes through the page's panel, which lists what it stores before anything leaves the browser */}
            {onShare && (
              <button
                type="button"
                onClick={() => {
                  onShare()
                  close()
                }}
                className="press inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25"
              >
                <LinkIcon />
                Share link
              </button>
            )}
            <button type="button" onClick={() => go(0, false)} aria-label="Replay" title="Replay" className="press grid size-10 cursor-pointer place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
              <ReplayIcon />
            </button>
          </div>
        )}
        <span className="sr-only" aria-live="polite">{paused || held ? 'Paused' : ''}</span>
      </div>
    </div>
  )
}

const LinkIcon = () => <Icon size={16}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></Icon>

const list = (items) => items.join(', ')

/** Asks before anything leaves the browser: lists exactly what a share link stores, then hands over the link. */
function SharePanel({ stats, onClose, peopleLeftOut = false }) {
  // the top contributors and anyone else on the biggest day
  const names = namesInShare(stats)
  const [state, setState] = useState({ status: 'idle' })
  // opened, focus goes to Create link and the panel scrolls into view whole, from its first line (it can open from
  // the player's last slide, far down the page); scroll-mt keeps it clear of the sticky header
  const panel = useRef(null)
  useEffect(() => {
    panel.current?.querySelector('button')?.focus({ preventScroll: true })
    panel.current?.scrollIntoView({ block: 'start' })
  }, [])

  const create = async () => {
    setState({ status: 'saving' })
    try {
      const res = await fetch('/api/shares', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(toSnapshot(stats)) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not create the link.')
      rememberToken(data.slug, data.deleteToken)
      // a supporting number for the main KPI: how many shares leave people out
      if (peopleLeftOut) count('share_people_left_out')
      setState({ status: 'done', slug: data.slug, url: `${window.location.origin}/w/${data.slug}`, expiresAt: data.expiresAt })
    } catch (e) {
      setState({ status: 'error', message: e.message })
    }
  }

  const remove = async () => {
    setState((s) => ({ ...s, deleting: true, message: '' }))
    try {
      await deleteLink(state.slug)
      setState({ status: 'deleted' })
    } catch (e) {
      setState((s) => ({ ...s, deleting: false, message: e.message }))
    }
  }

  if (state.status === 'deleted') {
    return (
      <div className="mt-4 max-w-md rounded-xl border border-line-strong bg-panel p-4">
        <p className="m-0 font-semibold">Link deleted</p>
        <p className="m-0 mt-1 text-soft">It no longer opens, and its Story is gone from the server.</p>
        <div className="mt-3 flex gap-2">
          <Button variant="ghost" onClick={onClose}>Done</Button>
        </div>
      </div>
    )
  }

  if (state.status === 'done') {
    return (
      <div className="mt-4 max-w-md rounded-xl border border-line-strong bg-panel p-4">
        <p className="m-0 font-semibold">Your link is ready</p>
        <p className="m-0 mt-1 text-soft">
          Anyone with it can play this Story until {new Date(state.expiresAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })}, when it deletes itself.
          You can delete it sooner from its page, in this browser.
        </p>
        <div className="mt-3 flex gap-2">
          <input readOnly value={state.url} onFocus={(e) => e.target.select()} aria-label="Share link" className={`${fieldClass} min-w-0 flex-1 font-mono text-xs`} />
          <CopyButton text={state.url} label="Copy link" />
        </div>
        <div className="mt-3 flex gap-2">
          <a href={state.url} target="_blank" rel="noreferrer" className="press inline-flex min-h-8 items-center rounded-lg px-3 text-sm font-medium text-soft hover:bg-panel-2 hover:text-fg">Open</a>
          <Button variant="ghost" onClick={onClose}>Done</Button>
          <Button variant="ghost" className="ml-auto text-danger! hover:text-danger!" onClick={remove} disabled={state.deleting}>
            {state.deleting ? 'Deleting…' : 'Delete link'}
          </Button>
        </div>
        {state.message && <p role="alert" className="m-0 mt-2 text-danger">{state.message}</p>}
      </div>
    )
  }

  return (
    <div ref={panel} className="mt-4 max-w-md scroll-mt-32 rounded-xl border border-line-strong bg-panel p-4">
      <p className="m-0 font-semibold">Share a link to this Story?</p>
      <p className="m-0 mt-1 text-soft">The link stores only what the slides show:</p>
      <ul className="m-0 mt-2 grid list-disc gap-1 pl-5 text-soft marker:text-muted">
        <li>the repository name, <span className="font-mono text-xs text-fg">{stats.name}</span></li>
        {names.length > 0 && <li>{names.length === 1 ? '1 name' : `${names.length} names`}: <span className="text-fg">{list(names)}</span></li>}
        {stats.hotspots.length > 0 && <li>{stats.hotspots.length === 1 ? '1 file path' : `${stats.hotspots.length} file paths`}: <span className="break-all font-mono text-xs text-fg">{list(stats.hotspots.map((f) => f.path))}</span></li>}
        {stats.topWord && <li>the most common first word of a commit message, <span className="text-fg">“{stats.topWord.word}”</span></li>}
        {stats.languages.length > 0 && <li>the top languages by file type, <span className="text-fg">{list(stats.languages.map((l) => l.name))}</span></li>}
        {stats.flow && <li>the busiest branch flow, <span className="font-mono text-xs text-fg">{stats.flow.from} → {stats.flow.into}</span></li>}
        <li>counts, dates and times: commits, days, streaks, hours, the biggest day's first and last commit</li>
      </ul>
      <p className="m-0 mt-2 text-soft">Your git log, commit messages and the rest of your files stay in this browser. The link expires after a year.</p>
      {state.status === 'error' && <p role="alert" className="m-0 mt-2 text-danger">{state.message}</p>}
      <div className="mt-3 flex gap-2">
        <Button variant="primary" onClick={create} disabled={state.status === 'saving'}>
          <LinkIcon />
          {state.status === 'saving' ? 'Creating…' : 'Create link'}
        </Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </div>
  )
}

const PEOPLE_SHOWN = 12 // chips before "Show all"

/**
 * Who the Story is about. × leaves someone out, a click on a name keeps only them, + brings them back. The slides, the
 * poster and the share link follow, so other people's names never leave the browser unless they're kept.
 */
function PeoplePicker({ people, removed, onChange }) {
  const [all, setAll] = useState(false)
  const kept = people.length - removed.size
  const shown = all ? people : people.slice(0, PEOPLE_SHOWN)
  const toggle = (name) => {
    const next = new Set(removed)
    if (next.has(name)) next.delete(name)
    else if (kept > 1) next.add(name)
    onChange(next)
  }
  const only = (name) => onChange(new Set(people.map((p) => p.name).filter((n) => n !== name)))
  if (people.length < 2) return null
  return (
    <section aria-labelledby="peopleTitle" className="mt-8">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="peopleTitle" className="m-0 text-sm font-medium">People in this Story</h2>
        <span className="text-xs tabular-nums text-muted">
          {kept} of {people.length}
        </span>
        {removed.size > 0 && (
          <button type="button" onClick={() => onChange(new Set())} className="press cursor-pointer text-xs font-medium text-accent hover:underline">
            Bring everyone back
          </button>
        )}
      </div>
      <ul className="m-0 mt-2 flex list-none flex-wrap gap-1.5 p-0">
        {shown.map((p) => {
          const out = removed.has(p.name)
          return (
            <li key={p.name} className={`inline-flex items-center rounded-full border text-xs ${out ? 'border-dashed border-line text-muted' : 'border-line-strong text-soft'}`}>
              <button
                type="button"
                onClick={() => only(p.name)}
                title={`Keep only ${p.name}`}
                className={`press cursor-pointer rounded-l-full py-1 pl-2.5 pr-1.5 hover:text-fg ${out ? 'line-through decoration-1' : ''}`}
              >
                {p.name} <span className="tabular-nums text-muted">{p.commits}</span>
              </button>
              <button
                type="button"
                onClick={() => toggle(p.name)}
                disabled={!out && kept === 1}
                aria-label={out ? `Add ${p.name} back` : `Leave ${p.name} out`}
                className="press grid size-6 cursor-pointer place-items-center rounded-full text-muted hover:bg-panel-2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-30"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  {out ? <path d="M12 5v14M5 12h14" /> : <path d="M6 6l12 12M18 6L6 18" />}
                </svg>
              </button>
            </li>
          )
        })}
        {people.length > PEOPLE_SHOWN && (
          <li>
            <button type="button" onClick={() => setAll((v) => !v)} className="press cursor-pointer rounded-full px-2.5 py-1 text-xs text-muted hover:text-fg">
              {all ? 'Show fewer' : `Show all ${people.length}`}
            </button>
          </li>
        )}
      </ul>
      <p className="m-0 mt-2 text-xs text-muted">× leaves someone out. Click a name to keep only them. The poster and share link use this list.</p>
    </section>
  )
}

export default function StoryPage({ model, autoPlay = false }) {
  const people = useMemo(() => teamStats(model).authors, [model])
  const [removed, setRemoved] = useState(() => new Set())
  useEffect(() => setRemoved(new Set()), [model])
  const stats = useMemo(() => {
    // names left over from another repository (the reset lands a render later) are ignored
    const keep = people.map((p) => p.name).filter((n) => !removed.has(n))
    if (!removed.size || !keep.length || keep.length === people.length) return storyStats(model)
    return storyStats(onlyAuthors(model, new Set(keep)))
  }, [model, people, removed])
  const leftOut = removed.size > 0 && people.some((p) => removed.has(p.name))
  return <StoryView stats={stats} autoPlay={autoPlay} peopleLeftOut={leftOut} people={<PeoplePicker people={people} removed={removed} onChange={setRemoved} />} />
}

/**
 * The Story's landing: intro, chapters, the summary card, and the player. `shared` = opened from a /w/ link;
 * `autoPlay` = a repository was just loaded, so the player opens at once (out of the cover card, as a click would).
 */
export function StoryView({ stats, shared = false, autoPlay = false, people = null, peopleLeftOut = false }) {
  const [open, setOpen] = useState(autoPlay)
  // the player opens out of this card and closes back into it
  const cover = useRef(null)
  const [saving, setSaving] = useState(false)
  const [sharing, setSharing] = useState(false)
  // Share link on the player's last slide: the panel opens once the player has closed, so it can take focus
  const shareNext = useRef(false)
  // the share card's layout and color, picked on the last slide; Save poster here saves the same card
  const [card, setCard] = useState(DEFAULT_CARD)
  const chapters = useMemo(() => slidesFor(stats), [stats])

  const save = async () => {
    setSaving(true)
    try {
      await shareImage(stats, card)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-10 sm:px-8 md:grid-cols-[1fr_auto] md:py-16">
      <div className="min-w-0">
        <p className="m-0 font-mono text-xs text-muted">{stats.range}</p>
        <h1 className="type-display m-0 mt-2 text-3xl leading-tight sm:text-4xl">
          The story of <span className="font-mono text-[0.85em]">{stats.name}</span>
        </h1>
        <p className="m-0 mt-3 max-w-md text-base text-soft">
          {shared
            ? 'A tap-through recap someone shared from Repostory: the biggest day, the longest streak, who carried it and the files that would not sit still.'
            : 'A tap-through recap of the history you loaded: the biggest day, the longest streak, who carried it and the files that would not sit still. It ends on a poster you can save and share.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="primary" className="min-h-10 px-4" onClick={() => setOpen(true)}>
            <PlayIcon size={14} />
            Play story
          </Button>
          <Button className="min-h-10 px-4" onClick={save} disabled={saving}>
            <ShareIcon />
            {saving ? 'Saving…' : 'Save poster'}
          </Button>
          {shared ? (
            <a href="/" className="press inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-sm font-medium text-soft hover:bg-panel-2 hover:text-fg">
              Make your own
            </a>
          ) : (
            <Button className="min-h-10 px-4" onClick={() => setSharing(true)} aria-expanded={sharing}>
              <LinkIcon />
              Share link
            </Button>
          )}
        </div>
        {sharing && <SharePanel stats={stats} peopleLeftOut={peopleLeftOut} onClose={() => setSharing(false)} />}
        {!shared && people}
        <ol className="m-0 mt-8 flex list-none flex-wrap gap-1.5 p-0">
          {chapters.map((c, i) => (
            <li key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-soft">
              <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ background: c.theme.bg, boxShadow: 'inset 0 0 0 1px var(--color-line-strong)' }} />
              <span className="tabular-nums text-muted">{i + 1}</span>
              {c.label}
            </li>
          ))}
        </ol>
        <p className="m-0 mt-6 text-xs text-muted">Tap the right side to move on, the left to go back, hold to pause. Arrow keys and Esc work too.</p>
      </div>

      <button
        ref={cover}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Play story"
        className="press group relative mx-auto block w-[300px] max-w-full cursor-pointer overflow-hidden rounded-[18px] text-left text-white shadow-[0_20px_50px_rgba(0,0,0,0.35)] ring-1 ring-line"
        style={{ aspectRatio: '9 / 16', background: '#15171c', containerType: 'size' }}
      >
        <Summary s={stats} animate={false} />
        <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors duration-200 group-hover:bg-black/35">
          <span className="grid size-14 scale-90 place-items-center rounded-full bg-white text-black opacity-0 transition-[opacity,transform] duration-200 ease-out-strong group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100">
            <PlayIcon size={22} />
          </span>
        </span>
      </button>

      {open && (
        <StoryPlayer stats={stats} origin={cover} shared={shared} card={card} onCard={setCard} onShare={shared ? null : () => (shareNext.current = true)}
          onClose={() => {
            setOpen(false)
            if (shareNext.current) setSharing(true)
            shareNext.current = false
          }}
        />
      )}
    </main>
  )
}
