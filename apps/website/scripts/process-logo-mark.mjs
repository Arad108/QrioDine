import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

/**
 * Keep the full QD mark only.
 * Removes: black plate, outer vignette, soft cyan glow/splashes.
 * Keeps: metallic Q+D, QR disc, gold accent.
 */
const src = path.resolve(
  process.argv[2] ||
    'C:/Users/abhis/.cursor/projects/d-qriodine/assets/c__Users_abhis_AppData_Roaming_Cursor_User_workspaceStorage_cd6ce95b7886c0646aa802c1e1b06b72_images_image-670572a7-7852-4eed-9168-0cfc61cd31e5.png',
);
const outDir = path.resolve(import.meta.dirname, '../public/images/brand');
const out = path.join(outDir, 'qriodine-mark.png');

function lum(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function sat(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

/** True for background / soft glow / splash — NOT the solid mark */
function isRemovable(r, g, b) {
  const l = lum(r, g, b);
  const s = sat(r, g, b);

  // pure / near black plate + vignette
  if (l < 28) return true;

  // soft cyan outer glow / splash haze (dim + low structure)
  if (l < 95 && s < 0.55 && g < 140) {
    // glow is teal-ish but not bright metal
    if (g >= r && b >= r * 0.8 && l < 85) return true;
  }

  // murky green brush shadow
  if (l < 100 && r < 40 && g < 90 && b < 95 && g >= r) return true;

  return false;
}

/** Core mark pixels we must keep */
function isCoreMark(r, g, b) {
  const l = lum(r, g, b);
  const s = sat(r, g, b);

  if (r > 150 && g > 100 && b < 140 && r >= g * 0.85) return true; // gold
  if (l > 120) return true; // highlights / QR bright
  if (l > 50 && s > 0.18 && g > 45 && g >= r && b >= r * 0.75) return true; // metal
  return false;
}

function floodRemoveBackground(png) {
  const { width, height, data } = png;
  const visited = new Uint8Array(width * height);
  const queue = [];

  const canRemove = (idx) => {
    const i = idx * 4;
    return isRemovable(data[i], data[i + 1], data[i + 2]) && !isCoreMark(data[i], data[i + 1], data[i + 2]);
  };

  const push = (x, y) => {
    const idx = y * width + x;
    if (visited[idx] || !canRemove(idx)) return;
    visited[idx] = 1;
    queue.push(idx);
  };

  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (queue.length) {
    const idx = queue.pop();
    data[idx * 4 + 3] = 0;
    const x = idx % width;
    const y = Math.floor(idx / width);
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
}

/** Second pass: kill remaining glow islands not touching core mark */
function removeGlowIslands(png) {
  const { width, height, data } = png;
  const core = new Uint8Array(width * height);

  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    if (data[i + 3] > 0 && isCoreMark(data[i], data[i + 1], data[i + 2])) core[p] = 1;
  }

  // Dilate core by 2px — keep a tight ring of edge AA around the mark
  const keep = new Uint8Array(core);
  for (let pass = 0; pass < 2; pass++) {
    const snapshot = Buffer.from(keep);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (!snapshot[y * width + x]) continue;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            keep[(y + dy) * width + (x + dx)] = 1;
          }
        }
      }
    }
  }

  // Also keep dark QR interior: opaque dark pixels enclosed by keep
  const outside = new Uint8Array(width * height);
  const q = [];
  const pushOut = (x, y) => {
    const idx = y * width + x;
    if (outside[idx] || keep[idx]) return;
    // treat already-transparent as outside path
    if (data[idx * 4 + 3] === 0) {
      outside[idx] = 1;
      q.push(idx);
      return;
    }
    if (core[idx]) return;
    outside[idx] = 1;
    q.push(idx);
  };

  for (let x = 0; x < width; x++) {
    pushOut(x, 0);
    pushOut(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushOut(0, y);
    pushOut(width - 1, y);
  }
  while (q.length) {
    const idx = q.pop();
    const x = idx % width;
    const y = Math.floor(idx / width);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const n = ny * width + nx;
      if (outside[n] || keep[n]) continue;
      if (data[n * 4 + 3] === 0 || (!core[n] && isRemovable(data[n * 4], data[n * 4 + 1], data[n * 4 + 2]))) {
        outside[n] = 1;
        q.push(n);
      } else if (!core[n] && lum(data[n * 4], data[n * 4 + 1], data[n * 4 + 2]) < 45) {
        // walk through dark non-core toward finding enclosure — don't mark as outside yet
      } else if (!keep[n] && !core[n]) {
        outside[n] = 1;
        q.push(n);
      }
    }
  }

  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    if (data[i + 3] === 0) continue;
    if (keep[p]) {
      data[i + 3] = 255;
      continue;
    }
    // enclosed dark QR backdrop
    if (!outside[p] && lum(data[i], data[i + 1], data[i + 2]) < 60) {
      data[i + 3] = 255;
      continue;
    }
    // splash / glow leftover
    data[i + 3] = 0;
  }
}

function trim(png) {
  const { width, height, data } = png;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 16) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  const pad = 3;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const trimmed = new PNG({ width: w, height: h });

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((minY + y) * width + (minX + x)) * 4;
      const d = (y * w + x) * 4;
      trimmed.data[d] = data[s];
      trimmed.data[d + 1] = data[s + 1];
      trimmed.data[d + 2] = data[s + 2];
      trimmed.data[d + 3] = data[s + 3];
    }
  }
  return trimmed;
}

const png = PNG.sync.read(fs.readFileSync(src));
floodRemoveBackground(png);
removeGlowIslands(png);
const trimmed = trim(png);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(out, PNG.sync.write(trimmed));
console.log(`Wrote ${out} (${trimmed.width}x${trimmed.height})`);
