/** Analysis resolution. Small enough to take a few milliseconds on a phone. */
export const MASK_SIZE = 128;

export type MaskSource = 'alpha' | 'segmented' | 'ellipse';

export interface Silhouette {
  source: MaskSource;
  /** MASK_SIZE x MASK_SIZE values, 0..1 with soft edges. */
  mask: Float32Array;
}

const N = MASK_SIZE;
const MIN_AREA = 0.12;
const MAX_AREA = 0.86;
/** Plate rim allowance, in mask pixels. */
const RIM = 7;

/**
 * Finds the dish in a square photo (MASK_SIZE x MASK_SIZE RGBA). Uses transparency when the
 * photo has it, otherwise separates the bright, colourful subject from the background. If
 * the result is implausible it falls back to a plate-shaped ellipse, which suits any
 * centred dish.
 */
export function findSilhouette(rgba: Uint8ClampedArray): Silhouette {
  let transparent = 0;
  for (let i = 0; i < N * N; i += 1) if ((rgba[i * 4 + 3] ?? 255) < 128) transparent += 1;
  if (transparent > N * N * 0.03) {
    const mask = new Float32Array(N * N);
    for (let i = 0; i < N * N; i += 1) mask[i] = (rgba[i * 4 + 3] ?? 0) / 255;
    return { source: 'alpha', mask };
  }

  const solid = segment(rgba);
  return solid
    ? { source: 'segmented', mask: feather(solid) }
    : { source: 'ellipse', mask: feather(ellipse()) };
}

function segment(rgba: Uint8ClampedArray): Float32Array | null {
  const saliency = new Float32Array(N * N);
  for (let i = 0; i < N * N; i += 1) {
    const r = (rgba[i * 4] ?? 0) / 255;
    const g = (rgba[i * 4 + 1] ?? 0) / 255;
    const b = (rgba[i * 4 + 2] ?? 0) / 255;
    const light = 0.299 * r + 0.587 * g + 0.114 * b;
    // Food is warm or green; blue-leaning colour is almost always cloth, slate or glass.
    const warmth = Math.max(0, Math.max(r, g) - b);
    const x = ((i % N) + 0.5) / N - 0.5;
    const y = (Math.floor(i / N) + 0.5) / N - 0.5;
    const centred = Math.exp(-(x * x + y * y) / 0.16);
    saliency[i] = (light * 0.6 + warmth) * (0.25 + 0.75 * centred);
  }

  const smooth = blur(blur(saliency, 2), 2);
  const threshold = otsu(smooth) * 0.85;
  let solid: Float32Array = smooth.map((value) => (value > threshold ? 1 : 0));
  // Close small gaps, then trim thin spurs.
  solid = morph(morph(solid, 4, true), 4, false);
  solid = morph(morph(solid, 3, false), 3, true);
  // Saliency finds the food; grow outwards to take in the rim of its plate or bowl.
  solid = morph(fillHoles(largestRegion(solid)), RIM, true);
  solid = blur(blur(solid, RIM), RIM).map((value) => (value > 0.5 ? 1 : 0));

  const area = solid.reduce((sum, value) => sum + value, 0) / (N * N);
  return area >= MIN_AREA && area <= MAX_AREA ? solid : null;
}

function ellipse(): Float32Array {
  return new Float32Array(N * N).map((_, i) => {
    const x = ((i % N) + 0.5) / N - 0.5;
    const y = (Math.floor(i / N) + 0.5) / N - 0.5;
    return (x * x) / 0.1936 + (y * y) / 0.1764 <= 1 ? 1 : 0;
  });
}

/** Softens edges, including where the dish is cut off by the photo's own border. */
function feather(solid: Float32Array): Float32Array {
  const soft = blur(blur(morph(solid, 2, false), 3), 2);
  return soft.map((value, i) => {
    const x = i % N;
    const y = Math.floor(i / N);
    const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
    return value * Math.min(1, edge / 6);
  });
}

/** Runs a 1D kernel along rows, then along columns. */
function separable(
  input: Float32Array,
  kernel: (sample: (offset: number) => number) => number,
): Float32Array {
  const clamp = (value: number) => Math.min(N - 1, Math.max(0, value));
  const rows = input.map((_, i) => {
    const row = Math.floor(i / N) * N;
    return kernel((offset) => input[row + clamp((i % N) + offset)] ?? 0);
  });
  return rows.map((_, i) =>
    kernel((offset) => rows[clamp(Math.floor(i / N) + offset) * N + (i % N)] ?? 0),
  );
}

function blur(input: Float32Array, radius: number): Float32Array {
  return separable(input, (sample) => {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += sample(k);
    return sum / (radius * 2 + 1);
  });
}

/** Dilates (grow) or erodes (shrink) with a square kernel. */
function morph(input: Float32Array, radius: number, grow: boolean): Float32Array {
  const pick = grow ? Math.max : Math.min;
  return separable(input, (sample) => {
    let best = sample(0);
    for (let k = -radius; k <= radius; k += 1) best = pick(best, sample(k));
    return best;
  });
}

/** Threshold that best splits the values into two groups. */
function otsu(values: Float32Array): number {
  const bins = 64;
  const max = values.reduce((a, b) => Math.max(a, b), 0) || 1;
  const histogram = new Array<number>(bins).fill(0);
  for (const value of values) {
    const bin = Math.min(bins - 1, Math.floor((value / max) * bins));
    histogram[bin] = (histogram[bin] ?? 0) + 1;
  }
  const totalSum = histogram.reduce((sum, count, bin) => sum + count * bin, 0);
  let below = 0;
  let belowSum = 0;
  let bestScore = -1;
  let bestBin = 0;
  histogram.forEach((count, bin) => {
    below += count;
    belowSum += count * bin;
    const above = values.length - below;
    if (below === 0 || above === 0) return;
    const gap = belowSum / below - (totalSum - belowSum) / above;
    const score = below * above * gap * gap;
    if (score > bestScore) {
      bestScore = score;
      bestBin = bin;
    }
  });
  return ((bestBin + 1) / bins) * max;
}

/** Every 4-connected region of cells where `solid` equals `wanted`. */
function regions(solid: Float32Array, wanted: number): number[][] {
  const seen = new Uint8Array(N * N);
  const found: number[][] = [];
  for (let start = 0; start < N * N; start += 1) {
    if (seen[start] || solid[start] !== wanted) continue;
    seen[start] = 1;
    const region = [start];
    for (let head = 0; head < region.length; head += 1) {
      const cell = region[head] ?? 0;
      const x = cell % N;
      const neighbours = [cell - N, cell + N, x > 0 ? cell - 1 : -1, x < N - 1 ? cell + 1 : -1];
      for (const next of neighbours) {
        if (next < 0 || next >= N * N || seen[next] || solid[next] !== wanted) continue;
        seen[next] = 1;
        region.push(next);
      }
    }
    found.push(region);
  }
  return found;
}

function largestRegion(solid: Float32Array): Float32Array {
  const largest = regions(solid, 1).reduce<number[]>((a, b) => (b.length > a.length ? b : a), []);
  const out = new Float32Array(N * N);
  for (const cell of largest) out[cell] = 1;
  return out;
}

function fillHoles(solid: Float32Array): Float32Array {
  const out = solid.slice();
  for (const region of regions(solid, 0)) {
    const touchesEdge = region.some((cell) => {
      const x = cell % N;
      return x === 0 || x === N - 1 || cell < N || cell >= N * (N - 1);
    });
    if (!touchesEdge) for (const cell of region) out[cell] = 1;
  }
  return out;
}

/** Square crop, in 0..1 photo coordinates, that centres the dish and fills the frame. */
export function frameDish(mask: Float32Array): { left: number; top: number; size: number } {
  let [minX, minY, maxX, maxY] = [N, N, 0, 0];
  mask.forEach((value, i) => {
    if (value < 0.5) return;
    minX = Math.min(minX, i % N);
    maxX = Math.max(maxX, i % N);
    minY = Math.min(minY, Math.floor(i / N));
    maxY = Math.max(maxY, Math.floor(i / N));
  });
  if (maxX <= minX) return { left: 0, top: 0, size: 1 };
  const size = Math.min(1, (Math.max(maxX - minX, maxY - minY) * 1.1) / N);
  const place = (min: number, max: number) => (min + max + 1) / 2 / N - size / 2;
  return { left: place(minX, maxX), top: place(minY, maxY), size };
}

export interface CubeTargets {
  /** x, y, z per cube; x and y in -0.5..0.5. */
  positions: Float32Array;
  colours: Float32Array;
  /** Edge length of one block in the same units. */
  cell: number;
}

/**
 * Assigns every cube a block of the dish. Blocks tile the silhouette on a grid sized so the
 * front face uses most cubes; the rest thicken the body behind it.
 */
export function buildTargets(
  rgba: Uint8ClampedArray,
  mask: Float32Array,
  count: number,
  random: () => number,
): CubeTargets {
  const solid = mask.map((value) => (value > 0.5 ? 1 : 0));
  const area = Math.max(0.01, solid.reduce((sum, value) => sum + value, 0) / (N * N));
  const cells = Math.max(8, Math.floor(Math.sqrt((count * 0.8) / area)));
  const height = blur(blur(blur(solid, 6), 6), 4);
  const pixelOf = (block: number) => {
    const px = Math.floor((((block % cells) + 0.5) / cells) * N);
    const py = Math.floor(((Math.floor(block / cells) + 0.5) / cells) * N);
    return py * N + px;
  };

  const front: number[] = [];
  for (let block = 0; block < cells * cells; block += 1) {
    if (solid[pixelOf(block)] === 1) front.push(block);
  }

  // Shuffle so neighbours on the dish come from all over the QR.
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
  }

  const cell = 1 / cells;
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  order.forEach((cube, slot) => {
    const onFront = slot < front.length;
    const block = front[onFront ? slot : Math.floor(random() * front.length)] ?? 0;
    const pixel = pixelOf(block);
    const r = (rgba[pixel * 4] ?? 0) / 255;
    const g = (rgba[pixel * 4 + 1] ?? 0) / 255;
    const b = (rgba[pixel * 4 + 2] ?? 0) / 255;
    const relief = (height[pixel] ?? 0) * 0.16 + (0.3 * r + 0.6 * g + 0.1 * b) * 0.05;

    positions[cube * 3] = ((block % cells) + 0.5) / cells - 0.5;
    positions[cube * 3 + 1] = 0.5 - (Math.floor(block / cells) + 0.5) / cells;
    positions[cube * 3 + 2] = onFront ? relief : relief - cell * (1 + random() * 2);
    colours[cube * 3] = r;
    colours[cube * 3 + 1] = g;
    colours[cube * 3 + 2] = b;
  });
  return { positions, colours, cell };
}
