import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { rhythm, spring } from '@/components/opening/engine/curves';
import { castPieces, createPose, KINDS, posePiece } from '@/components/opening/engine/ingredients';
import { LOGO_SIZE, partAt, Q, sampleLogo } from '@/components/opening/engine/logo';
import {
  advanceStory,
  beatAt,
  BEATS,
  FAMILY_RHYTHMS,
  familyPhase,
} from '@/components/opening/engine/timeline';
import { FAMILIES } from '@/lib/reveal/families';
import { createRandom } from '@/lib/reveal/random';

describe('timeline', () => {
  it('plays its beats in order and opens the menu within six seconds', () => {
    const times = Object.values(BEATS);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(BEATS.end).toBeLessThanOrEqual(6);
    expect([0, 3, 4.2, 5, 6].map(beatAt)).toEqual(['brand', 'choreography', 'dish', 'name', 'done']);
  });

  it('holds the finished logo still, and forms the dish before colouring it', () => {
    expect(BEATS.crumble - BEATS.hold).toBeGreaterThanOrEqual(0.3);
    expect(BEATS.form).toBeLessThan(BEATS.colour);
    expect(BEATS.colour).toBeLessThan(BEATS.refine);
  });

  it('waits for a slow photo, then continues', () => {
    const waiting = advanceStory(BEATS.form - 0.01, 0.1, false);
    expect(waiting).toBeLessThan(BEATS.form);
    expect(advanceStory(waiting, 0.1, false)).toBe(waiting);
    expect(advanceStory(waiting, 0.1, true)).toBeGreaterThan(BEATS.form);
  });
});

describe('rhythm', () => {
  it('freezes on flat stretches and runs backwards on falling ones', () => {
    const keys = [[0, 0], [1, 2], [2, 2], [3, 1]] as const;
    expect(rhythm(keys, 1.5)).toBeCloseTo(2);
    expect(rhythm(keys, 2.6)).toBeLessThan(rhythm(keys, 2.3));
    expect(rhythm(keys, 9)).toBe(1);
  });

  it.each(FAMILIES)('%s clearly varies its speed and keeps going while waiting', (family) => {
    const speeds = Array.from({ length: 140 }, (_, i) => (familyPhase(family, (i + 1) / 100) - familyPhase(family, i / 100)) * 100);
    expect(Math.max(...speeds)).toBeGreaterThan(3);
    expect(Math.min(...speeds)).toBeLessThan(0.5);
    expect(familyPhase(family, 5)).toBeGreaterThan(familyPhase(family, 3));
  });

  it('gives every family its own rhythm', () => {
    expect(new Set(Object.values(FAMILY_RHYTHMS).map((keys) => JSON.stringify(keys))).size).toBe(6);
  });

  it('springs overshoot, then settle', () => {
    const values = Array.from({ length: 100 }, (_, i) => spring(i / 100));
    expect(Math.max(...values)).toBeGreaterThan(1.05);
    expect(spring(1.5)).toBeCloseTo(1, 3);
  });
});

describe('ingredients', () => {
  const cast = castPieces(createRandom(5));
  const radiusAt = (time: number) =>
    cast
      .filter(({ kind }) => kind !== 'spice' && kind !== 'sauce')
      .map((piece) => {
        const { position } = posePiece(piece, time, 0.6, createPose());
        return Math.hypot(position.x, position.y);
      });

  it('replays from a seed and includes every kind', () => {
    expect(castPieces(createRandom(5))).toEqual(cast);
    expect(new Set(cast.map(({ kind }) => kind)).size).toBe(KINDS.length);
  });

  it('gathers every solid piece on the ring by the freeze', () => {
    for (const radius of radiusAt(BEATS.dissolve)) {
      expect(radius).toBeGreaterThan(0.45);
      expect(radius).toBeLessThan(0.75);
    }
  });

  it('is gone before the logo is shown', () => {
    for (const piece of cast) {
      if (piece.kind === 'sauce') continue;
      expect(posePiece(piece, BEATS.lockup, 0.6, createPose()).eroded).toBeGreaterThan(0.99);
    }
  });
});

describe('logo', () => {
  // sharp ships with Next.js.
  const sharp = createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp');
  const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  const read = async (path: string): Promise<Buffer> =>
    sharp(file(path)).flatten({ background: '#080d13' }).resize(...LOGO_SIZE).removeAlpha().raw().toBuffer();

  it('matches the official logo file', async () => {
    const [official, ours] = await Promise.all([
      read('../../../docs/assets/qriodine-logo.png'),
      read('../public/opening/logo.webp'),
    ]);
    const error = official.reduce((sum, value, i) => sum + (value - (ours[i] ?? 0)) ** 2, 0);
    // The rest is the official file's own blur: it is a small, compressed picture.
    expect(Math.sqrt(error / official.length) / 255).toBeLessThan(0.085);
  });

  it('places cubes only on the artwork, in its colours', async () => {
    const [width, height] = LOGO_SIZE;
    const data: Buffer = await sharp(file('../public/opening/logo.webp')).resize(width, height).ensureAlpha().raw().toBuffer();
    const rgba = new Uint8ClampedArray(data);
    const { homes, parts } = sampleLogo(rgba, 1, 2000, createRandom(1));
    for (let i = 0; i < 2000; i += 1) {
      const pixel = Math.floor(homes[i * 2 + 1] ?? 0) * width + Math.floor(homes[i * 2] ?? 0);
      expect(rgba[pixel * 4 + 3]).toBeGreaterThanOrEqual(160);
    }
    expect(new Set(parts)).toEqual(new Set([0, 1]));
    expect([partAt(...Q.centre), partAt(250, 92), partAt(100, 220)]).toEqual([0, 1, 1]);
  });
});
