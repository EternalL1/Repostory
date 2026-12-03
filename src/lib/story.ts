// Numbers for the Story: a tap-through recap of a repository, built from the same model as every other tab.
import { formatDate, type Model } from './git'
import { dayName, dayStats, teamStats } from './team'

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS_LONG = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
const DAY_MS = 86_400_000

// Words that open a commit subject but say nothing about the work
const SKIP_WORDS = new Set(['merge', 'revert', 'wip', 'the', 'a', 'an', 'and', 'to', 'of', 'in', 'on', 'for', 'with', 'is', 'it', 'this', 'that'])
// Conventional-commit types read as verbs
const TYPE_WORD: Record<string, string> = { feat: 'feat', fix: 'fix', chore: 'chore', docs: 'docs', refactor: 'refactor', test: 'test', style: 'style', perf: 'perf', build: 'build', ci: 'ci' }

/** The opening word of a subject ("Fix login" -> "fix", "feat(ui): add" -> "feat"), or '' for merges and noise. */
export function leadWord(subject: string): string {
  const s = subject.trim()
  if (/^merge\b/i.test(s)) return ''
  const conv = /^([a-z]+)(?:\([^)]*\))?!?:/i.exec(s)
  if (conv && TYPE_WORD[conv[1].toLowerCase()]) return conv[1].toLowerCase()
  const w = /^[[(]?([A-Za-z][A-Za-z'-]{1,20})/.exec(s)?.[1]?.toLowerCase()
  return w && !SKIP_WORDS.has(w) ? w : ''
}

/** A one-word read on when the commits land, from the hour that sees the most of them. */
export function persona(hour: number): { name: string; line: string } {
  if (hour >= 22 || hour < 5) return { name: 'Night Owl', line: 'The code comes out after dark.' }
  if (hour < 9) return { name: 'Early Bird', line: 'Shipped before the first stand-up.' }
  if (hour < 12) return { name: 'Morning Maker', line: 'Best work happens before lunch.' }
  if (hour < 17) return { name: 'Daytime Shipper', line: 'Right in the middle of the working day.' }
  return { name: 'Evening Hacker', line: 'One more commit before dinner.' }
}

// Programming languages by file extension. Prose, data and config (Markdown, JSON, YAML, lock files) are left out,
// as GitHub leaves them out of a repository's languages. The names are Repostory's own words in a share link.
const EXTENSIONS: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', swift: 'Swift',
  c: 'C', h: 'C', cpp: 'C++', cc: 'C++', cxx: 'C++', hpp: 'C++', hh: 'C++', cs: 'C#',
  rb: 'Ruby', php: 'PHP', dart: 'Dart', scala: 'Scala', ex: 'Elixir', exs: 'Elixir', hs: 'Haskell',
  lua: 'Lua', luau: 'Luau', zig: 'Zig', sh: 'Shell', bash: 'Shell', zsh: 'Shell', ps1: 'PowerShell',
  html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'CSS', sass: 'CSS', less: 'CSS',
  vue: 'Vue', svelte: 'Svelte', sql: 'SQL',
}
export const LANGUAGES = [...new Set(Object.values(EXTENSIONS))]

/** The language a file is written in, from its extension, or '' for prose, data, config and unknown files. */
export function languageOf(path: string): string {
  const name = path.split('/').pop() || ''
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return ''
  return EXTENSIONS[name.slice(dot + 1).toLowerCase()] || ''
}

/** File changes below this, and the languages are too thin to say anything (a docs repo, or a load without files). */
export const MIN_CODE_CHANGES = 10
/** Languages a Story names; the rest are folded into the last share. */
export const TOP_LANGUAGES = 5

/** The top languages by share of code file changes (each file changed in each commit counts once). */
function languagesOf(model: Model): { name: string; share: number }[] {
  const by = new Map<string, number>()
  let total = 0
  for (const c of model.order) {
    for (const f of c.files) {
      const lang = languageOf(f)
      if (!lang) continue
      by.set(lang, (by.get(lang) || 0) + 1)
      total++
    }
  }
  if (total < MIN_CODE_CHANGES) return []
  return [...by]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_LANGUAGES)
    .map(([name, n]) => ({ name, share: n / total }))
}

/**
 * A word for what kind of history this is, with the number behind it. Not a ranking: Repostory sees one repository,
 * so it can't say how it compares, only what it is. Worked out from fields every share has, old ones included.
 */
export function badge(s: Pick<StoryStats, 'commits' | 'spanDays' | 'lateNight' | 'weekendShare' | 'authors' | 'top' | 'perDay' | 'cal'>): { name: string; line: string } {
  const streak = s.cal?.streak.len ?? 0
  const active = s.cal?.activeDays ?? 0
  const lead = s.top[0]?.share ?? 1
  if (streak >= 30) return { name: 'Marathon', line: `${fmt(streak)} days in a row without a break.` }
  if (s.commits >= 20 && s.lateNight / s.commits >= 0.25) return { name: 'Night Shift', line: `${pct(s.lateNight / s.commits)}% of commits after 10 pm.` }
  if (s.commits >= 20 && s.weekendShare >= 0.35) return { name: 'Weekend Warrior', line: `${pct(s.weekendShare)}% of commits on weekends.` }
  if (s.authors >= 5 && lead < 0.5) return { name: 'Team Effort', line: `${fmt(s.authors)} people, and no one made half of it.` }
  if (s.perDay >= 5) return { name: 'Full Throttle', line: `${s.perDay.toFixed(1)} commits a day, on average.` }
  if (s.spanDays >= 730) return { name: 'Long Haul', line: `${Math.floor(s.spanDays / 365)} years and still going.` }
  if (s.spanDays >= 14 && active / s.spanDays >= 0.5) return { name: 'Steady Hand', line: `Commits on ${pct(active / s.spanDays)}% of all days.` }
  if (s.authors === 1) return { name: 'Solo Builder', line: `All ${fmt(s.commits)} commits, one person.` }
  return { name: 'Builders', line: `${fmt(s.commits)} commits from ${fmt(s.authors)} people.` }
}
const pct = (x: number) => (x > 0 && x < 0.01 ? '<1' : String(Math.round(x * 100)))

const pad2 = (n: number) => String(n).padStart(2, '0')
const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const dayTs = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export const shortDay = (t: number): string => {
  const d = new Date(t)
  return `${WD_SHORT[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** 0 = none, then 1–4 by quartile of the non-zero counts, so one huge day doesn't flatten the rest. */
function leveler(counts: number[]): (n: number) => number {
  const nz = counts.filter((n) => n > 0).sort((a, b) => a - b)
  if (!nz.length) return () => 0
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))]
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)]
  return (n: number) => (n <= 0 ? 0 : n <= q1 ? 1 : n <= q2 ? 2 : n <= q3 ? 3 : 4)
}

export type Streak = { len: number; from: number | null; to: number | null }
export type CalendarCell = { t: number; n: number; level: number; out: boolean }
export type MonthCell = { t: number; n: number; level: number; date: number }

/** Commits per calendar day (each author's own date), from the first day with a commit to the last. */
export type DailyCounts = { start: number; counts: number[] }

export function dailyCounts(model: Model): DailyCounts | null {
  const perDay = new Map<number, number>()
  for (const c of model.order) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(c.date || '')) continue
    const t = dayTs(c.date)
    perDay.set(t, (perDay.get(t) || 0) + 1)
  }
  if (!perDay.size) return null
  let first = Infinity
  let last = -Infinity
  for (const t of perDay.keys()) {
    if (t < first) first = t
    if (t > last) last = t
  }
  const counts = Array.from({ length: Math.round((last - first) / DAY_MS) + 1 }, (_, i) => perDay.get(first + i * DAY_MS) || 0)
  return { start: first, counts }
}

/**
 * The contribution calendar, built from daily counts: weeks × weekdays (Sunday on top), the longest run of days with
 * commits, and the greenest month laid out as its own small calendar. A shared Story stores only the counts and
 * rebuilds this, so the two must stay the same function.
 */
export function calendarFrom(daily: DailyCounts | null) {
  if (!daily) return null
  const perDay = new Map<number, number>()
  daily.counts.forEach((n, i) => {
    if (n > 0) perDay.set(daily.start + i * DAY_MS, n)
  })
  const days = [...perDay.keys()].sort((a, b) => a - b)
  if (!days.length) return null
  const first = days[0]
  const last = days[days.length - 1]
  const level = leveler([...perDay.values()])

  const start = first - new Date(first).getUTCDay() * DAY_MS
  const end = last + (6 - new Date(last).getUTCDay()) * DAY_MS
  const weeks: CalendarCell[][] = []
  for (let t = start; t <= end; t += 7 * DAY_MS) {
    weeks.push(
      Array.from({ length: 7 }, (_, k) => {
        const day = t + k * DAY_MS
        const n = perDay.get(day) || 0
        return { t: day, n, level: level(n), out: day < first || day > last }
      }),
    )
  }

  let streak: Streak = { len: 0, from: null, to: null }
  let runStart = 0
  days.forEach((t, i) => {
    if (i === 0 || t - days[i - 1] !== DAY_MS) runStart = t
    const len = Math.round((t - runStart) / DAY_MS) + 1
    if (len > streak.len) streak = { len, from: runStart, to: t }
  })

  const perMonth = new Map<number, { key: number; commits: number; active: number }>()
  for (const [t, n] of perDay) {
    const d = new Date(t)
    const key = d.getUTCFullYear() * 12 + d.getUTCMonth()
    const m = perMonth.get(key) || { key, commits: 0, active: 0 }
    m.commits += n
    m.active++
    perMonth.set(key, m)
  }
  // most commits, then most active days, then the more recent month (what commit order used to decide)
  const top = [...perMonth.values()].sort((a, b) => b.commits - a.commits || b.active - a.active || b.key - a.key)[0]
  const y = Math.floor(top.key / 12)
  const mo = top.key % 12
  const monthFirst = Date.UTC(y, mo, 1)
  const length = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()
  const lead = new Date(monthFirst).getUTCDay()

  return {
    weeks,
    activeDays: days.length,
    spanDays: Math.round((last - first) / DAY_MS) + 1,
    streak,
    month: {
      name: MONTHS_LONG[mo],
      year: y,
      commits: top.commits,
      active: top.active,
      length,
      cells: [
        ...Array.from({ length: lead }, (): MonthCell | null => null),
        ...Array.from({ length }, (_, i): MonthCell => {
          const t = monthFirst + i * DAY_MS
          const n = perDay.get(t) || 0
          return { t, n, level: level(n), date: i + 1 }
        }),
      ],
    },
  }
}

/** The calendar for a loaded repository. */
export const calendar = (model: Model) => calendarFrom(dailyCounts(model))

/**
 * How the Calendar and Streak slides draw it: a month-style grid for a few weeks, the original strip up to a year,
 * then a scrolling strip, then year rows.
 */
export const ROWS_FROM_YEARS = 3
export const MONTH_GRID_WEEKS = 5
export type CalendarLayout = 'month' | 'fit' | 'strip' | 'rows'
export function calendarLayout(cal: { weeks: unknown[]; spanDays: number }): CalendarLayout {
  if (cal.weeks.length <= MONTH_GRID_WEEKS) return 'month'
  if (cal.weeks.length <= 53) return 'fit'
  return cal.spanDays > ROWS_FROM_YEARS * 366 ? 'rows' : 'strip'
}

/**
 * Short names for a list of file paths: the file name alone, with as much of its folder as it takes to tell apart
 * two files of the same name ("README.md" and "repostory/README.md").
 */
export function fileLabels(paths: string[]): string[] {
  const parts = paths.map((p) => p.split('/'))
  return parts.map((ps, i) => {
    for (let n = 1; n <= ps.length; n++) {
      const label = ps.slice(-n).join('/')
      if (!parts.some((other, j) => j !== i && other.slice(-n).join('/') === label)) return label
    }
    return paths[i]
  })
}

export const fmt = (n: number) => n.toLocaleString('en-US')

/** The 12-hour clock: "10 AM", "12 PM" (noon), "12 AM" (midnight), or with minutes "9:05 AM". */
export function clock12(hour: number, minute?: number): string {
  const h = hour % 12 || 12
  const half = hour < 12 ? 'AM' : 'PM'
  return minute === undefined ? `${h} ${half}` : `${h}:${String(minute).padStart(2, '0')} ${half}`
}
/** clock12 for a stored "HH:MM" (each author's own clock). */
export const clock12Of = (hhmm: string) => clock12(+hhmm.slice(0, 2), +hhmm.slice(3, 5))

/** A Story about one person (the repo has one author, or everyone else was left out) speaks to them: "You shipped". */
export const isSolo = (s: Pick<StoryStats, 'authors'>) => s.authors === 1

/** The Summary's labels, worded for a team or for one person (the slide and its saved image share them). */
export const summaryLabels = (s: Pick<StoryStats, 'authors'>) => ({ people: isSolo(s) ? 'Made by' : 'Top contributors' })

/** People named on the biggest day, most commits first; `crew` counts everyone. */
export const BUSIEST_PEOPLE = 6

/** Every person's name a share link stores (top contributors, then anyone else from the biggest day), for the share step to list. */
export const namesInShare = (s: Pick<StoryStats, 'top' | 'busiest'>) => [...new Set([...s.top.map((t) => t.name), ...(s.busiest?.people ?? []).map((p) => p.name)])]

/**
 * The biggest day: its date and count, and (since shares can be older than these) who committed that day and how
 * much, and its first and last commit times on each author's own clock.
 */
export type Busiest = {
  label: string
  count: number
  first?: string
  last?: string
  crew?: number
  people?: { name: string; commits: number }[]
}

function busiestDay(model: Model, day: number, count: number): Busiest {
  const iso = new Date(day).toISOString().slice(0, 10)
  const by = new Map<string, number>()
  const times: string[] = []
  for (const c of model.order) {
    if (!c.date?.startsWith(iso)) continue
    by.set(c.author, (by.get(c.author) || 0) + 1)
    const t = c.date.slice(11, 16)
    if (/^\d{2}:\d{2}$/.test(t)) times.push(t)
  }
  times.sort()
  const people = [...by].map(([name, commits]) => ({ name, commits })).sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name))
  return {
    label: dayName(day),
    count,
    ...(times.length && { first: times[0], last: times.at(-1) }),
    crew: people.length,
    people: people.slice(0, BUSIEST_PEOPLE),
  }
}

/** Everything the Story's slides show, in one object. */
export function storyStats(model: Model) {
  const team = teamStats(model)
  const days = dayStats(model)
  const commits = model.order.length
  const daily = dailyCounts(model)

  const hours: number[] = Array(24).fill(0)
  const weekdays: number[] = Array(7).fill(0)
  for (const t of team.times) {
    hours[t.hour]++
    weekdays[t.day]++
  }
  const peakHour = hours.indexOf(Math.max(...hours))
  const peakWeekday = weekdays.indexOf(Math.max(...weekdays))
  const weekend = weekdays[0] + weekdays[6]

  // per month of the year, for the whole repo and per author
  const monthsOf = new Map<string, number[]>()
  const repoMonths: number[] = Array(12).fill(0)
  const words = new Map<string, number>()
  for (const c of model.order) {
    const m = /^\d{4}-(\d{2})/.exec(c.date || '')
    if (m) {
      const i = +m[1] - 1
      repoMonths[i]++
      const arr = monthsOf.get(c.author) || Array(12).fill(0)
      arr[i]++
      monthsOf.set(c.author, arr)
    }
    const w = leadWord(c.subject)
    if (w) words.set(w, (words.get(w) || 0) + 1)
  }
  const peakOf = (arr: number[]) => arr.indexOf(Math.max(...arr))

  const top = team.authors.slice(0, 5).map((a) => {
    const months = monthsOf.get(a.name) || Array(12).fill(0)
    return { ...a, share: commits ? a.commits / commits : 0, months, peakMonth: peakOf(months) }
  })

  const first = model.firstDate
  const last = model.lastDate
  const spanDays = first && last ? Math.max(1, Math.round((Date.parse(last.slice(0, 10)) - Date.parse(first.slice(0, 10))) / DAY_MS) + 1) : 1
  const sameYear = first?.slice(0, 4) === last?.slice(0, 4)
  const range = first && last ? `${formatDate(first, { year: !sameYear })} – ${formatDate(last, { year: true })}` : ''
  const year = last ? last.slice(0, 4) : ''

  const topWord = [...words.entries()].sort((a, b) => b[1] - a[1])[0] || null
  const hp = persona(peakHour)

  return {
    name: model.name,
    year,
    range,
    spanDays,
    commits,
    perDay: commits / spanDays,
    activeDays: days.activeDays,
    streak: days.streak,
    busiest: days.busiest ? busiestDay(model, days.busiest.day, days.busiest.count) : (null as Busiest | null),
    hours,
    peakHour,
    peakHourLabel: `${pad2(peakHour)}:00`,
    peakWeekday: WEEKDAYS_LONG[peakWeekday],
    weekendShare: commits ? weekend / commits : 0,
    lateNight: team.lateNight,
    persona: hp,
    authors: team.authors.length,
    top,
    repoMonths,
    peakMonth: MONTHS_LONG[peakOf(repoMonths)],
    files: team.fileCount,
    hotspots: team.hotspots.slice(0, 5).map((f) => ({ path: f.path, changes: f.changes, authors: f.authors.length })),
    topWord: topWord ? { word: topWord[0], count: topWord[1] } : null,
    languages: languagesOf(model),
    merges: model.stats.merges,
    branches: model.branches.length,
    tags: model.tags.length,
    flow: team.flows.length ? team.flows[0] : null,
    daily,
    cal: calendarFrom(daily),
  }
}

/** What a Story is drawn from, and what a shared link stores. */
export type StoryStats = ReturnType<typeof storyStats>

/** What a share link stores: the Story without the expanded calendar, which is rebuilt from `daily` on the way out. */
export type StorySnapshot = Omit<StoryStats, 'cal'>
export function toSnapshot(stats: StoryStats): StorySnapshot {
  const { cal: _cal, ...rest } = stats
  return rest
}
export const fromSnapshot = (snap: StorySnapshot): StoryStats => ({ ...snap, cal: calendarFrom(snap.daily) })
