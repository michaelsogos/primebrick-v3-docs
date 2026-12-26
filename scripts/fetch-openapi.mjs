#!/usr/bin/env node
/**
 * Build the API catalog specs from the bricks' own OpenAPI artifacts.
 *
 * Source of truth, in order:
 *   1. Committed artifact: `docs/openapi.json` in the brick's repo
 *      (microservices: `<svc>/docs/openapi.json`; Lancelot is the system
 *      brick — the standalone backend repo is deprecated, its artifact /
 *      legacy const is only a transitional fallback),
 *      emitted upstream from the same route declaration that serves
 *      `/api/v1/openapi.json` at runtime (`handler.spec` via
 *      makeServiceRoutes; backend: mergedOpenApiSpec). The docs build
 *      steals the artifact exactly like it steals MDX — no dependency
 *      installation, no live instance, spec == released `main`.
 *   2. Legacy extraction (transitional): backend `src/openapi/openapi.ts`
 *      const. This is a hand-written subset — it misses the generated
 *      entity-CRUD paths — so every fallback is reported as an error.
 *
 * A brick without an artifact is NEVER silent: it is listed in a loud
 * error banner at the end, and with REQUIRE_BRICK_SPECS=1 the build
 * fails. Flip that to the default once every brick's artifact is on
 * upstream `main`.
 *
 * Brick discovery is generic: every microservices subdirectory with a
 * `primebrick-*` package is a brick, except EXCLUDED_SERVICES
 * (boilerplate is a template). New bricks enter the catalog by
 * committing their artifact — no docs-side list to maintain.
 *
 * MUST run AFTER sync-repo-docs.mjs (which clones repos to .tmp-repo-sync/).
 *
 * Output:
 *   apis/lancelot.json     — System brick (Lancelot), MCP paths split out
 *   apis/mcp.json          — MCP + MCP OAuth paths from the system spec
 *   apis/<brick>.json      — One per microservice brick
 *   src/generated-apis.ts  — Zudoku apis config for the API Catalog
 */
import { execSync } from 'node:child_process';
import {
  mkdirSync,
  rmSync,
  writeFileSync,
  existsSync,
  readdirSync,
  readFileSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCLUDED_SERVICES } from './repos.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const tmpDir = join(projectRoot, '.tmp-repo-sync');
const apisDir = join(projectRoot, 'apis');
const generatedDir = join(projectRoot, 'src');

// Catalog labels by brick code — spec info.titles are inconsistent
// ("AI Catalog", "CRM", "EmailSender Catalog", ...), the catalog is not.
const BRICK_LABELS = {
  lancelot: 'Lancelot',
  avalon: 'Avalon',
  bedivere: 'Bedivere',
  blaise: 'Blaise',
  chancellor: 'Chancellor',
  crm: 'CRM',
  galahad: 'Galahad',
  herald: 'Herald',
  kay: 'Kay',
  nimue: 'Nimue',
  mcp: 'MCP',
};

function brickLabel(code, spec) {
  if (BRICK_LABELS[code]) return BRICK_LABELS[code];
  const title = spec?.info?.title?.replace(/\s+Catalog$/, '');
  return title || code;
}

function readArtifact(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch (err) {
    console.error(`  ERROR: unparseable OpenAPI artifact ${path}: ${err.message}`);
    return null;
  }
}

/** Transitional fallback: import a TS const via tsx and read it as JSON. */
function extractSpecViaTsx(tsFilePath, exportName) {
  const extractorPath = join(projectRoot, '_extract-spec.ts');
  const relativePath = tsFilePath.replace(projectRoot, '.').replace(/\\/g, '/');
  writeFileSync(
    extractorPath,
    `import { ${exportName} } from "${relativePath}";\nconsole.log(JSON.stringify(${exportName}));\n`,
    'utf-8',
  );
  try {
    const stdout = execSync(`npx tsx "${extractorPath}"`, {
      encoding: 'utf-8',
      cwd: projectRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 30000,
    });
    return JSON.parse(stdout.trim());
  } catch (err) {
    const stderr = err.stderr?.toString() || err.message;
    console.warn(`  WARNING: legacy extraction failed for ${tsFilePath}`);
    stderr
      .split('\n')
      .filter((l) => l.trim())
      .slice(0, 3)
      .forEach((l) => console.warn(`           ${l}`));
    return null;
  } finally {
    rmSync(extractorPath, { force: true });
  }
}

/** Discover microservice bricks: primebrick-* packages, minus templates. */
function discoverBricks() {
  const microservicesDir = join(tmpDir, 'microservices');
  if (!existsSync(microservicesDir)) return [];
  const bricks = [];
  for (const entry of readdirSync(microservicesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (EXCLUDED_SERVICES.includes(entry.name)) continue;
    const pkgPath = join(microservicesDir, entry.name, 'package.json');
    if (!existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      const name = String(pkg.name || '');
      if (!name.startsWith('primebrick-') && !name.startsWith('@primebrick/')) continue;
    } catch {
      continue;
    }
    bricks.push(entry.name);
  }
  return bricks.sort();
}

/** Split MCP / MCP OAuth paths out of the system spec into their own. */
function splitMcpSpec(spec) {
  const mcpPaths = {};
  const systemPaths = {};
  const mcpSchemaNames = new Set();
  for (const [path, methods] of Object.entries(spec.paths || {})) {
    let isMcp = false;
    for (const op of Object.values(methods)) {
      if (op.tags?.includes('MCP') || op.tags?.includes('MCP OAuth')) {
        isMcp = true;
        for (const holder of [op.requestBody, ...Object.values(op.responses || {})]) {
          for (const ct of Object.values(holder?.content || {})) {
            if (ct.schema?.$ref) mcpSchemaNames.add(ct.schema.$ref.split('/').pop());
          }
        }
      }
    }
    (isMcp ? mcpPaths : systemPaths)[path] = methods;
  }

  const mcpSchemas = {};
  for (const name of mcpSchemaNames) {
    if (spec.components?.schemas?.[name]) mcpSchemas[name] = spec.components.schemas[name];
  }

  const systemSpec = {
    ...spec,
    paths: systemPaths,
    tags: (spec.tags || []).filter((t) => t.name !== 'MCP' && t.name !== 'MCP OAuth'),
    components: {
      ...spec.components,
      schemas: Object.fromEntries(
        Object.entries(spec.components?.schemas || {}).filter(
          ([name]) => !mcpSchemaNames.has(name),
        ),
      ),
    },
  };

  const mcpSpec = {
    openapi: spec.openapi,
    info: {
      title: 'MCP',
      version: spec.info?.version || '1.0.0',
      description:
        'Model Context Protocol (MCP) server for PrimeBrick. AI clients (Claude, ChatGPT, Cursor, VS Code) connect to the MCP endpoint to access PrimeBrick tools for entity CRUD, discovery, and service management. OAuth 2.1 authentication with RFC 9728, RFC 8414, and RFC 7591 support.',
    },
    servers: spec.servers,
    security: spec.security,
    tags: [
      { name: 'MCP', description: 'Model Context Protocol server endpoint for AI client integration' },
      { name: 'MCP OAuth', description: 'OAuth 2.1 endpoints for MCP server authentication (RFC 9728, RFC 8414, RFC 7591)' },
    ],
    paths: mcpPaths,
    components: {
      securitySchemes: spec.components?.securitySchemes || {},
      schemas: mcpSchemas,
    },
  };

  return { systemSpec, mcpSpec };
}

console.log('=== OpenAPI catalog extraction started ===');

if (!existsSync(tmpDir)) {
  console.error('ERROR: .tmp-repo-sync/ not found. Run sync-repo-docs.mjs first.');
  process.exit(1);
}

rmSync(apisDir, { recursive: true, force: true });
mkdirSync(apisDir, { recursive: true });

const extractedApis = [];
const missingArtifacts = [];

// PrimeBrick is installed on the customer's own infrastructure, so the
// try-it REPL must let the reader point at their instance. Declare the
// server as OpenAPI variables (protocol/host/port) with the brick's local
// development endpoint as default; Zudoku renders an editable panel for
// them and the playground calls the resolved URL.
const DEFAULT_PORTS = { kay: '3005' };
function instanceServer(code, spec) {
  const declared = spec.servers?.[0]?.url || '';
  const match = declared.match(/^(https?):\/\/([^/:]+)(?::(\d+))?/);
  const protocol = match?.[1] || 'http';
  const host = match?.[2] || 'localhost';
  const port = match?.[3] || DEFAULT_PORTS[code] || '3001';
  return [
    {
      url: '{protocol}://{host}:{port}',
      description: 'Your PrimeBrick instance',
      variables: {
        protocol: {
          default: protocol,
          enum: ['http', 'https'],
          description: 'http for local development, https for a deployed instance',
        },
        host: {
          default: host,
          description: 'Hostname or IP where your PrimeBrick instance is reachable',
        },
        port: { default: port, description: 'Port of this service on your instance' },
      },
    },
  ];
}

function writeSpec(code, spec, categoryLabel) {
  const label = brickLabel(code, spec);
  spec.servers = instanceServer(code, spec);
  // Normalize the displayed title too: upstream titles still carry
  // pre-rename names ("Job Handler", "KMS Catalog", "AI Catalog").
  if (spec.info) spec.info.title = code === 'mcp' ? 'MCP' : `${label} API`;
  const outFile = join(apisDir, `${code}.json`);
  writeFileSync(outFile, JSON.stringify(spec, null, 2), 'utf-8');
  const paths = Object.keys(spec.paths || {}).length;
  console.log(`  ${label}: apis/${code}.json (${paths} paths)`);
  extractedApis.push({
    file: `./apis/${code}.json`,
    path: `/catalog/${code}`,
    label,
    categories: [{ label: categoryLabel, tags: [label] }],
  });
}

// ── 1. System brick (Lancelot; deprecated backend repo as fallback) ──
console.log('System brick (Lancelot)...');
let systemCode = 'lancelot';
let systemSpec = readArtifact(
  join(tmpDir, 'microservices', 'lancelot', 'docs', 'openapi.json'),
);
if (!systemSpec) {
  missingArtifacts.push('lancelot (system brick) — lancelot/docs/openapi.json');
  systemCode = 'system';
  systemSpec = readArtifact(join(tmpDir, 'backend', 'docs', 'openapi.json'));
  if (!systemSpec) {
    const legacy = join(tmpDir, 'backend', 'src', 'openapi', 'openapi.ts');
    systemSpec = existsSync(legacy) ? extractSpecViaTsx(legacy, 'openapi') : null;
  }
}

if (systemSpec) {
  const { systemSpec: systemOnly, mcpSpec } = splitMcpSpec(systemSpec);
  writeSpec(systemCode, systemOnly, 'System Brick');
  writeSpec('mcp', mcpSpec, 'MCP');
} else {
  missingArtifacts.push('lancelot (system brick) — no spec at all');
}

// ── 2. Microservice bricks ──
const bricks = discoverBricks();
console.log(`Discovered bricks: ${bricks.join(', ') || '(none)'}`);
for (const code of bricks.filter((c) => c !== 'lancelot')) {
  const artifact = join(tmpDir, 'microservices', code, 'docs', 'openapi.json');
  const spec = readArtifact(artifact);
  if (spec) {
    writeSpec(code, spec, 'Bricks');
  } else {
    missingArtifacts.push(`${code} — ${code}/docs/openapi.json`);
  }
}

// Catalog order: system first, bricks alphabetical, MCP last.
const order = (api) =>
  api.path === '/catalog/system' || api.path === '/catalog/lancelot'
    ? 0
    : api.path === '/catalog/mcp'
      ? 2
      : 1;
extractedApis.sort((a, b) => order(a) - order(b) || a.label.localeCompare(b.label));

if (extractedApis.length === 0) {
  console.error('ERROR: no OpenAPI specs extracted at all. Refusing to build an empty catalog.');
  process.exit(1);
}

// ── 3. Generate src/generated-apis.ts ──
const apisCode = `// AUTO-GENERATED by scripts/fetch-openapi.mjs — DO NOT EDIT MANUALLY.
// Regenerated on every build from the bricks' committed docs/openapi.json
// artifacts (see scripts/fetch-openapi.mjs for the source-of-truth rules).

import type { ZudokuConfig } from "zudoku";

export const generatedApis: ZudokuConfig["apis"] = [
${extractedApis
  .map(
    (api) => `  {
    type: "file",
    input: "${api.file}",
    path: "${api.path}",
    label: ${JSON.stringify(api.label)},
    options: {
      disableSecurity: false,
      expandAllTags: true,
      showInfoPage: true,
      examplesLanguage: "js",
      schemaDownload: {
        enabled: true,
        fileName: "primebrick-${api.path.split('/').pop()}",
      },
    },
    categories: ${JSON.stringify(api.categories, null, 6).replace(/^/gm, '    ').trimStart()},
  },`,
  )
  .join('\n')}
];
`;

mkdirSync(generatedDir, { recursive: true });
writeFileSync(join(generatedDir, 'generated-apis.ts'), apisCode, 'utf-8');
console.log(`Wrote src/generated-apis.ts (${extractedApis.length} API entries)`);

if (missingArtifacts.length > 0) {
  console.error('\n================================================================');
  console.error('ERROR: bricks missing their committed OpenAPI artifact.');
  console.error('The API catalog is INCOMPLETE until these land upstream:');
  for (const missing of missingArtifacts) console.error(`  - ${missing}`);
  console.error('Each brick must emit docs/openapi.json from its route');
  console.error('declaration (handler.spec) in generate:docs and commit it.');
  console.error('================================================================\n');
  if (process.env.REQUIRE_BRICK_SPECS !== '0') {
    console.error('Failing the build (set REQUIRE_BRICK_SPECS=0 to override).');
    process.exit(1);
  }
}

console.log(`=== OpenAPI catalog extraction complete (${extractedApis.length} specs) ===`);
