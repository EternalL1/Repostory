import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import CommitGraph from '../components/CommitGraph'
import { Dot, fieldClass, Highlight, Segmented } from '../components/ui'
import { commitMatches, compareCommits, compareTimeline, formatDate, labelFor, refOptions, shortHash, sideSummary } from '../lib/git'
import { COL } from '../lib/theme'

const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`
// a side can hold tens of thousands of commits on a big repo; the timeline lists the newest, the graph shows them all
const LIST_LIMIT = 300
const VIEWS = [
  { id: 'side', label: 'Side by side' },
  { id: 'graph', label: 'Graph' },
]
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)' // --ease-in-out-strong
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const clip = (name, n = 18) => (name.length > n ? `${name.slice(0, n - 1)}…` : name)
// the find bar's height: the sticky parts under it sit this much lower than the app header
const BELOW_FIND = 'top-[calc(var(--header-h,53px)+3rem)]'

function range(first, last) {
  if (!first) return ''
  const a = formatDate(first)
  const b = formatDate(last)
  return a === b ? a : `${a} – ${b}`
}

/** One side's card: its branch picker, then how far ahead it is, by whom and when. */
function SideCard({ id, label, color, value, options, onChange, summary, name }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-panel p-4">
      <span className="relative flex items-center">
        <label htmlFor={id} className="sr-only">{label}</label>
        <Dot color={color} className="pointer-events-none absolute left-3" />
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${fieldClass} min-h-10 w-full min-w-0 pl-7 font-mono text-xs`}
          style={{ borderColor: `color-mix(in srgb, ${color} 45%, transparent)` }}
        >
          {options.map((o) => (
            <option key={o.label} value={o.value}>{o.label}</option>
          ))}
        </select>
      </span>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="type-display text-3xl tabular-nums leading-none" style={{ color }}>
          {summary.count.toLocaleString('en-US')}
        </span>
        <span className="text-sm text-soft">{summary.count === 1 ? 'commit' : 'commits'} only here</span>
      </div>
      <p className="m-0 truncate text-xs text-muted">
        {summary.count ? (
          <>
            {plural(summary.people, 'person').replace('persons', 'people')} · {range(summary.first, summary.last)}
          </>
        ) : (
          <>
            Everything in <span className="font-mono">{name}</span> is on the other side too.
          </>
        )}
      </p>
    </div>
  )
}

/**
 * A commit in its side's column: hash in the side's color, subject, then who and at what time (their own clock).
 * While a search is on, its matches are marked and the rows without one fade.
 */
function Row({ commit, color, find, current, selected, onSelect }) {
  const q = find.trim().toLowerCase()
  const faded = q && !commitMatches(commit, q)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      // selected: a tint and a bar in the side's color, like the Graph tab's rows
      style={selected ? { boxShadow: `inset 3px 0 0 ${color}` } : undefined}
      className={`flex w-full min-w-0 cursor-pointer items-baseline gap-2.5 rounded-md px-2 py-1.5 text-left transition-[background-color,opacity] duration-150 ${
        selected ? 'bg-accent/[0.16]' : current ? 'bg-find/10' : 'hover:bg-fg/[0.04]'
      } ${faded ? 'opacity-35' : ''} ${current ? 'ring-1 ring-find-current/60' : ''}`}
    >
      <span className="flex-none font-mono text-xs" style={{ color }}>
        <Highlight text={shortHash(commit.hash)} query={q} prefix current={current} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm" title={commit.subject}>
        <Highlight text={commit.subject} query={q} current={current} />
      </span>
      <span className="flex-none truncate text-xs text-muted max-xl:hidden" style={{ maxWidth: '9rem' }}>
        <Highlight text={commit.author} query={q} current={current} />
      </span>
      <span className="flex-none font-mono text-xs tabular-nums text-muted">{commit.date?.slice(11, 16)}</span>
    </button>
  )
}

/**
 * Finds text in the comparison: every match is marked, Enter (or the arrows) steps to the next, Shift+Enter back,
 * Escape clears. Sticks under the app header while the results scroll.
 */
function FindBar({ value, onChange, count, at, onStep, note }) {
  const status = !value.trim() ? '' : count ? `${at + 1} of ${count.toLocaleString('en-US')}` : 'No matches'
  // Enter steps from the keyboard, so the match jumps into view; the arrow buttons glide it
  const step = (by, key = false) => count && onStep(by, key)
  const arrow = 'press grid size-8 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="sticky top-[var(--header-h,53px)] z-[3] flex h-12 items-center gap-2 bg-ink px-4 sm:px-8">
      <div className="relative min-w-0 max-w-[340px] flex-1">
        <label htmlFor="compareFind" className="sr-only">Find in the comparison</label>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          id="compareFind"
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              step(e.shiftKey ? -1 : 1, true)
            } else if (e.key === 'Escape') {
              if (value) onChange('')
              else e.currentTarget.blur()
            }
          }}
          placeholder="Find a commit, message or author"
          autoComplete="off"
          spellCheck={false}
          className={`${fieldClass} w-full bg-panel pl-8 ${value.trim() && !count ? 'border-danger' : ''}`}
        />
      </div>
      <span aria-live="polite" className={`whitespace-nowrap text-xs tabular-nums ${count || !value.trim() ? 'text-muted' : 'text-danger'}`}>
        {status}
      </span>
      {value.trim() && (
        <>
          <button type="button" onClick={() => step(-1)} disabled={!count} aria-label="Previous match" title="Previous match (Shift+Enter)" className={arrow}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
          <button type="button" onClick={() => step(1)} disabled={!count} aria-label="Next match" title="Next match (Enter)" className={`${arrow} -ml-1`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </>
      )}
      {note && value.trim() && <span className="truncate text-xs text-muted max-md:hidden">{note}</span>}
    </div>
  )
}

/** Where the two sides split, under both columns: the merge-base, and the two ways to bring them together. */
function SplitCard({ base, nameA, nameB, nB, relation }) {
  if (!base) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-soft">
        <p className="m-0 font-semibold text-fg">No shared history</p>
        <p className="m-0 mt-1 text-xs">These commits have no common ancestor, so there is no point where they split.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-4 sm:flex-row sm:items-start sm:gap-8">
      <div className="min-w-0 flex-1">
        <p className="type-eyebrow m-0 flex items-center gap-2 text-muted">
          <span className="size-2.5 flex-none rounded-full border-2 border-dashed" style={{ borderColor: COL.mergeBase }} />
          {relation === 'diverged' ? 'Split here' : 'Shared up to here'}
        </p>
        <p className="m-0 mt-2 flex min-w-0 items-baseline gap-2.5">
          <span className="flex-none font-mono text-sm" style={{ color: COL.mergeBase }}>{shortHash(base.hash)}</span>
          <span className="min-w-0 truncate text-sm">{base.subject}</span>
        </p>
        <p className="m-0 mt-1 text-xs text-muted">
          {base.author} · {formatDate(base.date, { year: true })}
        </p>
      </div>
      {relation === 'diverged' && (
        <div className="flex flex-col gap-2.5 text-xs text-soft sm:w-[300px]">
          <p className="m-0 text-sm font-semibold text-fg">To bring {nameA} into {nameB}</p>
          <div>
            <code className="font-mono text-xs text-fg">git merge {nameA}</code>
            <div className="mt-0.5">One merge commit with two parents.</div>
          </div>
          <div>
            <code className="font-mono text-xs text-fg">git rebase {nameA}</code>
            <div className="mt-0.5">Replays {plural(nB, 'commit')} on top of {nameA} for a straight line.</div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ComparePage({ model, comparison: pick, onChange }) {
  const options = useMemo(() => refOptions(model, [pick.a, pick.b]).map((o) => ({ value: o.hash, label: o.label })), [model, pick.a, pick.b])
  const result = useMemo(() => compareCommits(model, pick.a, pick.b), [model, pick.a, pick.b])
  const timeline = useMemo(() => compareTimeline(result, LIST_LIMIT), [result])
  const [view, setView] = useState('side')
  // on a phone the two columns take turns
  const [mobileSide, setMobileSide] = useState('a')

  const nameA = labelFor(model, pick.a)
  const nameB = labelFor(model, pick.b)
  const base = result.mergeBases[0] ? model.commits.get(result.mergeBases[0]) : null
  const sumA = useMemo(() => sideSummary(result.aOnly), [result])
  const sumB = useMemo(() => sideSummary(result.bOnly), [result])

  const A = <span className="font-mono" style={{ color: COL.a }}>{nameA}</span>
  const B = <span className="font-mono" style={{ color: COL.b }}>{nameB}</span>
  let headline
  if (result.relation === 'same') headline = 'Same commit'
  else if (result.relation === 'a-contains-b') headline = <>{B} can fast-forward to {A}</>
  else if (result.relation === 'b-contains-a') headline = <>{A} can fast-forward to {B}</>
  else if (base) headline = <>Diverged at <span className="font-mono" style={{ color: COL.mergeBase }}>{shortHash(base.hash)}</span></>
  else headline = 'No shared history'

  // swapping trades the columns' places: each slides in from where the other was, so the move is visible
  const columns = useRef(null)
  const swapped = useRef(false)
  const swap = () => {
    swapped.current = true
    onChange({ a: pick.b, b: pick.a })
  }
  useLayoutEffect(() => {
    if (!swapped.current) return
    swapped.current = false
    if (reducedMotion() || !columns.current) return
    for (const el of columns.current.querySelectorAll('[data-side]')) {
      const from = el.dataset.side === 'a' ? '24%' : '-24%'
      el.animate([{ transform: `translateX(${from})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: EASE_IN_OUT })
    }
  }, [pick.a, pick.b])

  // the results are a sheet over the pickers: scrolling down pulls it up until it covers them, and the pickers stay
  // put underneath (dimming as they go, where the browser can drive that from the scroll). The grabber does it in one go
  const top = useRef(null)
  const page = useRef(null)
  // how far the page scrolls before the sheet covers them: their height, less the sheet's 16px overlap (-mt-4)
  const coverAt = () => top.current.offsetHeight - 16
  useLayoutEffect(() => {
    const set = () => page.current?.style.setProperty('--cover', `${coverAt()}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(top.current)
    return () => ro.disconnect()
  }, [])
  const toggleCover = () => {
    const cover = coverAt()
    window.scrollTo({ top: window.scrollY < cover - 2 ? cover : 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  // find: the matches in the order they're shown (the timeline lists the newest; the graph holds every commit), and
  // which one is being looked at. Typing jumps to the first; stepping wraps around
  // the commit picked in either view, kept when switching between them; a second click or Escape lets it go
  const [selected, setSelected] = useState(null)
  const toggle = (hash) => setSelected((h) => (h === hash ? null : hash))
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const [find, setFind] = useState('')
  const [at, setAt] = useState(0)
  const [jump, setJump] = useState(null)
  const q = find.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!q) return []
    if (view === 'graph') return model.order.filter((c) => commitMatches(c, q)).map((c) => ({ hash: c.hash }))
    return timeline.days.flatMap((d) => d.rows).filter((r) => commitMatches(r.commit, q)).map((r) => ({ hash: r.commit.hash, side: r.side }))
  }, [q, view, model, timeline])
  const current = matches.length ? matches[Math.min(at, matches.length - 1)] : null
  // instant: the step came from typing or the keyboard, so the match jumps into view instead of gliding (keyboard
  // actions never animate, and a glide per keystroke would chase the typing)
  const goTo = (i, instant) => {
    const m = matches[i]
    if (!m) return
    setAt(i)
    // on a phone only one column shows: switch to the match's
    if (m.side) setMobileSide(m.side)
    setJump({ hash: m.hash, n: (jump?.n ?? 0) + 1, instant })
  }
  useEffect(() => {
    setAt(0)
    const first = matches[0]
    if (!first) return setJump(null)
    if (first.side) setMobileSide(first.side)
    setJump((j) => ({ hash: first.hash, n: (j?.n ?? 0) + 1, instant: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches])
  // the side-by-side rows bring the match to the middle (gliding only for a click); the graph does its own (focus)
  useEffect(() => {
    if (!jump || view === 'graph') return
    document.querySelector(`[data-hash="${jump.hash}"]`)?.scrollIntoView({ block: 'center', behavior: jump.instant || reducedMotion() ? 'auto' : 'smooth' })
  }, [jump, view])
  // the graph follows the match being looked at, else opens on the selected commit, else on the split point. The same
  // object until one of those changes; selecting in the graph itself doesn't move it
  const [opened, setOpened] = useState(null)
  useEffect(() => setOpened(selected), [view]) // eslint-disable-line react-hooks/exhaustive-deps
  const graphFocus = useMemo(
    () => (jump ? { hash: jump.hash, n: jump.n, instant: jump.instant } : opened ? { hash: opened } : base ? { hash: base.hash } : null),
    [jump, opened, base],
  )

  const same = result.relation === 'same'
  const sides = [
    { side: 'a', name: nameA, color: COL.a, count: sumA.count },
    { side: 'b', name: nameB, color: COL.b, count: sumB.count },
  ]

  return (
    <div ref={page}>
      {/* sticky only when it fits on screen: a taller one would hide its own bottom behind the sheet */}
      <div ref={top} className="compare-recede top-[var(--header-h,53px)] z-0 px-4 pt-5 pb-9 sm:px-8 [@media(min-height:640px)]:sticky">
        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <SideCard id="branchA" label="Branch A" color={COL.a} value={pick.a} options={options} onChange={(a) => onChange({ ...pick, a })} summary={sumA} name={nameA} />
          <button
            type="button"
            aria-label="Swap the two sides"
            title="Swap"
            onClick={swap}
            className="press grid size-9 cursor-pointer place-items-center justify-self-center rounded-full border border-line-strong bg-panel text-muted hover:border-line-hover hover:text-fg"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 7h13l-4-4M17 17H4l4 4" />
            </svg>
          </button>
          <SideCard id="branchB" label="Branch B" color={COL.b} value={pick.b} options={options} onChange={(b) => onChange({ ...pick, b })} summary={sumB} name={nameB} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <h1 className="type-display m-0 min-w-0 text-2xl leading-tight">{headline}</h1>
          <Segmented options={VIEWS} value={view} onChange={setView} label="View" className="ml-auto" />
        </div>
      </div>

      <div className="relative z-[1] -mt-4 min-h-[calc(100dvh-var(--header-h,53px))] rounded-t-2xl border-t border-line bg-ink shadow-[0_-12px_32px_rgba(0,0,0,0.22)]">
        <button
          type="button"
          onClick={toggleCover}
          aria-label="Cover or show the branch pickers"
          title="Cover or show the branch pickers"
          className="group mx-auto flex h-5 w-16 cursor-pointer items-center justify-center"
        >
          <span aria-hidden="true" className="h-1 w-9 rounded-full bg-line-strong transition-colors duration-150 group-hover:bg-line-hover" />
        </button>
        <FindBar
          value={find}
          onChange={setFind}
          count={matches.length}
          at={Math.min(at, Math.max(0, matches.length - 1))}
          onStep={(by, key) => goTo((Math.min(at, matches.length - 1) + by + matches.length) % matches.length, key)}
          note={view === 'side' && timeline.hidden > 0 ? `in the newest ${LIST_LIMIT}; the Graph view finds in all` : ''}
        />

        {view === 'graph' ? (
          <section key="graph" aria-label="Commit graph with comparison" className="land-swap flex min-w-0 flex-col bg-panel">
            <div className={`sticky ${BELOW_FIND} z-[2] flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-line bg-panel px-4 py-2 text-xs text-muted`}>
              <span className="flex items-center gap-1.5"><Dot color={COL.a} />only in A</span>
              <span className="flex items-center gap-1.5"><Dot color={COL.b} />only in B</span>
              <span className="flex items-center gap-1.5"><Dot color={COL.shared} />shared</span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full border-[1.5px] border-dashed border-merge-base" />
                <span title="Where the two branches split (Git calls it the merge-base)">split point</span>
              </span>
              <span>faded: reachable from neither</span>
            </div>
            {/* scrolls with the page, so the sheet always rises first; clipped sideways on wide screens so it stays windowed */}
            <div className="overflow-x-auto lg:overflow-x-clip">
              <CommitGraph
                model={model}
                mode="compare"
                comparison={result}
                selected={selected}
                onSelect={toggle}
                focus={graphFocus}
                find={find}
                findCurrent={current?.hash}
              />
            </div>
          </section>
        ) : (
          <div key={`${pick.a}:${pick.b}`} className="land-swap px-4 pb-10 sm:px-8">
            {same ? (
              <p className="m-0 py-10 text-center text-sm text-soft">
                Both sides point at <span className="font-mono">{shortHash(pick.a)}</span>: there is nothing to compare.
              </p>
            ) : (
              <>
                {/* phones show one column at a time. The page scrolls, so sticky parts sit under the app header */}
                <div className={`sticky ${BELOW_FIND} z-[2] bg-ink pt-1 pb-2 sm:hidden`}>
                  <Segmented
                    options={sides.map((x) => ({ id: x.side, label: `${clip(x.name, 14)} · ${x.count.toLocaleString('en-US')}` }))}
                    value={mobileSide}
                    onChange={setMobileSide}
                    label="Side"
                    className="flex w-full"
                  />
                </div>

                <div ref={columns} className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                  {/* column heads, sticky while the timeline scrolls */}
                  {sides.map((x) => (
                    <div key={x.side} data-side={x.side} className={`sticky ${BELOW_FIND} z-[1] items-center gap-2 border-b border-line bg-ink pt-1 pb-2 text-sm font-semibold max-sm:hidden sm:flex`}>
                      <Dot color={x.color} />
                      <span className="min-w-0 truncate">Only in <span className="font-mono">{x.name}</span></span>
                      <span className="ml-auto text-xs font-normal tabular-nums text-muted">{x.count.toLocaleString('en-US')}</span>
                    </div>
                  ))}
                  {sides.map((x) =>
                    x.count === 0 ? (
                      <p key={`empty-${x.side}`} data-side={x.side} className={`m-0 px-2 pt-3 text-xs text-muted sm:row-start-2 ${x.side === 'b' ? 'sm:col-start-2' : 'sm:col-start-1'} ${mobileSide === x.side ? '' : 'max-sm:hidden'}`}>
                        Nothing only here: everything in <span className="font-mono">{x.name}</span> is already in the other side.
                      </p>
                    ) : null,
                  )}

                  {timeline.days.map((d) => (
                    <div key={d.day} className="contents">
                      <p className={`col-span-full m-0 mt-4 mb-1 flex items-center gap-3 text-xs text-muted ${d.rows.some((r) => r.side === mobileSide) ? '' : 'max-sm:hidden'}`}>
                        {formatDate(d.day, { year: true }) || 'No date'}
                        <span className="h-px flex-1 bg-line" />
                      </p>
                      {d.rows.map(({ side, commit }) => (
                        <div
                          key={commit.hash}
                          data-side={side}
                          data-hash={commit.hash}
                          className={`min-w-0 ${side === 'a' ? 'sm:col-start-1' : 'sm:col-start-2'} ${mobileSide === side ? '' : 'max-sm:hidden'}`}
                        >
                          <Row
                            commit={commit}
                            color={side === 'a' ? COL.a : COL.b}
                            find={find}
                            current={current?.hash === commit.hash}
                            selected={selected === commit.hash}
                            onSelect={() => toggle(commit.hash)}
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                {timeline.hidden > 0 && (
                  <p className="m-0 mt-3 text-center text-xs text-muted">
                    and {timeline.hidden.toLocaleString('en-US')} older commits, all marked in the Graph view
                  </p>
                )}
                <div className="mt-6">
                  <SplitCard base={base} nameA={nameA} nameB={nameB} nB={sumB.count} relation={result.relation} />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
