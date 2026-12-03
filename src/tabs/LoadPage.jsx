import { useEffect, useMemo, useRef, useState } from 'react'
import CommitGraph from '../components/CommitGraph'
import { GIT_LOG_FILE_COMMAND, LOG_FILE } from '../lib/git'
import { parseRepoInput } from '../lib/github'
import { SAMPLES } from '../lib/samples'
import { storyStats } from '../lib/story'
import { paintCard } from '../lib/storyImage'
import { Button, CopyButton, fieldClass, Segmented } from '../components/ui'
import { PixelClipboard, PixelSparkle, PixelTerminal } from '../components/pixel'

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
const PREVIEWS = [
  { id: 'graph', label: 'Graph' },
  { id: 'card', label: 'Story card' },
]
// the Story's own gradient (see Header's Story tab), for the one button that leads there
const STORY_FILL = 'bg-linear-to-r from-story-a via-story-b to-story-c text-story-on'

// the opening rises in once per visit; coming back to the tab later shows it at rest
let introPlayed = false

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

/** The loaded repository's Story card (the Tiles layout), drawn by the same code that saves it. */
function CardPreview({ model, onPlay }) {
  const canvas = useRef(null)
  const stats = useMemo(() => storyStats(model), [model])
  useEffect(() => {
    if (canvas.current) paintCard(canvas.current, stats, { layout: 'tiles', palette: 'night' })
  }, [stats])
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={`Play the Story of ${model.name}`}
      className="press group relative mx-auto block w-[270px] max-w-full cursor-pointer overflow-hidden rounded-[16px] shadow-[0_20px_50px_rgba(0,0,0,0.35)] ring-1 ring-line"
      style={{ aspectRatio: '9 / 16', background: '#15171c' }}
    >
      <canvas ref={canvas} aria-hidden="true" className="block h-full w-full" />
      <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors duration-200 group-hover:bg-black/35">
        <span className="grid size-14 scale-90 place-items-center rounded-full bg-white text-black opacity-0 transition-[opacity,transform] duration-200 ease-out-strong group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
          </svg>
        </span>
      </span>
    </button>
  )
}

export default function LoadPage({ model, error, onLoad, onLoadSample, onOpenGraph, onPlayStory }) {
  const [source, setSource] = useState('github')
  const [preview, setPreview] = useState('graph')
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
          <h1 {...rise(0)} className={`m-0 text-[clamp(2rem,5vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-balance ${riseClass}`}>
            See how your repository grew.
          </h1>
          <p {...rise(80)} className={`m-0 mt-4 text-base leading-relaxed text-soft text-pretty ${riseClass}`}>
            Load a GitHub repository or your git log. Read it as a graph, where branches split and who works on what, then play it back as a
            Story you can share.
          </p>
          {model && (
            <div {...rise(160)} className={`mt-6 flex flex-wrap items-center gap-2 ${riseClass}`}>
              <button
                type="button"
                onClick={onPlayStory}
                className={`press inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold shadow-[0_6px_20px_color-mix(in_srgb,var(--color-story-b)_30%,transparent)] ${STORY_FILL}`}
              >
                <PixelSparkle />
                Play the Story
              </button>
              <Button variant="ghost" className="min-h-10 px-3" onClick={() => onOpenGraph()}>
                Open the graph →
              </Button>
              <span className="basis-full text-xs text-muted">
                Showing <span className="font-mono text-soft">{model.name}</span>. Load your own below.
              </span>
            </div>
          )}
        </div>

        <section {...rise(240)} aria-label="Load a repository" className={`rounded-xl border border-line bg-panel p-4 sm:p-5 ${riseClass}`}>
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
            <Segmented options={PREVIEWS} value={preview} onChange={setPreview} label="Preview" className="ml-auto" />
          </div>
          {preview === 'graph' ? (
            <>
              <div className="land-swap relative overflow-hidden rounded-xl border border-line bg-panel">
                <CommitGraph model={model} compact={PREVIEW_ROWS} onSelect={(hash) => onOpenGraph(hash)} />
                {model.order.length > PREVIEW_ROWS && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-24 bg-gradient-to-t from-panel to-transparent" />
                )}
              </div>
              <p className="m-0 text-xs text-muted">Click any commit to open it in the graph.</p>
            </>
          ) : (
            <>
              <div className="land-swap rounded-xl border border-line bg-panel py-6">
                <CardPreview model={model} onPlay={onPlayStory} />
              </div>
              <p className="m-0 text-xs text-muted">The card a Story ends on, in one of its layouts. Click it to play the Story.</p>
            </>
          )}
        </section>
      )}

      {model && (
        <section aria-labelledby="samplesTitle" className="order-2 min-w-0 lg:order-none">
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
