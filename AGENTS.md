<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Branches

- `main` is production: every push deploys https://gitlarp-repostory.vercel.app. `staging` is the next release, deployed by Vercel at `repostory-git-staging-eternall1s-projects.vercel.app` with its own Neon database branch (`preview/staging`, so don't prune that one).
- New work goes on `feature/<name>`, cut from `staging`, and lands by PR into `staging` (`gh pr create --base staging`, then "Rebase and merge"). Each PR gets its own Vercel preview.
- Releasing: open a PR from `staging` into `main`, wait for CI, then `git push origin staging:main`. Don't use the merge button for this one: GitHub's rebase merge rewrites every commit, and then `staging` no longer matches `main`. A fast-forward push of a PR that has passed its checks is accepted, and GitHub marks the PR merged.
- Hotfixes: `hotfix/<name>` from `main`, PR into `main`, merge. Then bring `staging` back on top: `git rebase origin/main staging` and `git push --force-with-lease origin staging`. This is the only direct push to `staging`; protection lets the repository admin do it and nobody else.
- Both branches require the "Typecheck, test, build" check, an up-to-date branch and a linear history (no merge commits).
