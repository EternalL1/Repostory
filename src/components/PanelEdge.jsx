import { useEffect, useRef, useState } from 'react'

const SNAP = 48 // px past the minimum width that a drag has to go before the panel folds away
const STEP = 16 // px an arrow key moves the edge; Shift moves four times as far
const MIN_MIDDLE = 400 // the graph between the panels never gets narrower than this

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

/**
 * A side panel's width and whether it's open, remembered on this device. `dragging` is shared with the layout so
 * it can drop its width transition while the edge follows the pointer.
 */
export function usePanel(id, { width, min, max }) {
  const key = `repograph.panel.${id}` // the app's earlier name, like its other saved settings
  const [state, setState] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (saved) return { width: clamp(saved.width, min, max), open: saved.open !== false }
    } catch {
      /* nothing saved, or storage unavailable */
    }
    return { width, open: true }
  })
  const [dragging, setDragging] = useState(false)

  // saved once the edge settles, not on every pointer move
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(state))
      } catch {
        /* storage full or unavailable: lasts for this visit */
      }
    }, 250)
    return () => clearTimeout(t)
  }, [key, state])

  return {
    ...state,
    min,
    max,
    dragging,
    setDragging,
    setWidth: (w) => setState({ width: w, open: true }),
    setOpen: (open) => setState((s) => ({ ...s, open })),
    // folding by dragging passes through the minimum on the way: it comes back at the width it had before the drag
    fold: (width) => setState({ width, open: false }),
  }
}

/**
 * The draggable edge between a side panel and the graph, laid over the layout (which must be positioned). Drag it to
 * resize; past the minimum the panel folds away. Double-click, or Enter, folds it or brings it back; arrow keys
 * resize. PanelToggle, in the toolbar, does the same with a click.
 */
export default function PanelEdge({ side, panel, label, controls, otherWidth }) {
  const left = side === 'left'
  const edge = useRef(null)
  const x = panel.open ? panel.width : 0
  const room = () => (edge.current?.parentElement.clientWidth ?? Infinity) - otherWidth - MIN_MIDDLE
  const most = () => Math.max(panel.min, Math.min(panel.max, room()))

  const onPointerDown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX
    const startW = x
    const limit = most()
    panel.setDragging(true)
    // the resize cursor and no text selection everywhere while dragging, even where the pointer runs ahead
    const root = document.documentElement
    root.style.cursor = 'col-resize'
    root.style.userSelect = 'none'
    const move = (ev) => {
      const w = startW + (ev.clientX - startX) * (left ? 1 : -1)
      if (w < panel.min - SNAP) panel.fold(startW || panel.width)
      else panel.setWidth(clamp(w, panel.min, limit))
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      root.style.cursor = ''
      root.style.userSelect = ''
      panel.setDragging(false)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      return panel.setOpen(!panel.open)
    }
    const grow = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!grow) return
    e.preventDefault()
    const by = (left ? grow : -grow) * (e.shiftKey ? STEP * 4 : STEP)
    if (!panel.open) return by > 0 && panel.setWidth(panel.min)
    // shrinking at the minimum folds it, like dragging past it
    if (by < 0 && panel.width <= panel.min) return panel.setOpen(false)
    panel.setWidth(clamp(panel.width + by, panel.min, most()))
  }

  const at = left ? { left: x } : { right: x }
  return (
    <div
      ref={edge}
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label}`}
      aria-controls={controls}
      aria-valuenow={x}
      aria-valuemin={0}
      aria-valuemax={panel.max}
      tabIndex={0}
      title="Drag to resize · double-click to hide"
      onPointerDown={onPointerDown}
      onDoubleClick={() => panel.setOpen(!panel.open)}
      onKeyDown={onKeyDown}
      data-dragging={panel.dragging || undefined}
      className={`group absolute inset-y-0 z-10 hidden w-2 cursor-col-resize touch-none outline-none lg:block ${left ? '-translate-x-1/2' : 'translate-x-1/2'} ${
        panel.dragging ? '' : 'transition-[left,right] duration-200 ease-out-strong'
      }`}
      style={at}
    >
      {/* the line lights up on hover, while dragging and on keyboard focus */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-accent opacity-0 transition-opacity duration-150 group-hover:opacity-60 group-focus-visible:opacity-100 group-data-dragging:opacity-100"
      />
    </div>
  )
}

/** A sidebar button that folds its panel away or brings it back; shown on wide screens, where the panels can fold. */
export function PanelToggle({ side, panel, label, controls, className = '' }) {
  const left = side === 'left'
  return (
    <button
      type="button"
      onClick={() => panel.setOpen(!panel.open)}
      aria-expanded={panel.open}
      aria-controls={controls}
      aria-label={`${panel.open ? 'Hide' : 'Show'} ${label}`}
      title={`${panel.open ? 'Hide' : 'Show'} ${label}`}
      className={`press hidden size-8 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-fg lg:grid ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
        {/* the panel's side of the window, filled while it's open */}
        <path d={left ? 'M9 4.5v15' : 'M15 4.5v15'} />
        <rect
          x={left ? 3 : 15}
          y="4.5"
          width="6"
          height="15"
          rx="2.5"
          fill="currentColor"
          stroke="none"
          className={`transition-opacity duration-150 ${panel.open ? 'opacity-40' : 'opacity-0'}`}
        />
      </svg>
    </button>
  )
}
