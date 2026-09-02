/**
 * Crawls internal links from website route manifest and anchor registry.
 */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const websiteLib = join(root, 'apps/website/lib');

const PUBLIC_ROUTES = [
  '/', '/features', '/solutions', '/how-it-works', '/pricing',
  '/licensing', '/demo', '/pilot', '/faq', '/about', '/contact', '/privacy', '/terms',
];

function loadAnchors() {
  const anchorsFile = join(websiteLib, 'anchors.ts');
  const src = readFileSync(anchorsFile, 'utf8');
  const match = src.match(/ANCHOR_IDS\s*=\s*\[([\s\S]*?)\]/);
  if (!match) return [];
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

const anchors = loadAnchors();
const failures = [];

for (const route of PUBLIC_ROUTES) {
  const pagePath = route === '/'
    ? join(root, 'apps/website/app/page.tsx')
    : join(root, 'apps/website/app', route.slice(1), 'page.tsx');
  if (!existsSync(pagePath)) {
    failures.push({ type: 'missing-route', route, pagePath });
  }
}

for (const anchor of anchors) {
  let found = false;
  for (const file of walk(join(root, 'apps/website'))) {
    if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      const content = readFileSync(file, 'utf8');
      if (
        content.includes(`id="${anchor}"`) ||
        content.includes(`id='${anchor}'`) ||
        content.includes(`id={module.id}`) ||
        content.includes(`id={${anchor}}`)
      ) {
        if (content.includes(`id={module.id}`) && file.includes('features')) {
          const contentFile = readFileSync(join(websiteLib, 'content.ts'), 'utf8');
          if (contentFile.includes(`id: '${anchor}'`) || contentFile.includes(`'${anchor}'`)) {
            found = true;
            break;
          }
        } else {
          found = true;
          break;
        }
      }
    }
  }
  if (!found && ['qr-ordering', 'menu-management', 'order-board', 'promotions', 'upselling', 'payments', 'analytics', 'licensing-devices', 'multi-restaurant'].includes(anchor)) {
    const featuresPage = join(root, 'apps/website/app/features/page.tsx');
    if (existsSync(featuresPage) && readFileSync(featuresPage, 'utf8').includes('id={module.id}')) {
      const contentFile = readFileSync(join(websiteLib, 'content.ts'), 'utf8');
      if (contentFile.includes(anchor)) found = true;
    }
  }
  if (!found) {
    failures.push({ type: 'orphan-anchor', anchor });
  }
}

function walk(dir, files = []) {
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.next') {
      walk(p, files);
    } else if (entry.isFile()) {
      files.push(p);
    }
  }
  return files;
}

const report = {
  routesChecked: PUBLIC_ROUTES.length,
  anchorsChecked: anchors.length,
  failures,
  pass: failures.length === 0,
};

console.log(JSON.stringify(report, null, 2));
process.exit(failures.length > 0 ? 1 : 0);
