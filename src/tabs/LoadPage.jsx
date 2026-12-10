import { useEffect, useMemo, useRef, useState } from 'react'
import '../components/story/story.css'
import { Backdrop } from '../components/story/art'
import { Mascot } from '../components/story/pixelArt'
import { SlideHeading } from '../components/story/context'
import { slidesFor } from '../components/story/slides'
import { buildModel, GIT_LOG_FILE_COMMAND, LOG_FILE } from '../lib/git'
import { SAMPLES } from '../lib/samples'
import { storyStats } from '../lib/story'
import { EXTRA_LIMIT, HISTORY_LIMIT, parseRepoInput } from '../lib/github'
import { Button, CopyButton, fieldClass } from '../components/ui'
import { PixelClipboard, PixelTerminal } from '../components/pixel'
import { StoryPlayer } from './StoryPage'
import { DEFAULT_CARD } from '../lib/storyImage'

// the opening rises in once per visit; coming back to the tab later shows it at rest
let introPlayed = false

// a question, not a claim: the answer is one paste away. The commit line climbs under the last word
const HEADLINE = ['Explore', 'the', 'history', 'of', 'your', 'Git', 'repository']
const MARKED = 'repository'
const WORD_STEP = 70 // ms between words

/**
 * A commit line under "repository" that steps up at each commit, ending higher than it started. On the opening it draws
 * itself after the words land and each commit pops in as the line reaches it; afterwards it's static.
 */
// `at`: when the line reaches each commit, worked out from its curve (easeInOutSine over 900ms)
const CLIMB = [
  { x: 30, y: 19, at: 290 },
  { x: 62, y: 15, at: 460 },
  { x: 94, y: 9, at: 630 },
]
const SINE_IN_OUT = 'cubic-bezier(0.37, 0, 0.63, 1)' // easings.net easeInOutSine: a steady pen, not a lunge

function ClimbMark({ intro, start }) {
  const t = (ms) => (intro ? { '--d': `${start + ms}ms` } : {})
  const draw = intro ? 'land-draw' : ''
  const pop = intro ? 'land-pop' : ''
  return (
    <svg aria-hidden="true" viewBox="0 0 120 22" className="pointer-events-none absolute right-[0.6em] top-full w-[2.6em] overflow-visible">
      <path
        d="M3 19H30L44 15H62L78 9H94L117 3"
        pathLength="1"
        stroke="var(--color-lane-1)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        className={draw}
        style={{ ...t(0), animationDuration: '900ms', animationTimingFunction: SINE_IN_OUT }}
      />
      {CLIMB.map((c) => (
        <circle key={c.x} cx={c.x} cy={c.y} r="3" fill="var(--color-lane-1)" className={pop} style={t(c.at)} />
      ))}
      {/* the newest commit, a little bigger */}
      <circle cx="117" cy="3" r="4" fill="var(--color-lane-1)" className={pop} style={t(880)} />
    </svg>
  )
}

const NUDGE = [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` }))
/** A small sideways shake: the press was heard, but there's nothing to load yet. Skipped with reduced motion. */
function nudge(el) {
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.animate(NUDGE, { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
}

/** --ease-in-out-strong, cubic-bezier(0.77, 0, 0.175, 1), as a function of progress (for motion CSS can't drive). */
function easeInOutStrong(t) {
  const [x1, y1, x2, y2] = [0.77, 0, 0.175, 1]
  const at = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3
  // the curve's parameter for this x, by bisection: plenty for one scroll a frame
  let lo = 0
  let hi = 1
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (at(x1, x2, mid) < t) lo = mid
    else hi = mid
  }
  return at(y1, y2, (lo + hi) / 2)
}

/**
 * Scrolls the window to `to` like a camera move: eased in and out, about as long as the distance asks (380–620ms).
 * The viewer takes over at once: a wheel, touch or key stops it where it is. Reduced motion jumps there instead.
 */
function panTo(to) {
  const from = window.scrollY
  const distance = to - from
  if (Math.abs(distance) < 2) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, to)
    return
  }
  const duration = Math.min(620, Math.max(380, Math.abs(distance) * 0.9))
  const start = performance.now()
  let raf = 0
  const stop = () => {
    cancelAnimationFrame(raf)
    for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.removeEventListener(e, stop)
  }
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(e, stop, { passive: true })
  const frame = (now) => {
    const t = Math.min(1, (now - start) / duration)
    window.scrollTo(0, from + distance * easeInOutStrong(t))
    if (t < 1) raf = requestAnimationFrame(frame)
    else stop()
  }
  raf = requestAnimationFrame(frame)
}


/**
 * The landing's one input: a public GitHub repository. The server turns it into the same log format as a paste.
 * `onDemo` plays the sample, for someone without a repository in mind.
 */
function GitHubLoader({ onLoad, onDemo, onLimited }) {
  const [repo, setRepo] = useState('')
  const [state, setState] = useState({ status: 'idle' })
  const request = useRef(null)
  const field = useRef(null)
  const box = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const load = async (value) => {
    const input = value.trim()
    const parsed = parseRepoInput(input)
    // the button never greys out: pressed with nothing to load, it says why and points you at the box
    if (!parsed) {
      setState({
        status: 'invalid',
        message: input
          ? 'That isn’t a GitHub repository link. Try github.com/owner/name.'
          : 'Paste a GitHub repository link first, like github.com/owner/name. Private repository? Use a git log file below.',
      })
      field.current?.focus()
      nudge(box.current)
      return
    }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setState({ status: 'loading', label: parsed ? `${parsed.owner}/${parsed.name}` : input })
    try {
      const res = await fetch(`/api/github?repo=${encodeURIComponent(input)}`, { signal: controller.signal })
      const data = await res.json().catch(() => ({}))
      // GitHub's hourly limit is shared by every visitor: not their mistake, and the git log way in has no limit, so
      // it opens the steps for that instead of leaving them at an error
      if (res.status === 429) {
        setState({ status: 'limited' })
        onLimited()
        return
      }
      if (!res.ok) throw new Error(data.error || 'Loading from GitHub failed. Try again in a moment.')
      setState({ status: 'idle' })
      onLoad(data.text, data.name, { source: 'github', truncated: data.truncated })
    } catch (err) {
      if (err.name === 'AbortError') return
      setState({ status: 'error', message: err.message })
    }
  }

  const loading = state.status === 'loading'
  const invalid = state.status === 'invalid'
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        load(repo)
      }}
    >
      <label htmlFor="githubRepo" className="sr-only">
        A public GitHub repository
      </label>
      <div
        ref={box}
        className={`flex gap-2 rounded-xl border bg-panel p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.18)] transition-[border-color] duration-150 max-sm:flex-col ${
          invalid ? 'border-danger' : 'border-line-strong focus-within:border-accent'
        }`}
      >
        <input
          ref={field}
          id="githubRepo"
          value={repo}
          onChange={(e) => {
            setRepo(e.target.value)
            if (invalid) setState({ status: 'idle' })
          }}
          aria-invalid={invalid || undefined}
          aria-describedby="githubRepoHelp"
          placeholder="github.com/owner/name"
          autoComplete="off"
          spellCheck={false}
          className="min-h-12 min-w-0 flex-1 bg-transparent px-3 font-mono text-base text-fg outline-none placeholder:text-muted"
        />
        <Button type="submit" variant="primary" className="min-h-12 px-5 text-base" disabled={loading}>
          {loading ? 'Reading…' : 'Play its story'}
          {!loading && <span aria-hidden="true">→</span>}
        </Button>
      </div>
      <p id="githubRepoHelp" className="m-0 min-h-5 text-xs text-muted" aria-live="polite">
        {loading ? (
          `Reading ${state.label} from GitHub… big repositories take up to 15 seconds.`
        ) : state.status === 'limited' ? (
          <span role="status" className="text-soft">
            GitHub’s hourly limit is used up for now. You can still load it: run the command below in your copy and drop the file.
          </span>
        ) : state.status === 'error' || invalid ? (
          <span role="alert" className="text-danger">{state.message}</span>
        ) : (
          <>
            {/* the one way in without a repository: the sample's Story (the cards beside play it too) */}
            No repository in mind?{' '}
            <button type="button" onClick={onDemo} className="press group inline-flex cursor-pointer items-center gap-1 font-semibold text-fg">
              Try a demo
              {/* leans toward where it goes on hover (hover: only fires with a real pointer) */}
              <span aria-hidden="true" className="transition-transform duration-150 ease-out-strong group-hover:translate-x-[3px] motion-reduce:transition-none">
                →
              </span>
            </button>
          </>
        )}
      </p>
    </form>
  )
}

/** A private repository or file stats: run one command, drop the file it saves (or paste the log). */
function LogLoader({ error, onLoad }) {
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [file, setFile] = useState('')
  const [pasting, setPasting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [warning, setWarning] = useState('')
  const dragDepth = useRef(0)
  const input = useRef(null)

  const readFile = async (f) => {
    if (!f) return
    setWarning('')
    setText(await f.text())
    setFile(f.name)
    setPasting(false)
    // the file the command writes says nothing about the repository, so it isn't a name
    if (!name && f.name !== LOG_FILE) setName(f.name.replace(/\.(txt|log)$/i, ''))
  }
  const lines = text ? text.split('\n').filter((l) => l.startsWith('@@')).length : 0
  const drag = {
    onDragEnter: (e) => {
      e.preventDefault()
      dragDepth.current++
      setDragging(true)
    },
    onDragOver: (e) => e.preventDefault(),
    onDragLeave: () => {
      if (--dragDepth.current <= 0) setDragging(false)
    },
    onDrop: (e) => {
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      readFile(e.dataTransfer.files[0])
    },
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        // like the link box, the button stays live and says what's missing instead of greying out
        const missing = !text.trim()
          ? `Drop ${LOG_FILE} here, or paste the log, first.`
          : !lines
            ? `No commits in that ${file ? 'file' : 'text'}. Run the command above and drop the ${LOG_FILE} it saves.`
            : ''
        if (missing) {
          setWarning(missing)
          nudge(input.current)
          return
        }
        onLoad(text, name.trim() || 'my-repo')
      }}
    >
      <div className="flex flex-col gap-2">
        <h3 className="m-0 flex items-center gap-2 text-sm font-medium">
          <PixelTerminal />
          1. Run this in your repository
        </h3>
        <div className="flex items-center gap-2 rounded-lg border border-line-strong bg-ink py-1 pl-3 pr-1">
          <code className="land-command min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-1 font-mono text-xs text-subtle">
            {GIT_LOG_FILE_COMMAND}
          </code>
          <CopyButton text={GIT_LOG_FILE_COMMAND} label="Copy command" className="border-transparent bg-transparent" />
        </div>
        <p className="m-0 text-xs text-muted">
          Any terminal works, including VS Code’s. It saves <code className="font-mono text-soft">{LOG_FILE}</code> in that folder. Huge history? Add{' '}
          <code className="whitespace-nowrap font-mono text-soft">-n 50000</code> for the latest 50,000 commits.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="m-0 flex items-center gap-2 text-sm font-medium">
          <PixelClipboard />
          2. {pasting ? 'Paste the log' : 'Drop the file'}
        </h3>
        {pasting ? (
          <textarea
            ref={input}
            aria-label="Git log"
            aria-invalid={!!warning || undefined}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setFile('')
              setWarning('')
            }}
            {...drag}
            autoFocus
            spellCheck={false}
            placeholder="@@d8c7f83…|35a41d6… ae3c4f1…|Dan Lim|2026-10-13T19:10…"
            className={`${fieldClass} block min-h-32 w-full resize-y py-2.5 font-mono text-xs leading-relaxed ${dragging ? 'border-accent bg-accent/5' : warning ? 'border-danger' : ''}`}
          />
        ) : (
          <label
            ref={input}
            htmlFor="logFile"
            {...drag}
            className={`press grid min-h-28 cursor-pointer place-items-center rounded-lg border border-dashed px-4 py-5 text-center transition-[border-color,background-color] duration-150 ${
              dragging ? 'border-accent bg-accent/8' : warning ? 'border-danger bg-danger/5' : text ? 'border-path/60 bg-path/5' : 'border-line-hover hover:border-soft hover:bg-panel-2'
            }`}
          >
            <input id="logFile" type="file" accept=".txt,.log,text/plain" className="sr-only" onChange={(e) => readFile(e.target.files[0])} />
            {dragging ? (
              <span className="text-sm font-medium text-accent">Drop to load</span>
            ) : text ? (
              <span className="flex flex-col gap-0.5">
                <span className="font-mono text-sm text-fg">{file || 'Your log'}</span>
                <span className="text-xs text-path">{lines ? `${lines.toLocaleString('en-US')} commits ready` : 'No commits found in it'}</span>
              </span>
            ) : (
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-fg">Drop {LOG_FILE} here</span>
                <span className="text-xs text-muted">or click to choose it</span>
              </span>
            )}
          </label>
        )}
        <button
          type="button"
          onClick={() => {
            setPasting((p) => !p)
            setWarning('')
          }}
          className="press cursor-pointer self-start text-xs font-medium text-accent hover:underline"
        >
          {pasting ? 'Drop a file instead' : 'Paste the log instead'}
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
          <label htmlFor="repoName" className="text-xs text-muted">Name</label>
          <input id="repoName" value={name} onChange={(e) => setName(e.target.value)} placeholder="my-repo" className={`${fieldClass} min-h-10 font-mono text-xs`} />
        </div>
        <Button type="submit" variant="primary" className="min-h-10 px-4">
          Play its story <span aria-hidden="true">→</span>
        </Button>
      </div>
      {(warning || error) && <p role="alert" className="m-0 whitespace-pre-line text-sm text-danger">{warning || error}</p>}
    </form>
  )
}

// The demo's slides, fanned like the README thumbnail: streak behind on the left, the podium behind on the right,
// the coder card in front. x, y in percent of the stack's width; r in degrees; h* = where each leans on hover.
const DEMO_SAMPLE = SAMPLES.find((x) => x.id === 'storefront')
const FAN = [
  { id: 'streak', x: -26, y: 4, r: -9, hx: -30, hy: 5, hr: -12, delay: 80 },
  { id: 'authors', x: 26, y: 4, r: 9, hx: 30, hy: 5, hr: 12, delay: 140 },
  { id: 'card', x: 0, y: 0, r: 0, hx: 0, hy: -2, hr: 0, delay: 0 },
]

/**
 * Three real Story slides from the demo repository, fanned out: a glimpse of what a load turns into, drawn by the
 * same components the player uses, so it follows the theme and stays sharp. They deal out of one stack once per
 * visit, lean apart on hover, and a click plays the demo.
 */
function CardFan({ intro, stats, cover, onPlay }) {
  const slides = useMemo(() => new Map(slidesFor(stats).map((x) => [x.id, x])), [stats])

  return (
    // the demo slides are real text in the HTML; data-nosnippet keeps their made-up team out of search snippets
    <div data-nosnippet className="flex justify-center">
      <button
        type="button"
        onClick={onPlay}
        aria-label={`Watch a demo: the Story of ${DEMO_SAMPLE.name}`}
        className="fan relative block aspect-[6/5] w-[440px] max-w-full cursor-pointer [container-type:inline-size]"
      >
        {/* on a dark page the night-sky slides would melt into it: a glow in the Story's colors sets them apart */}
        <span aria-hidden="true" className={`fan-glow pointer-events-none absolute -inset-[6%] ${intro ? 'land-rise' : ''}`} style={{ '--d': '700ms' }} />
        {FAN.map((f) => {
          const slide = slides.get(f.id)
          if (!slide) return null
          const { theme, backdrop, render: Render } = slide
          return (
            <span
              key={f.id}
              // the middle card: the demo player grows out of it and shrinks back into it
              ref={f.id === 'card' ? cover : undefined}
              aria-hidden="true"
              className={`fan-card absolute left-1/2 top-1/2 block w-[40cqw] overflow-hidden rounded-[2.4cqw] text-left ${intro ? 'fan-deal' : ''}`}
              style={{
                aspectRatio: '9 / 16',
                containerType: 'size',
                background: theme.bg,
                color: theme.fg,
                '--x': `${f.x}cqw`,
                '--y': `${f.y}cqw`,
                '--r': `${f.r}deg`,
                '--hx': `${f.hx}cqw`,
                '--hy': `${f.hy}cqw`,
                '--hr': `${f.hr}deg`,
                '--d': `${600 + f.delay}ms`,
              }}
            >
              {backdrop && <Backdrop {...backdrop} />}
              {/* previews, inside a button: their titles are text, not headings */}
              <SlideHeading.Provider value="p">
                <Render s={stats} theme={theme} />
              </SlideHeading.Provider>
            </span>
          )
        })}
      </button>
    </div>
  )
}

/**
 * The first screen, input first: one question, one box for a GitHub link, and the Story it turns into, fanned out.
 * Nothing to browse until a repository is in, so the first thing you explore is your own. A demo and the git log
 * route for private repositories sit one click away.
 */
/** What a loaded repository opens into, below the fold: one line per tab, in the lane colors the app uses for them. */
const FEATURES = [
  {
    title: 'Commit graph',
    color: 'var(--color-lane-0)',
    text: 'Every commit, branch, merge and tag in one scrollable graph. Filter by author, find the longest chain of work.',
  },
  {
    title: 'Branch comparison',
    color: 'var(--color-branch-b)',
    text: 'Put two branches side by side: where they split, what each has that the other doesn’t, and who wrote it.',
  },
  {
    title: 'Team insights',
    color: 'var(--color-lane-1)',
    text: 'Who commits, on which days and at what hours, and the files that change most often.',
  },
  {
    title: 'A Story of the highlights',
    color: 'var(--color-story-b)',
    text: 'The biggest day, the longest streak and the top contributors as tap-through slides, with a card to share.',
  },
]

/** How a visit goes, in three steps (the order the app itself follows). */
const STEPS = [
  {
    title: 'Load a repository',
    text: (
      <>
        Paste a public GitHub link, or run one <code className="font-mono text-[0.92em] text-subtle">git log</code> command in any repository and drop the
        file it saves. A private history is read in your browser and never uploaded.
      </>
    ),
  },
  {
    title: 'Explore its history',
    text: 'The commit graph, branch comparison and team insights open on what you loaded: every commit, who made it and when.',
  },
  {
    title: 'Share the Story',
    text: 'The highlights play back as tap-through slides. Save the last card as an image, or make a link to send.',
  },
]

/** The cat's eyes on its 16-pixel grid (pixelArt's Evening Hacker): each a 2×2 of green with a one-pixel pupil, drawn
 *  again over the sprite (CatEyes) so the pupil can move; fur and lash are for the blink */
const CAT_EYES = { at: [[4, 6], [10, 6]], white: '#a3e635', pupil: '#1a1028', fur: '#7c7a8c' }

/** The coder card's creatures, playing hide-and-seek behind the sections' rules (Peek): the spots along its rule
 *  each hides at (from the left), how far below the line it sits when peeking (the rest shows: the owl and the bird
 *  to the eyes and beak, the cat its whole head) and its emote */
const HIDING = {
  featuresTitle: [{ name: 'Night Owl', spots: ['86%', '58%', '30%'], peek: '45%', emote: 'tilt' }],
  howTitle: [{ name: 'Early Bird', spots: ['22%', '50%', '80%'], peek: '45%', emote: 'heart' }],
  questionsTitle: [{ name: 'Evening Hacker', spots: ['64%', '14%', '40%', '90%'], peek: '28%', emote: 'wave', eyes: CAT_EYES }],
}

/** What people ask before they paste anything. Every answer is checked against the app (the limits come from
 *  lib/github.ts; the share lifetime is db/shares.ts's SHARE_TTL_DAYS): keep them true when those change. */
const QUESTIONS = [
  {
    q: 'Is Repostory free?',
    a: 'Yes. There’s no account and no sign-up: paste a link or a log and the history opens.',
  },
  {
    q: 'What is a Git history visualizer?',
    a: 'A tool that turns the list of commits in a Git repository into pictures you can read at a glance: a graph of branches and merges, who worked when, and how two branches differ. Repostory does all three, and adds a Story of the highlights.',
  },
  {
    q: 'Does it work with private repositories?',
    a: 'Yes. Open “Private repository?”, run the git log command it shows and drop the file it saves. The file is read in your browser and never uploaded.',
  },
  {
    q: 'Does it work with GitLab, Bitbucket or other Git hosts?',
    a: 'Yes, through the same log file. The command is plain Git, so it works in any repository on any host; only the link box is GitHub-only.',
  },
  {
    q: 'How much history does it load?',
    a: (
      <>
        From a GitHub link, the newest {HISTORY_LIMIT.toLocaleString('en-US')} commits on the default branch, plus up to{' '}
        {EXTRA_LIMIT.toLocaleString('en-US')} from other branches. A log file holds the whole history; for a very large repository, add{' '}
        <code className="whitespace-nowrap font-mono text-[0.92em] text-subtle">-n 50000</code> to keep the newest 50,000 commits.
      </>
    ),
  },
  {
    q: 'What is saved when I share a Story?',
    // "a year" is SHARE_TTL_DAYS (db/shares.ts, server-only, so not importable here)
    a: 'Only what the Story shows: the repository’s name, its counts and dates, and its top contributors and files. The link lasts a year, and you can delete it sooner.',
  },
]

// when each part of a section rises in: the rule draws first, the heading follows, then its items close behind each
// other (uneven gaps, so it reads as one motion rather than a metronome)
const RISE = { heading: 120, items: [240, 300, 350, 390, 420, 445] }
const riseAt = (ms) => ({ '--d': `${ms}ms` })
/** The style for item `i` of a section: its place in the stagger. */
const itemRise = (i) => riseAt(RISE.items[Math.min(i, RISE.items.length - 1)])

/**
 * A landing section below the fold: a rule, an H2 and its items (each `reveal-rise` with `itemRise(i)`). It rises in
 * the first time it scrolls into view. It's hidden only once JavaScript has armed it, and only if its heading starts
 * off screen (the first section's own top sits right on the fold on a desktop, so it's no guide): the server HTML,
 * crawlers and a page reloaded mid-scroll all get it as is. Side by side (sm and up) the parts rise together,
 * staggered; stacked on a phone each one rises as it reaches the eye, or the lower ones would finish off screen.
 */
function RevealSection({ id, title, first = false, children }) {
  const root = useRef(null)
  const heading = useRef(null)
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!heading.current || heading.current.getBoundingClientRect().top < window.innerHeight) return
    setArmed(true)
    const parts = [...root.current.querySelectorAll('.reveal-rule, .reveal-rise, .peek')]
    const show = (el) => el.setAttribute('data-in', '')
    const together = window.matchMedia('(min-width: 640px)').matches
    // a little past the fold, so the rise happens where the eye is, not at the very bottom edge
    // the observer reports once as soon as it starts (usually "not in view"), so stop watching only after a reveal
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          if (together) {
            parts.forEach(show)
            seen.disconnect()
            return
          }
          show(e.target)
          seen.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -15% 0px' },
    )
    if (together) seen.observe(heading.current)
    else parts.forEach((el) => seen.observe(el))
    return () => seen.disconnect()
  }, [])

  return (
    <section
      ref={root}
      data-reveal={armed ? 'armed' : undefined}
      aria-labelledby={id}
      className={`mx-auto max-w-[1240px] px-4 pb-20 sm:px-8 ${first ? 'pt-8 sm:pt-16' : ''}`}
    >
      <div className="relative">
        <div aria-hidden="true" className="reveal-rule h-px bg-line" />
        {HIDING[id]?.map((m, i) => <Peek key={m.name} {...m} order={i} />)}
      </div>
      <div className="pt-10">
        <h2 ref={heading} id={id} className="reveal-rise type-display m-0 text-2xl" style={riseAt(RISE.heading)}>
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

const itemText = 'm-0 mt-1.5 text-sm leading-relaxed text-soft text-pretty'

/**
 * The cat's eyes, moving. With a mouse the pupils look toward the pointer (left or right of the cat, above or below
 * its eyes), so it watches you hunt for it; without one they glance around on their own (peek-glance). Either way
 * it blinks now and then (peek-cat-blink). A pupil moves a whole pixel, never between, like the rest of the art.
 */
function CatEyes({ eyes, watch }) {
  const [look, setLook] = useState(null) // [dx, dy] within the 2×2 eye; null: glance on its own
  const box = useRef(null)
  useEffect(() => {
    if (!watch) return
    let frame = 0
    let last = ''
    const move = (e) => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const r = box.current?.getBoundingClientRect()
        if (!r) return
        const next = [e.clientX < r.left + r.width / 2 ? 0 : 1, e.clientY < r.top + r.height * 0.42 ? 0 : 1]
        if (next.join() !== last) setLook(next)
        last = next.join()
      })
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame)
    }
  }, [watch])
  const [dx, dy] = look ?? [1, 1] // as drawn: looking down and to the right
  return (
    <svg ref={box} viewBox="0 0 16 16" shapeRendering="crispEdges" className="absolute inset-0 block h-auto w-full">
      {eyes.at.map(([x, y]) => (
        <g key={x}>
          <rect x={x} y={y} width="2" height="2" fill={eyes.white} />
          <rect className={look ? undefined : 'peek-glance'} x={x + dx} y={y + dy} width="1" height="1" fill={eyes.pupil} />
          <g className="peek-cat-blink">
            <rect x={x} y={y} width="2" height="1" fill={eyes.fur} />
            <rect x={x} y={y + 1} width="2" height="1" fill={eyes.pupil} />
          </g>
        </g>
      ))}
    </svg>
  )
}

/** A tiny pixel sprite that fills its box's width (Pixels, in components/pixel.jsx, takes a fixed size) */
const Sprite = ({ map, colors }) => (
  <svg viewBox={`0 0 ${map[0].length} ${map.length}`} shapeRendering="crispEdges" className="block h-auto w-full">
    {map.flatMap((row, y) => [...row].map((ch, x) => (colors[ch] ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={colors[ch]} /> : null)))}
  </svg>
)
// the cat's paw (its fur and outline, a pink pad) and the bird's heart, on the mascots' 16-pixel grid
// the paw seen palm out: two toe beans over the big pad, then the wrist down to the line
const PAW = ['.KKKK.', 'KGGGGK', 'KPGGPK', 'KGGGGK', 'KGPPGK', 'KGPPGK', 'KGGGGK', '.KGGK.', '.KGGK.']
const PAW_COLORS = { K: '#1a1028', G: '#7c7a8c', P: '#ff7eb6' }
const HEART = ['.RR.RR.', 'RRRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...']
const HEART_COLORS = { R: '#ff5c8a' }
const EMOTE_MS = 2200 // the longest emote in globals.css (peek-wave)

/**
 * A mascot hiding behind a section's rule, its head over the line (how much shows is its own: the cat's whole head).
 * It peeks up once the rule has drawn (peek-rise) and greets you with its emote. Then it hides while you aren't
 * looking: once it's scrolled out of view it ducks and moves to another spot along its rule, and pops up there when you
 * come back, so it never stirs beside what you're reading. Find it (hover, or tap on a phone) and it emotes at you,
 * then sneaks off to hide somewhere else. Decoration only: hidden from screen readers, never over any text, and
 * with reduced motion it simply peeks where it is.
 */
function Peek({ name, spots, peek, emote, order, eyes }) {
  const [spot, setSpot] = useState(0)
  const [ducked, setDucked] = useState(false)
  const [emoting, setEmoting] = useState(0) // a count, so the same emote replays from its start
  const self = useRef(null)
  const busy = useRef(false)
  const still = useRef(true)
  const [watch, setWatch] = useState(false) // eyes follow the pointer: only with a mouse, only with motion
  const timers = useRef([])
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms))

  const relocate = () => {
    busy.current = true
    setDucked(true)
    // out of sight under the line by now: move along it to any other spot, then come back up there
    later(420, () => setSpot((s) => (s + 1 + Math.floor(Math.random() * (spots.length - 1))) % spots.length))
    later(520, () => setDucked(false))
    later(1300, () => (busy.current = false))
  }
  const emoteThen = (next) => {
    busy.current = true
    setEmoting((n) => n + 1)
    later(EMOTE_MS, () => {
      setEmoting(0)
      busy.current = false
      next?.()
    })
  }

  useEffect(() => {
    still.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still.current) return
    setWatch(window.matchMedia('(hover: hover) and (pointer: fine)').matches)
    let seen = false
    const watching = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !seen) {
          // the first time it's in view: once it has risen over the line (peek-rise's delay and duration), it greets
          // you, so everyone sees its emote at least once
          seen = true
          later(1400 + order * 300, () => !busy.current && emoteThen())
        } else if (e.isIntersecting) {
          // back in view: it pops up at the spot it moved to, a beat after you arrive
          later(350 + order * 150, () => setDucked(false))
        } else if (seen) {
          // out of view: duck and move along the rule while nobody is looking
          setDucked(true)
          later(400, () => setSpot((s) => (s + 1 + Math.floor(Math.random() * (spots.length - 1))) % spots.length))
        }
      },
      { rootMargin: '0px 0px -15% 0px' },
    )
    watching.observe(self.current)
    const all = timers.current
    return () => {
      watching.disconnect()
      all.forEach(clearTimeout)
    }
  }, [])

  const found = () => {
    if (still.current || busy.current) return
    emoteThen(relocate)
  }
  return (
    <span
      ref={self}
      aria-hidden="true"
      title={name}
      className="peek"
      data-ducked={ducked || undefined}
      data-emote={emoting ? emote : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && found()}
      onPointerDown={(e) => e.pointerType !== 'mouse' && found()}
      style={{ left: spots[spot], '--peek': peek, '--o': `${order * 180}ms` }}
    >
      <span className="peek-rise">
        <span className="peek-duck">
          <span key={emoting} className="peek-body">
            <Mascot name={name} size="100%" />
            {eyes && <CatEyes eyes={eyes} watch={watch} />}
          </span>
        </span>
      </span>
      {emoting > 0 && emote === 'wave' && (
        <span key={emoting} className="peek-paw">
          <Sprite map={PAW} colors={PAW_COLORS} />
        </span>
      )}
      {emoting > 0 && emote === 'heart' && (
        <span key={emoting} className="peek-heart">
          <Sprite map={HEART} colors={HEART_COLORS} />
        </span>
      )}
    </span>
  )
}

/** Below the hero, in reading order: what you can see, how it works, then the questions people ask first. */
function MoreAbout() {
  return (
    <>
      <RevealSection id="featuresTitle" title="What Repostory shows in your Git history" first>
        <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <div key={f.title} className="reveal-rise" style={itemRise(i)}>
              <h3 className="m-0 flex items-center gap-2 text-base font-semibold">
                {/* each tab's lane color lands like a commit on the graph once its column is up (reveal-dot) */}
                <span aria-hidden="true" className="reveal-dot size-2 flex-none rounded-full" style={{ background: f.color }} />
                {f.title}
              </h3>
              <p className={itemText}>{f.text}</p>
            </div>
          ))}
        </div>
      </RevealSection>

      <RevealSection id="howTitle" title="How Repostory works">
        <ol className="m-0 mt-6 grid list-none grid-cols-1 gap-x-8 gap-y-6 p-0 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="reveal-rise" style={itemRise(i)}>
              {/* side by side, a line runs from each step's number toward the next and draws once the step is up, so
                  the three read as a sequence (reveal-step-line) */}
              <div aria-hidden="true" className="flex items-center gap-3">
                <span className="type-eyebrow tabular-nums text-muted">{String(i + 1).padStart(2, '0')}</span>
                {i < STEPS.length - 1 && <span className="reveal-step-line hidden h-px flex-1 bg-line-strong sm:block" />}
              </div>
              <h3 className="m-0 mt-1 text-base font-semibold">{step.title}</h3>
              <p className={itemText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </RevealSection>

      <RevealSection id="questionsTitle" title="Questions">
        <div className="mt-6 grid grid-cols-1 gap-x-12 gap-y-7 lg:grid-cols-2">
          {QUESTIONS.map((x, i) => (
            <div key={x.q} className="reveal-rise max-w-[36rem]" style={itemRise(i)}>
              <h3 className="m-0 text-base font-semibold">{x.q}</h3>
              <p className={itemText}>{x.a}</p>
            </div>
          ))}
        </div>
      </RevealSection>
    </>
  )
}

export default function LoadPage({ error, onLoad, onWatchDemo }) {
  const [privateRepo, setPrivateRepo] = useState(false)
  // the demo plays right here, over the landing, and closing it comes back here: it's a look, not a load, so it
  // never takes over the Story tab or replaces a repository the visitor loaded before
  const demoStats = useMemo(() => storyStats(buildModel(DEMO_SAMPLE.text(), DEMO_SAMPLE.name)), [])
  const [demo, setDemo] = useState(false)
  const [demoCard, setDemoCard] = useState(DEFAULT_CARD)
  const fanCard = useRef(null)
  const demoFrom = useRef(null)
  const playDemo = (from) => {
    demoFrom.current = from
    setDemo(true)
    onWatchDemo()
  }
  const toggle = useRef(null)
  const panel = useRef(null)
  // opening the private panel pans down to it, like a camera, as it rises into frame: far enough to show it whole,
  // never so far that the line that opened it leaves the top. Closing leaves the page where it is
  useEffect(() => {
    if (!privateRepo) return
    const header = document.querySelector('header')?.offsetHeight ?? 0
    const line = toggle.current.getBoundingClientRect().top + window.scrollY
    // the panel's height once open (its contents are laid out already, only clipped)
    const bottom = panel.current.getBoundingClientRect().top + window.scrollY + panel.current.firstElementChild.scrollHeight
    const want = bottom + 24 - window.innerHeight
    const most = line - header - 16
    if (want > window.scrollY) panTo(Math.min(want, most))
  }, [privateRepo])
  const [intro] = useState(() => !introPlayed)
  useEffect(() => {
    introPlayed = true
  }, [])
  // stagger for the opening, in ms; nothing once it has played
  const rise = (ms) => (intro ? { style: { '--d': `${ms}ms` } } : {})
  const riseClass = intro ? 'land-rise' : ''

  return (
    // the card fan's glow spills past the column; it's clipped at the window's edge, not the column's
    <div className="overflow-x-clip">
      {/* on a desktop the hero fills the window under the header (--header-h, published by Header), so the features
          start just below the fold */}
      <main className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-x-12 gap-y-12 px-4 pb-16 pt-12 sm:px-8 sm:pt-20 lg:min-h-[calc(100svh-var(--header-h,53px))] lg:grid-cols-[minmax(0,1fr)_auto] lg:pt-24">
        <div className="flex min-w-0 flex-col gap-8">
          <div>
            <h1 className="type-display m-0 pb-4 text-[clamp(2.25rem,5.5vw,3.25rem)] leading-[1.05] tracking-[-0.03em] text-balance">
              {HEADLINE.map((w, i) => (
                <span key={w}>
                  <span {...rise(i * WORD_STEP)} className={`${w === MARKED ? 'relative inline-block' : ''} ${intro ? 'land-word' : ''}`}>
                    {w}
                    {w === MARKED && <ClimbMark intro={intro} start={HEADLINE.length * WORD_STEP + 380} />}
                  </span>{' '}
                </span>
              ))}
            </h1>
            <p {...rise(360)} className={`m-0 mt-4 max-w-[34rem] text-lg leading-relaxed text-soft text-pretty ${riseClass}`}>
              Paste a GitHub link. Repostory is a Git history visualizer: it maps every commit and branch into a graph, shows who worked on what and when, and
              plays the highlights back as a Story with a card to share.
            </p>
          </div>

          <div {...rise(440)} className={`flex max-w-[36rem] flex-col gap-5 ${riseClass}`}>
            <GitHubLoader onLoad={onLoad} onDemo={() => playDemo(null)} onLimited={() => setPrivateRepo(true)} />
          </div>

          <div {...rise(520)} className={`flex max-w-[36rem] flex-col ${riseClass}`}>
            {/* a sentence, not a button shape: it answers a press by dimming (scaling a line of text wobbles it), and
                stays lit while its panel is open */}
            <button
              ref={toggle}
              type="button"
              onClick={() => setPrivateRepo((p) => !p)}
              aria-expanded={privateRepo}
              aria-controls="privateRepo"
              className="land-toggle cursor-pointer self-start text-left text-xs text-muted"
            >
              Private repository? Use a git log file, read in your browser and never uploaded.
            </button>
            {/* unfolds as its contents rise into frame, and folds away the same way; inert while closed */}
            <div ref={panel} id="privateRepo" className="land-unfold" data-open={privateRepo || undefined} inert={!privateRepo}>
              <div>
                <section aria-labelledby="privateRepoTitle" className="mt-3 rounded-xl border border-line bg-panel p-4 sm:p-5">
                  {/* the toggle above already says it on screen; the heading gives the steps (h3) their parent */}
                  <h2 id="privateRepoTitle" className="sr-only">
                    Load a private repository from a git log file
                  </h2>
                  <LogLoader error={error} onLoad={onLoad} />
                </section>
              </div>
            </div>
          </div>
        </div>

        <CardFan intro={intro} stats={demoStats} cover={fanCard} onPlay={() => playDemo(fanCard.current)} />
        {demo && <StoryPlayer stats={demoStats} origin={demoFrom} card={demoCard} onCard={setDemoCard} onClose={() => setDemo(false)} />}
      </main>

      <MoreAbout />
    </div>
  )
}
