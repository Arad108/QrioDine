// Builds public/opening/logo.webp from scripts/opening-logo.svg, the vector redraw of
// docs/assets/qriodine-logo.png. Run from apps/customer: node scripts/build-opening-logo.mjs
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next/package.json'))('sharp'); // ships with Next.js
const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const SCALE = 4;

const output = path('../public/opening/logo.webp');
const { width, height, size } = await sharp(await readFile(path('./opening-logo.svg')), { density: 72 * SCALE })
  .resize(315 * SCALE, 291 * SCALE)
  .webp({ quality: 92, alphaQuality: 100 })
  .toFile(output);
console.log(`${output}: ${width}x${height}, ${size} bytes`);
