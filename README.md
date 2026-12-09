# Repostory

**Visualize your Git repository’s history: a commit graph, branch comparison, contributor insights and a Story to share.**

Repostory is a web app that turns any Git repository into a graph and a shareable "Wrapped"-style Story.

🔗 **Live:** https://gitlarp-repostory.vercel.app

- Paste a public GitHub link, or run one `git log` command for private repos (Mac, Windows and Linux).
- **Graph:** see where branches split and merge, and who works on what.
- **Compare:** two branches side by side, with where they split and what's only on each.
- **Story:** a tap-through recap with your biggest day, longest streak, top contributors, most-changed files and
  languages. It ends with a card you can save or share.

![Repostory: discover the story behind your repository. Three Story slides fanned out over the commit graph](docs/hero.png)


Built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS v4** on Vercel, with Neon Postgres for shared Stories.

## What it does

| Tab | What it does |
| --- | --- |
| **Load** | The landing, input first: one question, one box for a public repository's link, and three real Story slides from the demo fanned out beside it. No tabs until a repository is in, so the first history you explore is your own. A load opens its Story straight away. **Try a demo** under the box (or a tap on the cards) plays `acme-storefront` right over the landing, and closing it comes back there: a demo never takes over the Story tab; **Private repository?** opens the `git log` command and a drop area for the file it writes (pasting the log works too). Pressing **Play its story** with nothing to load says what's missing. |
| **Graph** | The commit graph with branch lanes: branch and tag rail, search, branch filter, longest path, and a commit inspector. `j` / `k` (or arrows) move the selection, `Esc` clears it. |
| **Compare** | Two branch cards (each with how many commits only it has, who and when) and a swap button. **Side by side** puts the commits only in A and only in B in two columns on one timeline, grouped by day, over a "Split here" card with the merge-base and the merge / rebase commands. **Graph** shows the same comparison on the commit graph. On phones the two sides take turns. |
| **Team** | Commits per person, a weekday × hour heatmap, days with commits and the longest streak, hotspot files and single owners, merge flow between branches. |
| **Story** | Full-screen slides to flex your work: commits, the contribution calendar, greenest month, longest streak, when the team works, a coder card, biggest day, top contributors (or **Solo Act** for one person), most-changed files, languages and the most-used word. Ends on **Your card**: pick a layout (Poster, Tiles, Headline) and a color (Night, Pink, Lime, Blue, Paper), then save it as a 1080×1920 image or share a link (`/w/<slug>`) with its own preview card. The player opens out of the cover card and closes back into it. |

The Story's calendar keeps one square per day at any length:

| History | Calendar |
| --- | --- |
| Up to 5 weeks | A calendar page: weekdays across, one row per week, the date in each day |
| Up to a year | One strip across the card |
| 1–3 years | The same strip at the one-year size, sliding sideways to today |
| Over 3 years | One row per year, sliding from the first year down to today |

Viewers can scroll a moving calendar themselves; the Story pauses while they do. The Streak slide opens on the streak.

A slide is left out when the history has too little for it, so a small repository gets a shorter Story rather than
"your best month: 2 commits":

| Slide | Shown when |
| --- | --- |
| Best month | A month has 10 or more commits |
| Streak | 2 or more days in a row with commits |
| Biggest day | A day has 3 or more commits |
| Files | 3 or more files changed (needs file stats) |
| Languages | Files with a known language (needs file stats) |
| Word | A first word appears in 3 or more commit messages |

Intro, Commits and Your card are always there. The one-person `dotfiles` sample plays 9 slides; `acme-storefront`
plays all 13.

**People in this Story** (on the Story tab) picks who the Story is about: × leaves someone out, a click on a name keeps
only them. The slides, the poster and the share link follow, so a Story about your own work carries no one else's name.
The other tabs keep the whole history.

## Get a history in

**From GitHub:** paste `github.com/owner/name` (any page of the repository, or a clone URL) on the Load tab. It loads
the default branch's newest 2,000 commits plus every branch, with tags and `.mailmap` names. File stats need your git
log file (see [Limits](#limits)).

**From your machine:** for private repositories and file stats. Open a terminal in the repository (the VS Code
terminal works) and run:

```bash
git log --all --pretty=format:"@@%H|%P|%aN|%aI|%D|%s" --name-only --output=repostory-log.txt
```

The same line works on macOS, Linux and Windows (PowerShell, cmd or Git Bash). It saves `repostory-log.txt` in that
folder; drop it on the Load tab's drop area, or click the area to choose it. `--output` makes git write the file itself, so nothing
passes through the clipboard, and it avoids the UTF-16 file that older PowerShell's `>` writes. Pasting the output
into the text box still works.

`%aN` applies the repository's [`.mailmap`](https://git-scm.com/docs/gitmailmap), so one person committing under two
names (say, different git settings on two machines) counts once. Check with `git shortlog -sne --all`.

Histories of any size work: 50,000 commits load in about 0.3 s. For 100,000+ commits, add `-n 50000` to the command
to keep the newest.

## Privacy

- A pasted or dropped log is read in the browser and never uploaded. Small logs (under ~4 MB) are kept in the browser's storage so
  a reload brings the repository back.
- A GitHub link is read by Repostory's server with its own token. Author emails are used there only to apply
  `.mailmap` and are never sent to the browser.
- A Story is stored only when someone presses **Share link**, and the share step lists exactly what goes up: the
  repository name, the names of up to 5 top contributors and of up to 6 people from the biggest day, up to 5 file paths,
  the most common first word of commit messages, the busiest branch flow, and counts, dates and times (such as the
  biggest day's first and last commit). Never the log, author emails, commit messages or the rest of the files. Leaving
  people out under **People in this Story** keeps their names out of the poster and the link.
- Share links expire after a year. Whoever made one can delete it from its page in the same browser.
- Visits are counted with Vercel Web Analytics: page views, referrers and rough location, without cookies. Nothing
  from a loaded repository is sent to it.
- Product moments are counted as daily totals in Repostory's own database: a repository loaded (sample, pasted log or
  GitHub link), a Story finished, a link shared. Only the event's name and the day are stored.

## How it works

The app renders in the browser (`src/app/ClientApp.tsx` loads it without server rendering). Everything starts from one
text format, the output of the git log command above: `buildModel` in `src/lib/git.ts` parses it into a commit graph,
and every tab computes its numbers from that model. GitHub links reuse the same path: `/api/github` writes a repository
in that format, so nothing downstream knows the difference.

**State** is plain React: the loaded repository, tab and selection live in `App`, each tab derives what it needs, and
the Story player shares pause state through a small context. No store or data-fetching library; one is worth adding
when signed-in GitHub loading brings many requests at once.

**Big histories.** The Graph and Compare tabs draw only the rows on screen plus a 15-row margin, and the lane lines
crossing them, so 50,000 commits scroll like 50. Histories of 200 commits or fewer draw every row.

| Production build | 50,000 commits | 100,000 commits |
| --- | --- | --- |
| Load to graph (once) | 0.26 s | 0.5–0.7 s |
| Scroll, search | no freezes | no freezes |
| Open Compare | 0.05 s | 0.07 s |

**GitHub links** (`src/lib/github.ts`). GraphQL, with the default branch's first page in the same request as the refs.
GitHub's history cursor reads `<tip commit> <index>`, so once the first page confirms that shape, the other pages are
requested in one wave (any other shape falls back to page by page). Other branches are read back to where they join
loaded history; merged ones cost nothing. Answers are cached by Vercel's CDN for 10 minutes per repository. First loads
take about 1 s for small repositories, 3 s for mid-size ones, 7–15 s for the largest (GitHub's speed).

**Share links** (`src/db/`).

- `POST /api/shares` checks the Story against a strict zod schema (`snapshot.ts`): every name and path has a length limit,
  and words Repostory writes itself (persona, weekday, month) must be one of its own. Unknown fields are dropped.
- The calendar is stored as one count per day, so a 30-year history is a few KB. The shared page rebuilds the grid with
  the same `calendarFrom` the Story tab uses.
- The delete key is shown once, kept in the creator's browser, and stored only as a hash. It is sent as
  `Authorization: Bearer <key>` to `DELETE /api/shares/<slug>`.
- Links expire after 365 days and read as not found from then on. `/api/cron/cleanup-shares` deletes them daily at
  04:00 UTC.
- At most 300 links a rolling hour across everyone, on top of the firewall rule.
- `/w/<slug>` and its preview card (`next/og`, Mona Sans from `src/assets/og-fonts`) are cached for 5 minutes and purged
  when a link is deleted.
- When the Story's shape changes, bump `SNAPSHOT_VERSION` and teach `getShare` to read older rows.


## Sample repositories

All fictional, generated in the browser from a fixed seed (`src/lib/samples.ts`), so they look the same on every load.
They go through the same parser as real `git log` output. The landing offers only the demo; the others stay in
`samples.ts`.

| Sample | What it shows |
| --- | --- |
| `acme-storefront` (the landing's demo) | ~470 commits, 8 people in 7 timezones, pull requests into `main`, release tags, a stale branch |
| `legacy-billing` | git-flow: `develop`, release branches merged both ways, abandoned branches, an orphan `gh-pages` |
| `sample-android-app` | 22 hand-written commits through a `staging` branch, about 4 weeks (the calendar page) |
| `dotfiles` | one person, one straight line |

## Theming

The theme follows the OS setting; the header button cycles **System → Light → Dark** and saves the pick in
`localStorage` (`repograph.theme`: the app's earlier name, kept so saved choices survive). `theme.css` defines dark
values in `@theme static` and overrides them for light. Graph and author colors in `lib/theme.ts` use the same CSS
variables, and an inline script in `src/app/layout.tsx` applies a saved choice before first paint. Fonts are GitHub's
Mona Sans and Monaspace Neon (OFL), bundled through fontsource.

## Motion

Motion is kept for moments that are rare or explain a change: the landing's opening (the headline a word at a time,
a commit line climbing under "repository", the demo's three slides dealt out of one stack, once per visit), the Story
tab's highlight, Compare's swap, and the Story player opening from its cover card. Tab switches and keyboard actions don't animate. With the OS
"reduce motion" setting on, movement becomes simple fades. Everyday controls (tabs, switches, presses) settle within
300 ms; the curves are the strong ease-out and ease-in-out in `theme.css`.

## Limits

- GitHub links: public repositories only, no file stats (hotspots, Files slide), newest 2,000 commits on the default
  branch plus up to 1,000 from other branches. Your git log file has none of these limits.
- All GitHub loading shares one token's 5,000 requests an hour (about 150 uncached large repositories); the CDN cache
  covers repeats.
- Vercel's Hobby plan is for non-commercial use.

## Roadmap

- **Sign in with GitHub:** private repositories, and file stats for links, each person on their own GitHub limit.
- **Before a public launch:** a privacy note with a takedown contact.
- Opening a local folder directly.

## Graph theory notes

Edges point from child to parent, the way Git stores them:

- **Out-degree** = number of parents. Two or more means a merge commit.
- **In-degree** = number of children. Two or more means a branch point.
- **Tips** are sources (in-degree 0); **roots** are sinks (out-degree 0).
- **Merge-base** = lowest common ancestor of two commits.
- **Longest path** is found in linear time with dynamic programming over a topological order.

## Support

Questions, bug reports and feature ideas go in [GitHub Issues](https://github.com/EternalL1/Repostory/issues).

## Contributing

Bug reports and ideas are welcome as issues. For a pull request, open an issue first for anything bigger than a small
fix, so we can agree on the approach. `main` is protected: work on a branch, open a pull request, and it merges once CI
(typecheck, tests, build) passes and the Vercel preview looks right. Keep changes focused, and add tests for new logic in
`src/lib/`.

## License

[GPL-3.0](LICENSE). You can use, change and share Repostory; if you distribute a changed version, it must be under the
GPL too, with its source available.
