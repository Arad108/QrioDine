/**
 * Imports one restaurant's menu from a folder. Dry run unless --apply is given.
 *
 *   pnpm --filter @qriodine/api import:restaurant -- ../../docs/restaurant-import/first-restaurant [--apply]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, extname, join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { applyImport } from './import/apply';
import { parseCsv } from './import/csv';
import { validateImport, type ImportImage } from './import/validate';
import { validateDinelyDatabaseUrl } from './seed/validate-database';

const CUSTOMER_PUBLIC = resolve(__dirname, '../../customer/public');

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
  const dirArg = args.find((arg) => !arg.startsWith('--'));
  if (!dirArg) throw new Error('Usage: import:restaurant -- <folder> [--apply]');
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
    validateDinelyDatabaseUrl(process.env.DATABASE_URL);
    // Content-hashed names: a changed photo gets a new URL, so caches never go stale.
    const mediaPath = `/media/${result.data.restaurant.slug}`;
    mkdirSync(join(CUSTOMER_PUBLIC, mediaPath), { recursive: true });
    const imageUrls = new Map<string, string>();
    for (const item of result.data.items) {
      if (!item.image) continue;
      const url = `${mediaPath}/${item.image.hash.slice(0, 16)}${extname(item.image.file).toLowerCase()}`;
      copyFileSync(join(dir, 'images', item.image.file), join(CUSTOMER_PUBLIC, url));
      imageUrls.set(item.image.file, url);
    }
    const prisma = new PrismaClient();
    try {
      outcome = await applyImport(prisma, result.data, imageUrls);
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
