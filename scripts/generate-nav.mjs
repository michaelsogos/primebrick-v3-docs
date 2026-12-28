#!/usr/bin/env node
/**
 * Generate the audience navigation from the synced pages/ tree.
 *
 * The top bar is organized by reader, not by repo: `userGuideNav` feeds
 * the User Guide tab, `developerGuideNav` the Developer Guide tab. Which
 * world a synced tier belongs to is declared in scripts/repos.mjs
 * (`tiers.guide` / `tiers.dev`); this script only renders the tree.
 *
 * Reading order inside a directory comes from its `_order.json` manifest
 * (authored upstream, synced next to the pages): entries may name a page
 * (`overview`), a nested page (`generated/users`) or a directory
 * (`services/ai`). Unlisted entries follow alphabetically. A directory's
 * `index.mdx` becomes the category link instead of a sidebar row, so
 * section landing pages are reachable instead of orphaned.
 *
 * Orphan gate: every synced page must be referenced by the generated
 * nav. A page in a tier without audience metadata, or skipped by the
 * tree builder for any reason, fails the build with the full list —
 * silently unreachable documentation is how the old nav rotted.
 *
 * Usage: node scripts/generate-nav.mjs
 * Run AFTER sync-repo-docs.mjs
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPOS, EXCLUDED_SERVICES } from './repos.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const pagesDir = join(projectRoot, 'pages');

const TIERS = ['guide', 'dev'];

// Directory names whose sidebar label is not a plain title-case.
const LABELS = {
  ai: 'AI',
  crm: 'CRM',
  emailsender: 'EmailSender',
  'job-handler': 'Job Handler',
  generated: 'Generated',
  reference: 'Reference',
  manual: 'Manual',
  services: 'Services',
  components: 'Components',
};

function titleize(name) {
  if (LABELS[name]) return LABELS[name];
  return name
    .split(/[-_]/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function readOrderManifest(dir) {
  const manifestPath = join(dir, '_order.json');
  if (!existsSync(manifestPath)) return [];
  try {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf-8'));
    if (Array.isArray(parsed.pages)) {
      // Normalize to the first path segment: a manifest entry positions
      // the page itself, or the directory that contains it.
      return parsed.pages.map((p) =>
        String(p).replace(/\.(md|mdx)$/, '').replace(/\/index$/, ''),
      );
    }
  } catch (err) {
    console.warn(`  Warning: failed to parse _order.json in ${dir}: ${err.message}`);
  }
  return [];
}

const referenced = new Set();

function pageRef(fullPath) {
  return relative(pagesDir, fullPath).replace(/\\/g, '/').replace(/\.(md|mdx)$/, '');
}

/**
 * Build the sidebar items for one directory, recursively.
 * Returns { items, indexRef } — indexRef is the directory's index page,
 * to be used as the parent category's link.
 */
function buildTree(dir, orderHints = []) {
  const local = readOrderManifest(dir);
  const manifest = local.length > 0 ? local : orderHints;
  const rank = (key) => {
    const exact = manifest.indexOf(key);
    if (exact !== -1) return exact;
    const nested = manifest.findIndex((entry) => entry.startsWith(`${key}/`));
    return nested === -1 ? Number.MAX_SAFE_INTEGER : nested;
  };

  const entries = [];
  let indexRef = null;

  for (const entry of readdirSync(dir).sort()) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      if (entry === '_extracted' || entry.startsWith('.')) continue;
      if (EXCLUDED_SERVICES.includes(entry)) continue;
      const childHints = manifest
        .filter((e) => e.startsWith(`${entry}/`))
        .map((e) => e.slice(entry.length + 1));
      const child = buildTree(fullPath, childHints);
      if (child.items.length === 0 && !child.indexRef) continue;
      if (child.items.length === 0 && child.indexRef) {
        // Landing page only: a plain link, not an empty category.
        referenced.add(child.indexRef);
        entries.push({
          key: entry,
          item: { type: 'link', label: titleize(entry), to: `/${child.indexRef}` },
        });
        continue;
      }
      const category = {
        type: 'category',
        label: titleize(entry),
        collapsed: true,
        items: child.items,
      };
      if (child.indexRef) {
        category.link = child.indexRef;
        referenced.add(child.indexRef);
      }
      entries.push({ key: entry, item: category });
      continue;
    }

    if (!entry.match(/\.(md|mdx)$/)) continue;
    const name = entry.replace(/\.(md|mdx)$/, '');
    const ref = pageRef(fullPath);
    if (name === 'index') {
      indexRef = ref;
      continue;
    }
    referenced.add(ref);
    entries.push({ key: name, item: ref });
  }

  entries.sort((a, b) => {
    const byRank = rank(a.key) - rank(b.key);
    return byRank !== 0 ? byRank : a.key.localeCompare(b.key);
  });

  return { items: entries.map((e) => e.item), indexRef };
}

function collectSyncedPages() {
  const pages = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const fullPath = join(dir, entry);
      if (statSync(fullPath).isDirectory()) {
        if (entry === '_extracted' || entry.startsWith('.')) continue;
        if (EXCLUDED_SERVICES.includes(entry)) continue;
        walk(fullPath);
      } else if (entry.match(/\.(md|mdx)$/)) {
        pages.push(pageRef(fullPath));
      }
    }
  };
  for (const repo of REPOS) walk(join(pagesDir, repo.slug));
  return pages;
}

console.log('=== Generating audience navigation ===');

const byAudience = { users: [], developers: [] };
const libraryCategories = [];

for (const repo of REPOS) {
  for (const tier of TIERS) {
    const meta = repo.tiers?.[tier];
    const dir = join(pagesDir, repo.slug, tier);
    if (!existsSync(dir)) continue;
    if (!meta) continue; // orphan gate below reports its pages

    let { items, indexRef } = buildTree(dir);
    // Unwrap a lone Services wrapper: Brick Guides > AI/CRM/... directly,
    // not Brick Guides > Services > AI/CRM/...
    if (
      items.length === 1 &&
      items[0].type === 'category' &&
      items[0].label === 'Services' &&
      !items[0].link
    ) {
      items = items[0].items;
    }
    if (items.length === 0 && !indexRef) {
      console.log(`  ${repo.slug}/${tier}: empty tier, skipped`);
      continue;
    }

    const category = {
      type: 'category',
      label: meta.label,
      icon: meta.icon,
      ...(meta.stack ? { stack: true } : {}),
      items,
    };
    if (indexRef) {
      category.link = indexRef;
      referenced.add(indexRef);
    }
    console.log(
      `  ${repo.slug}/${tier} → ${meta.audience}${meta.section ? `/${meta.section}` : ''} (${meta.label})`,
    );

    if (meta.section === 'Libraries') libraryCategories.push(category);
    else byAudience[meta.audience].push(category);
  }
}

if (libraryCategories.length > 0) {
  byAudience.developers.push({
    type: 'category',
    label: 'Libraries',
    icon: 'library',
    stack: true,
    items: libraryCategories,
  });
}

// Orphan gate: no synced page may be unreachable from the sidebar.
const orphans = collectSyncedPages().filter((p) => !referenced.has(p));
if (orphans.length > 0) {
  console.error(`\nERROR: ${orphans.length} synced page(s) are not in the navigation:`);
  for (const orphan of orphans.sort()) console.error(`  - ${orphan}`);
  console.error(
    'Assign the tier a world in scripts/repos.mjs (tiers.guide / tiers.dev) ' +
      'or remove the page upstream. Refusing to generate a nav with orphans.',
  );
  process.exit(1);
}

const output = `// AUTO-GENERATED by scripts/generate-nav.mjs — DO NOT EDIT
// Regenerated on each sync run in CI. Audience worlds are declared in
// scripts/repos.mjs; reading order comes from upstream _order.json files.
import type { Navigation } from "zudoku";

export const userGuideNav: Navigation = ${JSON.stringify(byAudience.users, null, 2)};

export const developerGuideNav: Navigation = ${JSON.stringify(byAudience.developers, null, 2)};
`;

const outputPath = join(projectRoot, 'src', 'generated-nav.ts');
writeFileSync(outputPath, output, 'utf-8');
console.log(`Wrote ${outputPath} (${referenced.size} pages referenced, 0 orphans)`);
console.log('=== Navigation generation complete ===');
