<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# How we work on Installo

Installo is an MVP. The process is small on purpose: one branch per piece of
work, one check before every push, a pull request that is merged when CI is
green. `main` deploys to testers on every push (DigitalOcean App Platform), so
nothing reaches `main` except through a green pull request.

## The loop

1. **Branch from the latest `main`**: `git fetch origin main && git checkout -b <branch> origin/main`.
   One branch per slice of work (one screen, one fix, one feature).
2. **Commit as save points and push each one.** A container restart loses what is not pushed.
   Message: `<area>: <what changed, in the imperative>`, then a line on why when it is not obvious.
   `projekti: filter by status` is good; `fix`, `wip`, `updates` are not.
3. **Before opening the PR, bring in `main` again** (`git fetch origin main && git merge origin/main`)
   and run `npm run precheck` once. It runs lint, type check, unit tests, the migration check and the
   build. A failure is fixed, never skipped: do not disable, skip or loosen a test or a check.
4. **Open a pull request into `main`** and fill in the template: what changed, what was run,
   what it touches, and "Needs Ivan".
5. **Merge when CI is green** and "Needs Ivan" says nothing (Ivan, 12 Dec: Claude merges green PRs).
   Use a merge commit. If "Needs Ivan" lists anything, ask Ivan first and merge only after his yes.
   After the merge, start the next piece of work on a fresh branch from `main`.

Never push to `main` directly, and never force-push it.

## Working in parallel

Several Claude workers can build at the same time. Each has its own clone, so conflicts only appear
when branches meet in `main`. Keep them rare:

- **Each piece of work names what it touches** (screens, folders) in its brief and PR. Two workers do
  not work on the same screen or area at the same time.
- **Shared files have one owner at a time**: `src/db/schema.ts` and `drizzle/`, `messages/hr.json` and
  `messages/en.json`, `src/server/actions.ts`, `src/server/session.ts`, `src/components/ui/`. If your
  work needs one that another open PR also changes, wait for that PR to merge, then merge `main` in.
- **Migrations**: Drizzle numbers them (`0003_...`). If another migration merged first, delete yours
  (the `.sql`, its snapshot and its journal entry), merge `main`, and run `npm run db:generate` again.
  `npm run db:check` fails when the schema and the migrations disagree.
- **Translations**: add keys, do not reorder or reformat the files, so two PRs merge cleanly.
- **Small PRs, merged quickly.** A branch that lives for days collects conflicts.

## Needs Ivan

Inside a feature, write freely. These need Ivan's yes before the PR merges; list them under
"Needs Ivan" in the PR:

- a new database table, or dropping or renaming a column
- a new npm dependency
- a new outside service or API key (AI provider, mail, storage, payments)
- a change to sign-in, sessions or who can see what
- a change to deployment (`Dockerfile`, `.do/`, `DEPLOY.md`) or to this process (`AGENTS.md`, `.github/`)

## Rules

- **A bug fix adds a test** that fails without the fix.
- **No secrets** in code, commits, PRs or logs. A new environment variable goes into `.env.example`
  in the same change.
- **No hard-coded country, currency, VAT rate or time zone** in app logic: Installo will go beyond
  Croatia. Read them from the company's settings and the per-country config (`src/domain/tax.ts`,
  `COUNTRIES`); add a country there, not a constant elsewhere. Tests and seed data may use them.
- **English everywhere** (code, comments, docs, commits, PRs) except user-facing text, which lives in
  `messages/hr.json` (Croatian) and `messages/en.json` (English).
- **No model identifiers** in commits, PRs, comments or docs.
- **Every AI-filled step can also be done by hand**, and AI output is shown for confirming or editing
  before it is used. Never AI-only.

## When something fails

Get the real output before changing anything. "Flaky" is not a diagnosis: find the cause, or say in
the PR what you saw.
