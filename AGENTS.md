# AI AGENT INSTRUCTIONS - Primebrick Docs (docs.primebrick.dev)

## Documentation is the contract — code is the proof

- Docs (AGENTS.md, .devin/rules/, docs/) are the source of truth for HOW
  things work. Source code is NEVER documentation — reading code alone
  tells you little about what the system actually does.
- Need to know how to do something (tests, dev servers, conventions)?
  Find it in the doc FIRST. Read code only as the "prova del 9" — to verify
  the code behaves as the doc says. Never the reverse.
- Doc and code disagree? Report the discrepancy — the doc is probably stale.
  Do NOT fix docs silently and do NOT create new files in .devin/rules/,
  docs/, or AGENTS.md on your own initiative: propose the text, write only
  after approval.
- Before claiming "a doc is missing", check the indexes:
  .devin/rules/ listing and the AGENTS.md "Where to look" section.
  The missing doc is usually a doc you haven't read.

## ⚠️ CRITICAL: NEVER COMMIT AUTOMATICALLY

**AI agents MUST NEVER commit changes without explicit user instruction.**

- WAIT for the user to explicitly tell you to commit before running any `git commit` command
- This applies to ALL situations - no exceptions

## Repository overview

`primebrick-v3-docs` is the documentation and API explorer site for Primebrick,
deployed at `docs.primebrick.dev`. It is a Zudoku (React + Vite) site deployed to
Cloudflare® Workers free plan via the experimental SSR adapter.

The site serves two purposes:
1. **Project documentation** — architecture docs, user-facing guides sourced from per-repo `docs/user-guide/` directories, served as MDX pages
2. **OpenAPI REPL / API explorer** — interactive API reference with live try-it, server selector, and auth, powered by Zudoku's built-in OpenAPI playground

**Tech stack**: Zudoku 0.82.x + React 19 + Vite 8 + Tailwind (via Zudoku)
**Deployment**: Cloudflare® Workers (free plan) via `wrangler deploy` (static assets mode)
**Rendering**: Prerendered at build time (SSG). 0ms Worker CPU, free unlimited requests.

The landing page (`primebrick.dev`) is a SEPARATE project (`primebrick-v3-website`, Astro).
This repo only handles `docs.primebrick.dev`.

**Documentation language:** All `*.md` / `*.mdx` files must use **English**.

## Commands

| Action | Command |
|--------|---------|
| Install | `pnpm install` |
| Dev | `pnpm run dev` (Zudoku dev server, default port) |
| Build | `pnpm run build` (prerenders static HTML) |
| Preview (Worker) | `pnpm run preview` (wrangler dev, port 8787) |
| Deploy | `pnpm run deploy` (build + wrangler deploy) |
| Lint | `pnpm run lint` |
| Full sync + build | `pnpm run build:full` (wraps the full chain below) |

## CI build chain (Cloudflare® build agent on push to main; preview lane on develop)

**Preview lane**: pushes to `develop` build a Worker Preview at
`https://develop-primebrick-v3-docs.michael-sogos.workers.dev` (noindex),
same lane as the website. Dashboard build command guards on
`WORKERS_CI_BRANCH` (main|develop build, others skip); the Version command
runs `wrangler preview` only for develop. Production stays main-only.

The Cloudflare® build agent build command is the single wrapped script:

```
pnpm run build:full
```

`build:full` is defined in `package.json` and runs the full chain below.
**Do NOT** paste the concatenated chain into the Cloudflare® dashboard — keep the
build command as `pnpm run build:full` so the chain is maintained in
`package.json` (editable by dev/AI) rather than in the dashboard.

The chain executed by `build:full` is:

```
pnpm install
&& node scripts/sync-repo-docs.mjs
&& node scripts/sync-vpat-data.mjs
&& node scripts/fetch-openapi.mjs
&& node scripts/generate-nav.mjs
&& node scripts/generate-vpat-pdf.mjs
&& node scripts/compliance-scan.mjs
&& node scripts/generate-compliance-pdf.mjs
&& pnpm run build
```

1. **`sync-repo-docs.mjs`** — shallow-clones the upstream repos listed in
   `scripts/repos.mjs`, copies `docs/user-guide/**` → `pages/<repo>/guide/**`
   and `docs/dev-guide/**` → `pages/<repo>/dev/**` (recursive, preserves
   subdirectories; `_extracted/` is skipped). Umbrella-repo templates in
   `EXCLUDED_SERVICES` (boilerplate) are never published.
2. **`sync-vpat-data.mjs`** — copies `public/vpat/vpat-data.json` from the
   shallow-cloned FE repo (`.tmp-repo-sync/frontend/`) to `public/vpat/`.
   Skips gracefully if the FE repo doesn't have it yet.
3. **`fetch-openapi.mjs`** — builds the API catalog from each brick's
   committed OpenAPI artifact: Lancelot (system brick)
   `lancelot/docs/openapi.json` → `apis/lancelot.json` + `apis/mcp.json`
   (MCP paths split out), each other brick's `<svc>/docs/openapi.json`
   → `apis/<svc>.json`.
   Bricks are discovered generically (`primebrick-*` packages minus
   `EXCLUDED_SERVICES`); a brick without its artifact is reported in a
   loud error banner and fails the build
   (`REQUIRE_BRICK_SPECS=0` overrides). Also
   generates `src/generated-apis.ts` for Zudoku's API Catalog config.
4. **`generate-nav.mjs`** — generates `src/generated-nav.ts` with the two
   audience sidebar trees (`userGuideNav`, `developerGuideNav`). Which
   world a synced tier belongs to is declared in `scripts/repos.mjs`
   (`tiers.guide` → users, `tiers.dev` → developers); reading order comes
   from upstream `_order.json` manifests. Orphan gate: any synced page
   not referenced by the nav fails the build.
5. **`generate-vpat-pdf.mjs`** — generates `public/vpat/vpat-2.5.pdf` using
   pdfkit (pure Node.js®, no browser). Reads `public/vpat/vpat-data.json`
   (synced in step 2) and produces a formal VPAT 2.5 INT PDF document.
6. **`compliance-scan.mjs`** — scans `pages/**` for required content markers
   and emits `public/compliance/compliance-report.json`.
7. **`generate-compliance-pdf.mjs`** — renders the compliance report to
   `public/compliance/compliance-report.pdf`.
8. **`zudoku build`** — prerenders all routes to static HTML. Copies
   `public/**` → `dist/**` (including the generated PDFs).

> ⚠️ There is intentionally **no in-repo reference generator**: per-entity /
> filter / navigation reference pages are generated **inside the microservices repo**
> (per brick → `generate:docs`, wired into `prebuild`) and synced
> here from `docs/user-guide/generated/` like any other page. The retired
> `scripts/generate-reference-docs.mjs` was removed — do not resurrect it.

The GitHub™ Actions workflow **`.github/workflows/docs-release.yml`** is the
release automation: every 6 hours (cron) and on manual dispatch it compares
each upstream repo's `main` HEAD against `scripts/docs-sync-state.json`; on
drift it runs this chain, validates the Zudoku build, commits the synced
content on `develop`, cuts a `release/<patch>` to `main` and tags it — the
push to `main` wakes the Cloudflare® build. If upstream moved without docs
content changes, it only records the new SHAs on `develop` (no release).

## Dev server

Zudoku dev server (`pnpm run dev`) runs on Zudoku's default port (check `zudoku dev --help`).
For Worker-local preview, use `pnpm run preview` which runs `wrangler dev` on port **8787**.

Before starting `wrangler dev`, check port 8787:
`netstat -ano | findstr "LISTENING" | findstr ":8787"`

Do NOT start a second `wrangler dev` instance. If one is already running, reuse it.

## Conventions

- **kebab-case** for all filenames
- **Zudoku config is the source of truth**: All navigation, theming, and API config lives in `zudoku.config.tsx`
- **MDX pages** live in `pages/` directory (file-based routing)
- **OpenAPI specs** live in `apis/` directory (build-time) or via URL (runtime)
- **No Node.js® APIs in SSR code** — Workers runtime is V8 isolate, not Node.js®. The `nodejs_compat` flag enables some Node APIs but not all.
- **Pinned package versions only** — NO ranges (`^`, `~`, `>=`, `*`, `latest`). See package-versioning rule.

## Deployment architecture

This project deploys as a **Cloudflare® Worker** with static assets (NOT Pages — Pages is deprecated).

- `wrangler.jsonc` configures an assets-only Worker (no `main` script)
- `assets.directory: "./dist"` serves prerendered HTML + static assets (JS, CSS, images)
- `assets.not_found_handling: "404-page"` serves `404.html` for unmatched routes
- No `nodejs_compat` flag needed (no SSR, no Worker script)
- Build command: `zudoku build` (prerenders all routes to static HTML)
- Deploy command: `wrangler deploy`
- 0ms Worker CPU — all requests served as static assets (free, unlimited)

## CI / Deployment

**This repo uses Cloudflare® Worker CI — push to `main` triggers auto-deployment.**

This repo follows **GitFlow**. The default working branch is `develop`. A new
build/deploy is triggered by creating a `release/*` branch, merging it to `main`
with a version tag, and pushing `main` — Cloudflare® auto-builds and deploys.

**NEVER work directly on `main`.** `main` is production and auto-deploys on every
push. All day-to-day work happens on `develop` or `feature/*` branches. See
[docs/gitflow.md](./docs/gitflow.md) for complete GitFlow rules.

### Deployment flow

1. Work on `feature/*` branches from `develop`
2. Merge features into `develop` (`--no-ff`)
3. Create `release/<version>` from `develop`
4. Merge `release/<version>` into `main` (`--no-ff`) + tag
5. Push `main` with tags → **Cloudflare® auto-deploys**
6. Merge `main` back to `develop`, push `develop`
7. Delete the `release/*` branch

### Primebrick CI/Deployment overview (all repos)

| Repo | CI/Deployment | Process to deploy |
|------|--------------|-------------------|
| **primebrick-v3-docs** (this repo) | Cloudflare® Worker CI | GitFlow: create release → merge to `main` + tag → Cloudflare® auto-deploys |
| **primebrick-v3-website** | Cloudflare® Worker CI | GitFlow: create release → merge to `main` + tag → Cloudflare® auto-deploys |
| **primebrick-v3-backend** (BE) | No auto-deploy CI | GitFlow: create release branch → close → merge to `main` + tag |
| **primebrick-v3-frontend** (FE) | No auto-deploy CI | GitFlow: create release branch → close → merge to `main` + tag |
| **primebrick-v3-microservices** (US) | No auto-deploy CI | GitFlow: create release branch → close → merge to `main` + tag |
| **primebrick-v3-sdk** (SDK) | GitHub™ Actions | GitFlow: create release → close → merge to `main` + tag → CI publishes to npm |
| **primebrick-v3-dal** (DAL) | GitHub™ Actions | GitFlow: create release → close → merge to `main` + tag → CI publishes to npm |

**Key points for AI agents:**
- **ALL repos follow GitFlow.** The default working branch is `develop` — NEVER
  work on `main` directly.
- **Docs/Website**: Cloudflare® auto-deploys when a release is merged to `main`
  with a tag. The release process (release branch → merge to main → tag) is
  mandatory — do NOT push to `main` directly from `develop`.
- **BE/FE/US**: Same GitFlow process. No auto-deploy CI — deployment is the
  tagged release on `main`.
- **SDK/DAL**: Same GitFlow process, but GitHub™ Actions auto-publishes to npm
  when the tagged release lands on `main`.

## Custom domain

The Worker should be bound to `docs.primebrick.dev` via Cloudflare® dashboard
(Workers > Routes > Add custom domain). This is a manual step, not in code.

## Synced documentation

User-facing MDX files are written into `pages/<repo>/guide/` by sync scripts
that run in GitHub™ Actions CI (NOT on the Worker). The sync flow is:

1. **`scripts/sync-repo-docs.mjs`** — shallow-clones each Primebrick repo,
   copies `docs/user-guide/**` → `pages/<repo>/guide/`.
2. **`scripts/generate-nav.mjs`** — reads `_order.json` from each
   `pages/<repo>/guide/` directory and generates `src/generated-nav.ts` with
   the sidebar navigation in logical reading order (not alphabetical).

### Where docs content lives

- **User-facing guides** are authored in each repo's `docs/user-guide/`
  directory (MDX files with frontmatter). They are synced to this repo by
  the sync scripts — do NOT hand-edit `pages/*/guide/` files here.
- **Hand-written docs** (getting-started, api guides) live directly in
  `pages/getting-started/` and `pages/api/` in this repo.
- **Internal AI docs** (`docs/ai/`, `docs/skills/`, `docs/gitflow.md`) stay
  in each repo and are NOT synced to the docs site.

### Cross-repo release ordering (MANDATORY)

The sync script (`sync-repo-docs.mjs`) shallow-clones the **`main` branch**
of each upstream repo (FE, BE, US, DAL, SDK) — NOT `develop` and NOT the
repo's default branch. The clone is deterministic: `--branch main` is
explicit, so it does not matter what GitHub exposes as default.

This creates a **hard dependency**: a new/updated MDX file must be merged
to `main` of the upstream repo **before** a docs release is cut. If the
file exists only on `develop` or a feature branch, the sync will not pick
it up and the page will be missing from the docs site.

**Release order when a feature touches both an upstream repo and the docs:**

1. **Release the upstream repo first** (e.g. FE):
   - Merge feature → `develop`
   - Create `release/<version>` from `develop`
   - Merge `release/<version>` → `main` + tag
   - Push `main` with tags
   - Merge `main` back to `develop`
2. **Then release the docs repo**:
   - Create `release/<version>` from `develop`
   - Merge `release/<version>` → `main` + tag
   - Push `main` with tags → Cloudflare® auto-deploys
   - The sync script clones `main` of the upstream repo, finds the new
     MDX file, copies it to `pages/<repo>/guide/`, and the build includes it.

**Never invert this order.** A docs release before the upstream release
will build a docs site without the new content. The scheduled
`docs-release` workflow (cron every 6h, or `gh workflow run docs-release.yml`
to force it now) picks the content up automatically once upstream `main`
has it — it detects the SHA drift, re-syncs, validates the build, and
cuts a patch release. Manual sync commits to `develop` are unnecessary.

### _order.json manifest

Each repo's `docs/user-guide/_order.json` defines the logical reading order
of pages in the sidebar. Format:

```json
{
  "pages": ["overview", "authentication", "rbac", "creating-a-microservice"]
}
```

Pages listed in `_order.json` appear first in the specified order. Pages not
listed are appended alphabetically. If `_order.json` is missing, all pages
fall back to alphabetical order.

### Mermaid diagrams

All Mermaid diagrams in MDX files MUST use the `<Mermaid chart={...} />`
component (registered in `zudoku.config.tsx`). NEVER use ` ```Code ` or
` ```mermaid ` fenced code blocks for Mermaid — they will not render on
the docs site.

## Package Versioning — FIXED versions only (MANDATORY)

All package versions in `package.json` MUST be pinned to exact versions (e.g.
`"zudoku": "0.82.3"`). NO ranges (`^`, `~`, `>=`, `*`, `latest`) are allowed
for registry packages.

## Further documentation

- [Zudoku docs](https://zudoku.dev/docs)
- [Zudoku GitHub™](https://github.com/zuplo/zudoku)
- [Cloudflare® Workers static assets](https://developers.cloudflare.com/workers/static-assets/)
- [cosmocargo example](https://github.com/zuplo/zudoku/tree/main/examples/cosmo-cargo) — production-grade reference config

## GitFlow rules

This repository follows GitFlow. AI agents MUST follow these rules.

**See [docs/gitflow.md](./docs/gitflow.md) for complete GitFlow rules, branch
management, closing procedure, version tagging, and commit rules.**

**See [.devin/rules/gitflow.md](./.devin/rules/gitflow.md) for the always-on
Devin enforcement rule (guardrails for git operations).**

Key points:
- **NEVER work on `main`** — `main` is production, auto-deploys on push
- **Default branch is `develop`** — all work starts here or from `feature/*` branches
- **New build = new release** — create `release/<version>`, merge to `main`, tag, push
- **NEVER push to `main` directly** — only via `release/*` or `hotfix/*` branches
- **ALWAYS merge `main` back to `develop`** after a release
