import { describe, expect, it } from 'vitest';
import type { Menu, MenuItem } from '@/lib/api';
import { chooseMotion, FAMILIES } from '@/lib/reveal/families';
import { layoutQr } from '@/lib/reveal/qr-layout';
import { createRandom } from '@/lib/reveal/random';
import { buildTargets, findSilhouette, frameDish, MASK_SIZE } from '@/lib/reveal/silhouette';
import { advanceStory, beatAt, BEATS } from '@/lib/reveal/timeline';
import { selectDish } from '@/lib/select-dish';

const N = MASK_SIZE;
const image = (pixel: (x: number, y: number) => [number, number, number, number]) => {
  const rgba = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i += 1) rgba.set(pixel(i % N, Math.floor(i / N)), i * 4);
  return rgba;
};
const disc = (x: number, y: number, radius: number) => Math.hypot(x - N / 2, y - N / 2) < radius;
const area = (mask: Float32Array) => mask.filter((v) => v > 0.5).length / (N * N);

describe('timeline', () => {
  it('runs 5-6 seconds with silhouette before colour before branding', () => {
    expect(BEATS.end).toBeGreaterThanOrEqual(5);
    expect(BEATS.end).toBeLessThanOrEqual(6);
    const order = [0, 1, 3.5, 4.3, 5, 6].map(beatAt);
    expect(order).toEqual(['qr', 'choreography', 'silhouette', 'colour', 'brand', 'done']);
    expect(BEATS.form - BEATS.breakup).toBeGreaterThan(2);
  });

  it('waits for a slow dish before forming it, then continues', () => {
    expect(advanceStory(1, 0.1, false)).toBeCloseTo(1.1);
    const waiting = advanceStory(BEATS.form - 0.01, 0.1, false);
    expect(waiting).toBeLessThan(BEATS.form);
    expect(advanceStory(waiting, 0.1, false)).toBe(waiting);
    expect(advanceStory(waiting, 0.1, true)).toBeGreaterThan(BEATS.form);
  });
});

describe('seeded motion', () => {
  it('replays exactly from a seed and reaches all six families', () => {
    expect(chooseMotion(createRandom(42))).toEqual(chooseMotion(createRandom(42)));
    const seen = new Set(Array.from({ length: 200 }, (_, seed) => chooseMotion(createRandom(seed)).family));
    expect([...seen].sort()).toEqual([...FAMILIES].sort());
  });

  it('can force a family', () => expect(chooseMotion(createRandom(1), 'fold').family).toBe('fold'));
});

describe('QR layout', () => {
  it('keeps the quiet zone light and the finder pattern dark', () => {
    const { side, tones, positions } = layoutQr('https://example.test/q/abc', 2);
    expect(tones).toHaveLength(side * side);
    expect(positions).toHaveLength(side * side * 2);
    expect(tones.slice(0, side * 4).every((tone) => tone === 1)).toBe(true);
    expect(tones[4 * side + 4]).toBe(0);
  });
});

describe('silhouette', () => {
  it('uses transparency when present', () => {
    const result = findSilhouette(image((x, y) => [200, 100, 50, disc(x, y, 40) ? 255 : 0]));
    expect(result.source).toBe('alpha');
    expect(area(result.mask)).toBeCloseTo((Math.PI * 1600) / (N * N), 1);
  });

  it('separates a warm dish from a dark background', () => {
    const result = findSilhouette(image((x, y) => (disc(x, y, 42) ? [210, 110, 40, 255] : [12, 16, 24, 255])));
    expect(result.source).toBe('segmented');
    expect(result.mask[(N / 2) * N + N / 2]).toBeGreaterThan(0.9);
    expect(result.mask[3 * N + 3]).toBeLessThan(0.1);
  });

  it('falls back to a plate shape when nothing stands out', () => {
    expect(findSilhouette(image(() => [0, 0, 0, 255])).source).toBe('ellipse');
  });

  it('frames the dish so it is centred and fills the square', () => {
    const { mask } = findSilhouette(image((x, y) => [200, 100, 50, disc(x - 20, y, 30) ? 255 : 0]));
    const { left, top, size } = frameDish(mask);
    expect(left + size / 2).toBeCloseTo(0.5 + 20 / N, 1);
    expect(top + size / 2).toBeCloseTo(0.5, 1);
    expect(size).toBeCloseTo((60 * 1.1) / N, 1);
  });

  it('places every cube on the dish with its colour', () => {
    const rgba = image((x, y) => (disc(x, y, 42) ? [210, 110, 40, 255] : [12, 16, 24, 255]));
    const { mask } = findSilhouette(rgba);
    const { positions, colours, cell } = buildTargets(rgba, mask, 5000, createRandom(7));
    const blocks = new Set<string>();
    for (let i = 0; i < 5000; i += 1) {
      const [x = 0, y = 0] = positions.slice(i * 3, i * 3 + 2);
      const radius = Math.hypot(x, y);
      expect(radius).toBeLessThan(0.45); // dish plus a small rim allowance
      if (radius < 0.3) expect(colours[i * 3]).toBeCloseTo(210 / 255, 1);
      blocks.add(`${Math.floor((x + 0.5) / cell)},${Math.floor((y + 0.5) / cell)}`);
    }
    expect(blocks.size).toBeGreaterThan(3500); // most cubes tile the front without overlapping
  });
});

describe('dish selection', () => {
  const item = (id: string, over: Partial<MenuItem> = {}): MenuItem => ({
    id, name: id, description: null, price: '1.00', imageUrl: '/x.webp', dietaryType: null,
    isAvailable: true, isSpecial: false, featuredWeight: 1, variantGroups: [], addonGroups: [], ...over,
  });
  const menu = (...items: MenuItem[]): Menu => ({
    currency: 'INR',
    categories: [{ id: 'c', name: 'c', description: null, items }],
  });

  it('never features sold-out, photo-less or opted-out dishes', () => {
    const only = menu(
      item('sold-out', { isAvailable: false }),
      item('no-photo', { imageUrl: null }),
      item('opted-out', { featuredWeight: 0 }),
    );
    expect(selectDish(only, null, () => 0.5)).toBeNull();
  });

  it('follows weights', () => {
    const random = createRandom(3);
    const choices = menu(item('a', { featuredWeight: 9 }), item('b'));
    const picks = Array.from({ length: 2000 }, () => selectDish(choices, null, random)?.id);
    expect(picks.filter((id) => id === 'a').length / 2000).toBeCloseTo(0.9, 1);
  });

  it('avoids an immediate repeat unless it is the only dish', () => {
    expect(selectDish(menu(item('a', { featuredWeight: 99 }), item('b')), 'a', () => 0)?.id).toBe('b');
    expect(selectDish(menu(item('a')), 'a', () => 0)?.id).toBe('a');
  });
});
