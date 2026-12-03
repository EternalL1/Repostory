import { useEffect, useMemo, useRef, useState } from 'react'
import CommitGraph from '../components/CommitGraph'
import { GIT_LOG_FILE_COMMAND, LOG_FILE } from '../lib/git'
import { parseRepoInput } from '../lib/github'
import { SAMPLES } from '../lib/samples'
import { Button, CopyButton, fieldClass, Segmented } from '../components/ui'
import { PixelClipboard, PixelTerminal } from '../components/pixel'

/** "462 commits · 8 people", read straight from the generated text (cheaper than building each graph). */
function sampleSize(text) {
  const lines = text.split('\n').filter((l) => l.startsWith('@@'))
  const people = new Set(lines.map((l) => l.split('|')[2]))
  return `${lines.length} commits · ${people.size} ${people.size === 1 ? 'person' : 'people'}`
}

const PREVIEW_ROWS = 13
const SOURCES = [
  { id: 'github', label: 'GitHub link' },
  { id: 'log', label: 'Git log file' },
]

// the opening rises in once per visit; coming back to the tab later shows it at rest
let introPlayed = false

const HEADLINE = ['See', 'how', 'your', 'repository']
const WORD_STEP = 70 // ms between words

/**
 * A commit line under "grew" that steps up at each commit, ending higher than it started. On the opening it draws
 * itself after the words land and each commit pops in as the line reaches it; afterwards it's static.
 */
// `at`: when the line reaches each commit, worked out from its curve (easeInOutSine over 900ms)
const CLIMB = [
  { x: 30, y: 19, at: 290 },
  { x: 62, y: 15, at: 460 },
  { x: 94, y: 9, at: 630 },
]
const SINE_IN_OUT = 'cubic-bezier(0.37, 0, 0.63, 1)' // easings.net easeInOutSine: a steady pen, not a lunge

function GrewMark({ intro, start }) {
  const t = (ms) => (intro ? { '--d': `${start + ms}ms` } : {})
  const draw = intro ? 'land-draw' : ''
  const pop = intro ? 'land-pop' : ''
  return (
    <svg aria-hidden="true" viewBox="0 0 120 22" className="pointer-events-none absolute left-0 top-full w-full overflow-visible">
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

/** Load a public GitHub repository: the server turns it into the same log format as a paste. */
function GitHubLoader({ onLoad }) {
  const [repo, setRepo] = useState('')
  const [state, setState] = useState({ status: 'idle' })
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const load = async (e) => {
    e.preventDefault()
    const input = repo.trim()
    if (!input) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const parsed = parseRepoInput(input)
    setState({ status: 'loading', label: parsed ? `${parsed.owner}/${parsed.name}` : input })
    try {
      const res = await fetch(`/api/github?repo=${encodeURIComponent(input)}`, { signal: controller.signal })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Loading from GitHub failed. Try again in a moment.')
      setState({ status: 'idle' })
      onLoad(data.text, data.name, { source: 'github', truncated: data.truncated })
    } catch (err) {
      if (err.name === 'AbortError') return
      setState({ status: 'error', message: err.message })
    }
  }

  const loading = state.status === 'loading'
  return (
    <form className="flex flex-col gap-2" onSubmit={load}>
      <label htmlFor="githubRepo" className="text-sm font-medium">
        A public repository
      </label>
      <div className="flex gap-2">
        <input
          id="githubRepo"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="github.com/owner/name"
          autoComplete="off"
          spellCheck={false}
          className={`${fieldClass} min-h-10 min-w-0 flex-1 font-mono text-xs`}
        />
        <Button type="submit" variant="primary" className="min-h-10 px-4" disabled={!repo.trim() || loading}>
          {loading ? 'Loading…' : 'Load'}
        </Button>
      </div>
      <p className="m-0 text-xs text-muted" aria-live="polite">
        {loading ? (
          `Reading ${state.label} from GitHub… big repositories take up to 15 seconds.`
        ) : state.status === 'error' ? (
          <span role="alert" className="text-danger">{state.message}</span>
        ) : (
          'The newest 2,000 commits plus every branch. Private repositories and file stats: use the git log file.'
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
  const dragDepth = useRef(0)

  const readFile = async (f) => {
    if (!f) return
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
        onLoad(text, name.trim() || 'my-repo')
      }}
    >
      <div className="flex flex-col gap-2">
        <h3 className="m-0 flex items-center gap-2 text-sm font-medium">
          <PixelTerminal />
          1. Run this in your repository
        </h3>
        <div className="flex items-center gap-2 rounded-lg border border-line-strong bg-ink py-1 pl-3 pr-1">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-1 font-mono text-xs text-subtle">{GIT_LOG_FILE_COMMAND}</code>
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
            aria-label="Git log"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setFile('')
            }}
            {...drag}
            autoFocus
            spellCheck={false}
            placeholder="@@d8c7f83…|35a41d6… ae3c4f1…|Dan Lim|2026-10-13T19:10…"
            className={`${fieldClass} block min-h-32 w-full resize-y py-2.5 font-mono text-xs leading-relaxed ${dragging ? 'border-accent bg-accent/5' : ''}`}
          />
        ) : (
          <label
            htmlFor="logFile"
            {...drag}
            className={`press grid min-h-28 cursor-pointer place-items-center rounded-lg border border-dashed px-4 py-5 text-center transition-[border-color,background-color] duration-150 ${
              dragging ? 'border-accent bg-accent/8' : text ? 'border-path/60 bg-path/5' : 'border-line-hover hover:border-soft hover:bg-panel-2'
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
        <button type="button" onClick={() => setPasting((p) => !p)} className="press cursor-pointer self-start text-xs font-medium text-accent hover:underline">
          {pasting ? 'Drop a file instead' : 'Paste the log instead'}
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
          <label htmlFor="repoName" className="text-xs text-muted">Name</label>
          <input id="repoName" value={name} onChange={(e) => setName(e.target.value)} placeholder="my-repo" className={`${fieldClass} min-h-10 font-mono text-xs`} />
        </div>
        <Button type="submit" variant="primary" className="min-h-10 px-4" disabled={!text.trim()}>
          {lines ? `Visualize ${lines.toLocaleString('en-US')} commits` : 'Visualize'}
        </Button>
      </div>
      {error && <p role="alert" className="m-0 whitespace-pre-line text-sm text-danger">{error}</p>}
    </form>
  )
}

export default function LoadPage({ model, error, onLoad, onLoadSample, onOpenGraph }) {
  const [source, setSource] = useState('github')
  const samples = useMemo(() => SAMPLES.map((s) => ({ ...s, size: sampleSize(s.text()) })), [])
  const [intro] = useState(() => !introPlayed)
  useEffect(() => {
    introPlayed = true
  }, [])
  // stagger for the opening, in ms; nothing once it has played
  const rise = (ms) => (intro ? { style: { '--d': `${ms}ms` } } : {})
  const riseClass = intro ? 'land-rise' : ''

  return (
    <main className="mx-auto grid max-w-[1240px] grid-cols-1 gap-x-14 gap-y-10 px-4 pb-16 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-8 lg:row-span-2">
        <div>
          <h1 className="m-0 pb-4 text-[clamp(2rem,5vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-balance">
            {HEADLINE.map((w, i) => (
              <span key={w}>
                <span {...rise(i * WORD_STEP)} className={intro ? 'land-word' : ''}>{w}</span>{' '}
              </span>
            ))}
            <span {...rise(HEADLINE.length * WORD_STEP)} className={`relative inline-block ${intro ? 'land-word' : ''}`}>
              grew.
              <GrewMark intro={intro} start={HEADLINE.length * WORD_STEP + 380} />
            </span>
          </h1>
          <p {...rise(360)} className={`m-0 mt-4 text-base leading-relaxed text-soft text-pretty ${riseClass}`}>
            Load a GitHub repository or your git log. Read it as a graph, where branches split and who works on what, then play it back as a
            Story you can share.
          </p>
        </div>

        <section {...rise(440)} aria-label="Load a repository" className={`rounded-xl border border-line bg-panel p-4 sm:p-5 ${riseClass}`}>
          <Segmented options={SOURCES} value={source} onChange={setSource} label="Where the history comes from" className="flex w-full" />
          <div key={source} className="land-swap mt-5">
            {source === 'github' ? <GitHubLoader onLoad={onLoad} /> : <LogLoader error={error} onLoad={onLoad} />}
          </div>
        </section>
      </div>

      {model && (
        <section aria-label="Loaded repository" className="order-3 flex min-w-0 flex-col gap-3 lg:order-none">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="m-0 font-mono text-sm font-medium">{model.name}</h2>
            <span className="text-xs tabular-nums text-muted">
              {model.stats.commits} commits · {model.branches.length} branches · {model.authorCount} authors
            </span>
          </div>
          {/* the graph grows in from the top: on the opening, and again whenever a different repository loads */}
          <div key={`${model.name}:${model.stats.commits}`} {...rise(520)} className="land-grow relative overflow-hidden rounded-xl border border-line bg-panel">
            <CommitGraph model={model} compact={PREVIEW_ROWS} onSelect={(hash) => onOpenGraph(hash)} />
            {model.order.length > PREVIEW_ROWS && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-24 bg-gradient-to-t from-panel to-transparent" />
            )}
          </div>
          <p className="m-0 text-xs text-muted">Click any commit to open it in the graph.</p>
        </section>
      )}

      {model && (
        <section {...rise(600)} aria-labelledby="samplesTitle" className={`order-2 min-w-0 lg:order-none ${riseClass}`}>
          <h2 id="samplesTitle" className="m-0 mb-2 text-sm font-semibold">Try a sample</h2>
          <p className="m-0 mb-3 text-xs text-muted">Fictional repositories, generated in your browser.</p>
          <ul className="m-0 list-none border-t border-line p-0">
            {samples.map((s) => {
              const loaded = s.name === model.name
              return (
                <li key={s.id} className="border-b border-line">
                  <button
                    type="button"
                    onClick={() => onLoadSample(s.id)}
                    aria-current={loaded ? 'true' : undefined}
                    className="group flex w-full cursor-pointer items-center gap-4 px-1 py-2.5 text-left transition-colors duration-150 hover:bg-fg/[0.04]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-sm text-fg">{s.name}</span>
                      <span className="block truncate text-xs text-muted">{s.blurb}</span>
                    </span>
                    <span className="flex-none text-right text-xs text-muted max-sm:hidden">{s.size}</span>
                    <span className={`w-16 flex-none text-right text-xs ${loaded ? 'text-path' : 'text-soft group-hover:text-fg'}`}>
                      {loaded ? 'Loaded' : 'Open →'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </main>
  )
}
