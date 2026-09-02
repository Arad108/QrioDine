/**
 * Website interaction QA — requires dev server on port 3104 or production build.
 * Usage: node scripts/website-interaction-qa.mjs [baseUrl]
 */
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const baseUrl = process.argv[2] ?? 'http://localhost:3104';

const ROUTES = [
  '/', '/features', '/solutions', '/how-it-works', '/pricing',
  '/licensing', '/demo', '/pilot', '/faq', '/about', '/contact', '/privacy', '/terms',
];

const results = {
  baseUrl,
  timestamp: new Date().toISOString(),
  routes: [],
  consoleErrors: [],
  failures: [],
};

async function checkRoute(route) {
  const url = `${baseUrl}${route === '/' ? '' : route}`;
  try {
    const res = await fetch(url, { redirect: 'follow' });
    const html = await res.text();
    const is404Test = route === '/this-route-does-not-exist';
    const ok = is404Test
      ? res.status === 404 && html.length > 200 && html.includes('404')
      : res.ok && html.length > 500 && !html.includes('Application error');
    results.routes.push({ route, url, status: res.status, ok });
    if (!ok) results.failures.push({ route, reason: `status ${res.status} or empty` });
    if (html.includes('href="#"')) results.failures.push({ route, reason: 'contains href="#"' });
  } catch (err) {
    results.failures.push({ route, reason: String(err) });
    results.routes.push({ route, url, status: 0, ok: false });
  }
}

async function main() {
  let serverUp = false;
  try {
    const health = await fetch(baseUrl);
    serverUp = health.ok;
  } catch {
    serverUp = false;
  }

  if (!serverUp) {
    results.failures.push({
      reason: `Server not reachable at ${baseUrl}. Start with: pnpm --filter @qriodine/website dev`,
    });
    const outDir = join(__dirname, '..', 'docs');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'website-qa-report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    process.exit(1);
  }

  for (const route of ROUTES) {
    await checkRoute(route);
  }

  await checkRoute('/this-route-does-not-exist');
  const nf = results.routes.find((r) => r.route === '/this-route-does-not-exist');
  if (nf && nf.status !== 404) {
    results.failures.push({ route: '404', reason: `expected 404 got ${nf.status}` });
  } else if (nf && !nf.ok) {
    results.failures.push({ route: '404', reason: '404 page missing recovery content' });
  }

  const outDir = join(__dirname, '..', 'docs');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'website-qa-report.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ pass: results.failures.length === 0, ...results }, null, 2));
  process.exit(results.failures.length > 0 ? 1 : 0);
}

main();
