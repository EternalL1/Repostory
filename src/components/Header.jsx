import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PixelLogo, PixelSparkle } from './pixel'

// the landing isn't a tab: the logo goes back to it
export const TABS = [
  { id: 'graph', label: 'Graph' },
  { id: 'compare', label: 'Compare' },
  { id: 'team', label: 'Team' },
  { id: 'story', label: 'Story' },
]

// Repostory's mark is pixel art (components/pixel.jsx)
export const Logo = PixelLogo

// Amber → pink → violet and back, twice as wide as the element, flowing sideways
const STORY_GRADIENT =
  'bg-[linear-gradient(90deg,var(--color-story-a),var(--color-story-b),var(--color-story-c),var(--color-story-b),var(--color-story-a))] bg-size-[200%_100%] animate-story-flow motion-reduce:animate-none'

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)' // --ease-out-strong
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)' // --ease-in-out-strong
// Pixels the sparkle throws off when a Story is ready: out between its points, a little staggered
const BITS = [
  { x: -1, y: -1, delay: 0, color: 'var(--color-story-a)' },
  { x: 1, y: -1, delay: 50, color: 'var(--color-story-b)' },
  { x: 1, y: 1, delay: 90, color: 'var(--color-story-c)' },
  { x: -1, y: 1, delay: 30, color: 'var(--color-story-b)' },
]

/**
 * Story's label: gradient text at rest, solid on the gradient pill when active (the two layers cross-fade).
 * The sparkle turns a quarter when the tab is picked (a symmetric star, so it lands on the same shape) and grows a
 * little on hover. A newly loaded repository plays the one bigger moment: a light sweeps the tab, the sparkle
 * twinkles as it passes and throws off four pixels. Loads are rare, so that can afford delight; switching tabs
 * never plays it.
 */
function StoryLabel({ active, modelKey }) {
  const sheen = useRef(null)
  const twinkle = useRef(null)
  const bits = useRef([])
  const seenModel = useRef(modelKey)

  useEffect(() => {
    if (modelKey === seenModel.current) return
    seenModel.current = modelKey
    if (!modelKey || active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = 200
    sheen.current?.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }], {
      duration: 900,
      delay: start,
      easing: EASE_IN_OUT,
    })
    // the sweep starts slow, so the light reaches the sparkle about 550ms in: the twinkle peaks there
    twinkle.current?.animate(
      [
        { transform: 'scale(1) rotate(0deg)' },
        { transform: 'scale(1.6) rotate(90deg)', offset: 0.35 },
        { transform: 'scale(1) rotate(180deg)' },
      ],
      { duration: 650, delay: start + 320, easing: EASE_OUT },
    )
    BITS.forEach((b, i) =>
      bits.current[i]?.animate(
        [
          { opacity: 1, transform: 'translate(0, 0) scale(1)' },
          { opacity: 0, transform: `translate(${b.x * 11}px, ${b.y * 10}px) scale(0.6)` },
        ],
        { duration: 550, delay: start + 560 + b.delay, easing: EASE_OUT },
      ),
    )
  }, [modelKey, active])

  // arriving, the solid text waits a beat for the sliding pill to get under it; leaving, it goes at once
  const layer = `col-start-1 row-start-1 transition-opacity duration-200 ease-out-strong ${active ? 'delay-100' : ''}`
  return (
    <>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <span
          ref={sheen}
          className="absolute inset-0 -translate-x-full"
          style={{
            background: 'linear-gradient(105deg, transparent 25%, color-mix(in srgb, var(--color-story-b) 45%, transparent) 50%, transparent 75%)',
          }}
        />
      </span>
      <span className="relative inline-flex items-center gap-1.5 font-semibold">
        <span className="relative inline-flex max-sm:hidden">
          {BITS.map((b, i) => (
            <span
              key={i}
              ref={(el) => { bits.current[i] = el }}
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 -ml-[1.5px] -mt-[1.5px] size-[3px] opacity-0"
              style={{ background: b.color }}
            />
          ))}
          {/* nested wrappers so hover, the pick turn, the load twinkle and the idle twinkle each own their transform */}
          <span className="inline-flex transition-transform duration-150 ease-out-strong group-hover:scale-115">
            <span
              className={`inline-flex transition-transform duration-250 ease-out-strong motion-reduce:transition-none ${active ? 'rotate-90' : ''}`}
            >
              <span ref={twinkle} className="inline-flex">
                <span className="inline-flex animate-story-twinkle motion-reduce:animate-none">
                  <PixelSparkle />
                </span>
              </span>
            </span>
          </span>
        </span>
        <span className="grid">
          <span className={`${layer} ${STORY_GRADIENT} bg-clip-text text-transparent ${active ? 'opacity-0' : ''}`}>Story</span>
          <span aria-hidden="true" className={`${layer} ${active ? '' : 'opacity-0'}`}>
            Story
          </span>
        </span>
      </span>
    </>
  )
}

/** Segmented control: the active pill slides from the previous tab, so the change has a direction. */
function Tabs({ tab, onTab, model }) {
  const refs = useRef(new Map())
  const [pill, setPill] = useState(null)
  const measured = useRef(false)
  const modelKey = model ? `${model.name}:${model.stats.commits}` : ''

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current.get(tab)
      if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [tab])

  // first paint places the pill without animating it in from nowhere
  const animate = measured.current
  if (pill) measured.current = true

  return (
    <nav aria-label="Main" className="relative flex rounded-[10px] bg-panel-2 p-[3px] max-sm:order-2">
      {pill && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-[3px] left-0 rounded-[7px] bg-pill shadow-[0_1px_2px_rgba(0,0,0,0.18),inset_0_0_0_1px_color-mix(in_srgb,var(--color-fg)_8%,transparent)] ${
            animate ? 'transition-[transform,width] duration-200 ease-out-strong' : ''
          }`}
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
        >
          <span
            className={`absolute inset-0 rounded-[inherit] ${STORY_GRADIENT} transition-opacity duration-200 ease-out-strong ${
              tab === 'story' ? '' : 'opacity-0'
            }`}
          />
        </span>
      )}
      {TABS.map((t) => {
        const active = t.id === tab
        return (
          <button
            key={t.id}
            ref={(el) => { if (el) refs.current.set(t.id, el); else refs.current.delete(t.id) }}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onTab(t.id)}
            className={`group relative min-h-8 cursor-pointer rounded-[7px] px-3.5 text-sm font-medium transition-colors duration-150 ${
              t.id === 'story'
                ? active
                  ? 'text-story-on'
                  : 'text-story-a'
                : active
                  ? 'text-fg'
                  : 'text-muted hover:text-subtle'
            }`}
          >
            {t.id === 'story' ? (
              <StoryLabel active={active} modelKey={modelKey} />
            ) : (
              t.label
            )}
          </button>
        )
      })}
    </nav>
  )
}

const THEME_KEY = 'repograph.theme' // earlier app name, kept so saved choices survive
const THEMES = ['system', 'light', 'dark']
const THEME_LABEL = { system: 'System', light: 'Light', dark: 'Dark' }

const ThemeIcons = {
  system: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  dark: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
}

function readTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return THEMES.includes(t) ? t : 'system'
  } catch {
    return 'system'
  }
}

/** Cycles System → Light → Dark. "System" follows the OS; a pick is remembered on this device. */
function ThemeToggle() {
  // the server can't see the saved choice: it renders System, and the choice is read once the page is running
  // (the layout's script has already applied it, so only this button catches up)
  const [theme, setTheme] = useState(null)
  useEffect(() => setTheme(readTheme()), [])

  useEffect(() => {
    if (!theme) return
    const root = document.documentElement
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* storage unavailable: the choice lasts for this visit */
    }
  }, [theme])

  const shown = theme ?? 'system'
  const next = THEMES[(THEMES.indexOf(shown) + 1) % THEMES.length]
  const layer = 'col-start-1 row-start-1 transition-[opacity,filter,transform] duration-200 ease-out-strong'
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Theme: ${THEME_LABEL[shown]}. Switch to ${THEME_LABEL[next]}`}
      title={`Theme: ${THEME_LABEL[shown]}`}
      className="press grid size-8 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-fg"
    >
      {THEMES.map((t) => (
        <svg
          key={t}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`${layer} ${t === shown ? '' : 'scale-75 opacity-0 blur-[2px]'}`}
        >
          {ThemeIcons[t]}
        </svg>
      ))}
    </button>
  )
}

export default function Header({ tab, onTab, model }) {
  const ref = useRef(null)
  const landing = tab === 'load'

  // publish the header height so app-shell pages can fill exactly the rest of the window
  useLayoutEffect(() => {
    const el = ref.current
    const set = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <header ref={ref} className="material sticky top-0 z-30 border-b border-line">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-2.5 sm:px-8">
        {landing ? (
          <div className="flex items-center gap-2 text-base font-semibold">
            <Logo />
            Repostory
          </div>
        ) : (
          // back to the landing, to load another repository; a real link, so it opens in a new tab too
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
              e.preventDefault()
              onTab('load')
            }}
            aria-label="Repostory: load another repository"
            title="Load another repository"
            className="press flex items-center gap-2 rounded-lg text-base font-semibold text-fg no-underline"
          >
            <Logo />
            Repostory
          </a>
        )}
        {/* the landing is just the question and the input: no tabs to wander off into, so the first thing you explore is your own repository */}
        {model && !landing && <Tabs tab={tab} onTab={onTab} model={model} />}
        {model && !landing && (
          <div className="ml-auto flex min-w-0 items-center gap-2 text-xs text-muted max-sm:order-last max-sm:ml-0 max-sm:basis-full">
            <span className="truncate font-mono text-subtle">{model.name}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap tabular-nums">{model.stats.commits} commits</span>
            <span aria-hidden="true" className="max-sm:hidden">·</span>
            <span className="whitespace-nowrap tabular-nums max-sm:hidden">
              {model.authorCount} {model.authorCount === 1 ? 'author' : 'authors'}
            </span>
          </div>
        )}
        <div className="max-sm:order-1 max-sm:ml-auto">
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
