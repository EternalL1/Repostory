'use client'

import { useEffect, useState } from 'react'
import Header from './Header'
import { buildModel, defaultComparison } from '../lib/git'
import { count } from '../lib/kpi'
import { SAMPLES } from '../lib/samples'
import ComparePage from '../tabs/ComparePage'
import GraphPage from '../tabs/GraphPage'
import LoadPage from '../tabs/LoadPage'
import StoryPage from '../tabs/StoryPage'
import TeamPage from '../tabs/TeamPage'

// keys keep the app's earlier name on purpose: renaming them would wipe every visitor's saved repo and theme
const STORAGE_KEY = 'repograph.lastRepo'
const DEMO_SAMPLE = 'storefront' // the fallback for an unknown saved sample (a sample saved before the demo played in place)
const SAVE_LIMIT = 4_000_000 // characters; about 20,000 commits

const sampleModel = (id) => {
  const s = SAMPLES.find((x) => x.id === id) || SAMPLES.find((x) => x.id === DEMO_SAMPLE)
  return buildModel(s.text(), s.name)
}

// a loaded history plus where it came from: { source: 'github', truncated } for a GitHub link, nothing for a paste
const withMeta = (model, meta = {}) => Object.assign(model, { source: meta.source ?? 'log', truncated: !!meta.truncated })

function savedModel() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved?.text) return withMeta(buildModel(saved.text, saved.name), saved)
    if (saved?.sample) return sampleModel(saved.sample)
  } catch {
    /* fall back to the default sample */
  }
  // a first visit starts on the landing with nothing loaded: the first history you explore is your own
  return null
}

/** The whole Repostory app: tabs, the loaded repository, and every page. */
export default function App() {
  // the server renders the landing with nothing loaded; the saved repository comes back once the page is running.
  // Every visit opens on the landing, so nothing on screen changes when it does
  const [model, setModel] = useState(null)
  const [tab, setTab] = useState('load')
  const [selected, setSelected] = useState(null)
  const [comparison, setComparison] = useState({})
  const [error, setError] = useState('')
  // a fresh load opens the Story player straight away; switching tabs later doesn't replay it
  const [autoPlay, setAutoPlay] = useState(false)

  useEffect(() => {
    const saved = savedModel()
    if (!saved) return
    setModel(saved)
    setComparison(defaultComparison(saved))
  }, [])

  // each tab starts at its top, not wherever the previous tab was scrolled to
  useEffect(() => {
    window.scrollTo(0, 0)
    if (tab !== 'story') setAutoPlay(false)
  }, [tab])

  const applyModel = (next) => {
    setModel(next)
    setSelected(null)
    setComparison(defaultComparison(next))
    setError('')
    setTab('story')
    setAutoPlay(true)
  }

  const loadText = (text, name, meta = {}) => {
    try {
      const next = withMeta(buildModel(text, name), meta)
      try {
        // browsers keep about 5 MB per site: a bigger log can't be saved, so don't spend time trying
        if (text.length < SAVE_LIMIT) localStorage.setItem(STORAGE_KEY, JSON.stringify({ text, name, source: next.source, truncated: next.truncated }))
        else localStorage.removeItem(STORAGE_KEY)
      } catch {
        /* storage full or unavailable: still works for this session */
      }
      applyModel(next)
      count(next.source === 'github' ? 'load_github' : 'load_paste')
    } catch (e) {
      setError(e.message)
    }
  }

  const setCompareSide = (side, hash) => {
    setComparison((c) => ({ ...c, [side]: hash }))
    setTab('compare')
  }

  return (
    <div className="min-h-screen bg-ink font-sans text-sm leading-normal text-fg">
      <Header tab={tab} onTab={setTab} model={model} />
      {tab === 'load' && (
        <LoadPage error={error} onLoad={loadText} onWatchDemo={() => count('load_sample') /* it plays over the landing itself */} />
      )}
      {tab === 'graph' && <GraphPage model={model} selected={selected} onSelect={setSelected} onSetCompare={setCompareSide} />}
      {tab === 'compare' && <ComparePage model={model} comparison={comparison} onChange={setComparison} />}
      {tab === 'team' && <TeamPage model={model} />}
      {tab === 'story' && <StoryPage model={model} autoPlay={autoPlay} />}
    </div>
  )
}
