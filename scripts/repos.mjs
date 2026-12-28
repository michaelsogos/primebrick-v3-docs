/**
 * Upstream repos whose docs sync into this site.
 * Each repo contributes docs/user-guide/** → pages/<slug>/guide/** and
 * docs/dev-guide/** → pages/<slug>/dev/** — always cloned from `main`
 * (the officially released source), never from feature/develop branches.
 *
 * Shared by sync-repo-docs.mjs, check-docs-drift.mjs and generate-nav.mjs.
 *
 * `tiers` is the information architecture: every synced tier declares the
 * audience world it belongs to (`users` → User Guide tab, `developers` →
 * Developer Guide tab) and the sidebar category it lands in. The top bar
 * is organized by reader, never by repo type — a repo with both tiers
 * (microservices) appears in both worlds, each time with only
 * that world's pages. A tier without metadata is an orphan and
 * generate-nav.mjs fails the build until it is assigned a world.
 *
 * `section: 'Libraries'` groups developer libraries under one sidebar
 * category. `stack: true` opens the category as a sliding panel — for
 * deep trees (entity reference, UI components, brick guides) that would
 * otherwise crowd the sidebar.
 */
export const REPOS = [
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-frontend.git',
    slug: 'frontend',
    tiers: {
      // No user-guide tier yet: when frontend authors docs/user-guide/,
      // add its metadata here and it lands in the User Guide by itself.
      dev: { audience: 'developers', label: 'Frontend & UI', icon: 'monitor', stack: true },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-microservices.git',
    slug: 'microservices',
    serviceDocs: true,
    tiers: {
      guide: { audience: 'users', label: 'Brick Guides', icon: 'boxes', stack: true },
      dev: { audience: 'developers', label: 'Microservices', icon: 'boxes' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-dal.git',
    slug: 'dal',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'DAL', icon: 'database' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-sdk.git',
    slug: 'sdk',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'SDK', icon: 'package' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-decimal.git',
    slug: 'decimal',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'Decimal', icon: 'calculator' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-core.git',
    slug: 'core',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'Core Contracts', icon: 'braces' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-ui.git',
    slug: 'ui',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'UI Library', icon: 'component' },
    },
  },
  // Python libraries (W-DOCS.1, 2026-12-28) — the polyglot authoring surface:
  // dev tier only, same class as decimal/core/ui — no user-guide tier exists
  // for library consumers. Synced from main: pages go live at the first
  // release train that carries the dev-guide directories onto main.
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-dal-py.git',
    slug: 'dal-py',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'DAL Python', icon: 'database' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-sdk-py.git',
    slug: 'sdk-py',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'SDK Python', icon: 'package' },
    },
  },
  {
    git: 'https://github.com/michaelsogos/primebrick-v3-core-py.git',
    slug: 'core-py',
    tiers: {
      dev: { audience: 'developers', section: 'Libraries', label: 'Core Python Contracts', icon: 'braces' },
    },
  },
];

/**
 * Umbrella-repo subdirectories that are not real bricks and must never
 * reach the site (sync) or the API catalog (fetch-openapi). `boilerplate`
 * is the template new bricks are copied from.
 */
// Templates and infrastructure (avscan/waker are not bricks: no
// OpenAPI artifact, no catalog entry, no synced guide).
export const EXCLUDED_SERVICES = ['boilerplate', 'py-boilerplate', 'avscan', 'waker'];
