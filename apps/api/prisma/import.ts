/**
 * Imports one restaurant's menu from a folder. Dry run unless --apply is given.
 *
 *   pnpm --filter @qriodine/api import:restaurant -- ../../docs/restaurant-import/first-restaurant [--apply]
 *
 * Only the local database is accepted, unless --hosted says the live one is meant.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { applyImport } from './import/apply';
import { parseCsv } from './import/csv';
import { validateImport, type ImportImage } from './import/validate';
import { validateDinelyDatabaseUrl } from './seed/validate-database';

/** Other projects keep databases on this computer, so "hosted" must really be elsewhere. */
function validateHostedDatabaseUrl(databaseUrl: string | undefined): void {
  const host = databaseUrl ? new URL(databaseUrl).hostname : '';
  if (!host || ['localhost', '127.0.0.1', '[::1]'].includes(host)) {
    throw new Error('--hosted needs DATABASE_URL to be the live database');
  }
}

function readImage(dir: string, file: string): ImportImage {
  const path = join(dir, 'images', file);
  if (basename(file) !== file) return { error: 'must be a plain file name inside images/' };
  if (!existsSync(path)) return { error: 'file not found in images/' };
  const bytes = readFileSync(path);
  return { bytes: bytes.length, hash: createHash('sha256').update(bytes).digest('hex') };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter((arg) => arg !== '--');
  const apply = args.includes('--apply');
  const hosted = args.includes('--hosted');
  const dirArg = args.find((arg) => !arg.startsWith('--'));
  if (!dirArg) throw new Error('Usage: import:restaurant -- <folder> [--apply] [--hosted]');
  const dir = resolve(dirArg);

  const readJson = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const hasCsv = existsSync(join(dir, 'menu.csv'));
  const hasJson = existsSync(join(dir, 'menu.json'));
  if (!existsSync(join(dir, 'restaurant.json')) || hasCsv === hasJson) {
    throw new Error(`${dir} needs restaurant.json and exactly one of menu.csv or menu.json`);
  }

  const result = validateImport(
    readJson('restaurant.json'),
    hasCsv ? parseCsv(readFileSync(join(dir, 'menu.csv'), 'utf8')) : readJson('menu.json'),
    (file) => readImage(dir, file),
  );

  let outcome: unknown = null;
  if (result.errors.length === 0 && apply) {
    (hosted ? validateHostedDatabaseUrl : validateDinelyDatabaseUrl)(process.env.DATABASE_URL);
    const prisma = new PrismaClient();
    try {
      outcome = await applyImport(prisma, result.data, (file) => readFileSync(join(dir, 'images', file)));
    } finally {
      await prisma.$disconnect();
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    mode: apply ? 'apply' : 'dry-run',
    status: result.errors.length ? 'rejected' : apply ? 'imported' : 'valid',
    errors: result.errors,
    warnings: result.warnings,
    outcome,
    // Preserved here because the menu tables have no source column.
    sources: result.data.items.map(({ category, name, sourceRef }) => ({ category, name, sourceRef })),
  };
  writeFileSync(join(dir, 'import-report.json'), `${JSON.stringify(report, null, 2)}\n`);

  console.log(`${report.status}: ${result.data.items.length} dishes, ${result.errors.length} errors, ${result.warnings.length} warnings`);
  for (const line of result.errors) console.log(`  ERROR ${line}`);
  for (const line of result.warnings) console.log(`  warn  ${line}`);
  if (outcome) console.log(outcome);
  if (result.errors.length) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
