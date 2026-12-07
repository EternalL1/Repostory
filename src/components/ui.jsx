import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { COL, laneColor, tint } from '../lib/theme'

// Type scale (after GitHub Primer): 12 meta/data · 14 body · 16 titles · 24 statements, normal letter-spacing.
// Color is for data; chrome stays neutral.

/**
 * `text` with every match of a search marked in the find color (any case); `current` marks them as the match being
 * looked at. `prefix` marks only a match at the start, for hashes, which match from their first character.
 */
export function Highlight({ text, query, current = false, prefix = false }) {
  const q = query?.trim().toLowerCase()
  if (!q || !text) return text
  const lower = text.toLowerCase()
  const parts = []
  let from = 0
  for (let at = lower.indexOf(q); at !== -1 && !(prefix && at > 0); at = lower.indexOf(q, from)) {
    if (at > from) parts.push(text.slice(from, at))
    parts.push(
      <mark key={at} className={`rounded-[3px] text-find-on ${current ? 'bg-find-current' : 'bg-find'}`}>
        {text.slice(at, at + q.length)}
      </mark>,
    )
    from = at + q.length
    if (prefix) break
  }
  if (!parts.length) return text
  parts.push(text.slice(from))
  return parts
}

export function Dot({ color, className = '' }) {
  return <span aria-hidden="true" className={`inline-block size-2 flex-none rounded-full ${className}`} style={{ background: color }} />
}

const buttonStyles = {
  primary: 'bg-fg text-ink hover:bg-fg/85',
  secondary: 'border border-line-strong bg-panel text-fg hover:border-line-hover hover:bg-panel-2',
  ghost: 'text-soft hover:bg-panel-2 hover:text-fg',
}

export function Button({ variant = 'secondary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`press inline-flex min-h-8 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  )
}

const PILL_SHADOW = 'shadow-[0_1px_2px_rgba(0,0,0,0.18)]'
const PILL_RING = 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-fg)_8%,transparent)]'
const PILL_MOVE = 'transition-[transform,width] duration-200 ease-out-strong'

/**
 * The sliding pill of a tab bar, and the active labels drawn over it. The labels are a second copy of the row, clipped
 * to the pill and moving with it, so a tab turns active exactly where the pill's edge crosses it rather than on a
 * timer of its own. `ref(id)` goes on each tab, `box` on the row (relative, 3px padding). Before the tabs: `pill()`;
 * after them: `activeLabels(labels)`, then `ring()`. Render functions, not components, so the elements persist and
 * their transitions run.
 */
export function usePill(value) {
  const box = useRef(null)
  const tabs = useRef(new Map())
  const [geo, setGeo] = useState(null)
  const measured = useRef(false)
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current) return
      const at = {}
      for (const [id, el] of tabs.current) at[id] = { x: el.offsetLeft, w: el.offsetWidth }
      setGeo({ w: box.current.offsetWidth, at })
    }
    measure()
    // a resize, or a row that was hidden (display: none) coming into view
    const seen = new ResizeObserver(measure)
    seen.observe(box.current)
    return () => seen.disconnect()
  }, [value])
  // first paint places the pill without animating it in from nowhere
  const animate = measured.current
  if (geo) measured.current = true
  const pill = geo?.at[value]?.w ? geo.at[value] : null
  const ref = (id) => (el) => {
    if (el) tabs.current.set(id, el)
    else tabs.current.delete(id)
  }
  const slide = pill && { width: pill.w, transform: `translateX(${pill.x}px)` }
  const move = animate ? PILL_MOVE : ''

  const renderPill = (children) =>
    pill && (
      <span aria-hidden="true" className={`absolute inset-y-[3px] left-0 rounded-[7px] bg-pill ${PILL_SHADOW} ${move}`} style={slide}>
        {children}
      </span>
    )
  // the clip and the pill share duration and curve, so the clip's edges stay on the pill's for the whole slide
  const activeLabels = (labels) =>
    pill && (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${animate ? 'transition-[clip-path] duration-200 ease-out-strong' : ''}`}
        style={{ clipPath: `inset(3px ${geo.w - pill.x - pill.w}px 3px ${pill.x}px round 7px)` }}
      >
        {labels.map(({ id, label, className = '' }) => {
          const t = geo.at[id]
          return (
            t && (
              <span key={id} className={`absolute inset-y-[3px] grid place-items-center whitespace-nowrap text-sm font-medium ${className}`} style={{ left: t.x, width: t.w }}>
                {label}
              </span>
            )
          )
        })}
      </span>
    )
  // the pill's hairline edge, on top so the active labels' fill doesn't cover it
  const ring = () =>
    pill && <span aria-hidden="true" className={`pointer-events-none absolute inset-y-[3px] left-0 rounded-[7px] ${PILL_RING} ${move}`} style={slide} />

  return { box, ref, pill: renderPill, activeLabels, ring }
}

/**
 * Two or three choices in one control, like the tab bar: the pill slides to the picked one, so the change has a
 * direction. `options` are { id, label }.
 */
export function Segmented({ options, value, onChange, label, className = '' }) {
  const { box, ref, pill, activeLabels, ring } = usePill(value)
  return (
    <div ref={box} role="group" aria-label={label} className={`relative inline-flex rounded-[10px] bg-panel-2 p-[3px] ${className}`}>
      {pill()}
      {options.map((o) => (
        <button
          key={o.id}
          ref={ref(o.id)}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className="relative min-h-8 flex-1 cursor-pointer whitespace-nowrap rounded-[7px] px-3 text-sm font-medium text-muted transition-colors duration-150 hover:text-subtle"
        >
          {o.label}
        </button>
      ))}
      {activeLabels(options.map((o) => ({ ...o, className: 'bg-pill text-fg' })))}
      {ring()}
    </div>
  )
}

/** Small label in any CSS color: outlined, or filled when `solid`. Used sparingly (HEAD, the split point). */
export function Badge({ color, solid = false, className = '', title, children }) {
  return (
    <span
      title={title}
      className={`inline-flex flex-none items-center gap-1 rounded-[5px] px-1.5 font-mono text-xs font-medium leading-[18px] ${className}`}
      style={solid ? { background: color, color: 'var(--color-ink)' } : { color, boxShadow: `inset 0 0 0 1px ${tint(color, 40)}` }}
    >
      {children}
    </span>
  )
}

const TagIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" />
    <circle cx="8" cy="8" r="1.5" />
  </svg>
)

/** A ref as plain colored text. Only the checked-out branch (HEAD) gets a filled label. */
export function RefChip({ refInfo, lane }) {
  if (refInfo.type === 'branch' && refInfo.head) {
    return (
      <Badge color={laneColor(lane)} solid>
        <span className="opacity-60">HEAD</span>
        {refInfo.name}
      </Badge>
    )
  }
  const color = refInfo.type === 'tag' ? COL.mergeBase : refInfo.type === 'remote' ? COL.muted : laneColor(lane)
  return (
    <span className="inline-flex flex-none items-center gap-1 font-mono text-xs" style={{ color }}>
      {refInfo.type === 'tag' ? <TagIcon /> : <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: color }} />}
      {refInfo.name}
    </span>
  )
}

export function Kbd({ children }) {
  return (
    <kbd className="inline-grid min-w-[18px] place-items-center rounded border border-line-strong bg-panel-2 px-1 font-mono text-xs leading-[16px] text-soft">
      {children}
    </kbd>
  )
}

/** Hover / focus card. Waits a beat before opening (no accidental flashes), closes at once, grows from its corner. */
export function HoverCard({ trigger, children, align = 'right', className = '' }) {
  return (
    <div className={`group relative ${className}`}>
      {trigger}
      <div
        role="tooltip"
        className={`pointer-events-none absolute top-[calc(100%+6px)] z-40 w-72 scale-[0.97] rounded-xl border border-line-strong bg-panel p-3 opacity-0 shadow-[0_8px_30px_rgba(0,0,0,0.25)] transition-[opacity,transform] delay-0 duration-150 ease-out-strong group-focus-within:scale-100 group-focus-within:opacity-100 group-hover:scale-100 group-hover:opacity-100 group-hover:delay-200 ${
          align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
        }`}
      >
        {children}
      </div>
    </div>
  )
}

export const fieldClass =
  'min-h-8 rounded-lg border border-line-strong bg-panel px-2.5 text-sm text-fg placeholder:text-muted transition-[border-color] duration-150 hover:border-line-hover focus:border-accent focus:outline-none'

const CopyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
)

const CheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

/** Copies `text`; the icon cross-fades (with a little blur so the two states read as one) to a check. */
export function CopyButton({ text, label = 'Copy', children = null, className = '' }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard not available; the text is still selectable */
    }
  }

  const layer = 'col-start-1 row-start-1 transition-[opacity,filter,transform] duration-200 ease-out-strong'
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={children ? undefined : label}
      className={`press inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-panel px-2 text-sm font-medium text-subtle hover:bg-panel-2 hover:text-fg ${className}`}
    >
      <span className="grid place-items-center">
        <span className={`${layer} ${copied ? 'scale-75 opacity-0 blur-[2px]' : ''}`}><CopyIcon /></span>
        <span className={`${layer} text-path ${copied ? '' : 'scale-75 opacity-0 blur-[2px]'}`}><CheckIcon /></span>
      </span>
      {children && <span>{copied ? 'Copied' : children}</span>}
      <span className="sr-only" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </button>
  )
}
