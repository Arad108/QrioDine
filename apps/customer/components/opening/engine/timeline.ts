import type { Family } from '@/lib/reveal/families';
import { drag, rhythm, type Rhythm } from './curves';

/** Story beats in seconds. Everything, including the shaders, reads these: retime here only. */
export const BEATS = {
  // Act 1: ingredients become the logo
  spark: 0,
  ripple: 0.22,
  scatter: 0.4,
  hang: 0.74,
  vortex: 0.84,
  gather: 1.34,
  freeze: 1.52,
  dissolve: 1.6,
  lockup: 1.86,
  hold: 2.15,
  // Act 2: the logo becomes a dish
  crumble: 2.5,
  veilIn: 2.75,
  veilOut: 3.3,
  form: 4.0,
  colour: 4.55,
  refine: 4.85,
  name: 4.95,
  end: 5.45,
} as const;

export type Beat = 'brand' | 'choreography' | 'dish' | 'name' | 'done';

export function beatAt(time: number): Beat {
  if (time >= BEATS.end) return 'done';
  if (time >= BEATS.name) return 'name';
  if (time >= BEATS.form) return 'dish';
  if (time >= BEATS.crumble) return 'choreography';
  return 'brand';
}

/** How long the choreography may continue while a slow dish photo downloads. */
export const MAX_STALL_SECONDS = 4;

/** Waits just before the dish forms until the photo is ready; the motion clock keeps going. */
export function advanceStory(story: number, delta: number, dishReady: boolean): number {
  const next = story + delta;
  return dishReady || next < BEATS.form ? next : Math.max(story, BEATS.form - 0.001);
}

/** Ingredient spin: hang (slightly backwards), whip round, brake on the ring. */
export const INGREDIENT_RHYTHM: Rhythm = [
  [BEATS.scatter, 0],
  [BEATS.hang - 0.06, 0.1],
  [BEATS.vortex, 0.06],
  [1.06, 0.4],
  [BEATS.gather, 0.94],
  [BEATS.freeze, 1],
];

/** Seconds since the crumble -> phase. Each family accelerates, stops and reverses its own way. */
export const FAMILY_RHYTHMS: Record<Family, Rhythm> = {
  vortex: [[0, 0], [0.35, 0.9], [0.75, 2.3], [0.92, 2.36], [1.1, 2.1], [1.5, 3.9]],
  wave: [[0, 0], [0.4, 1.4], [0.66, 1.5], [1.02, 2.9], [1.22, 2.95], [1.5, 3.7]],
  burst: [[0, 0], [0.3, 1.3], [0.58, 1.46], [1, 1.52], [1.5, 2.3]],
  orbit: [[0, 0], [0.5, 0.7], [0.9, 2.4], [1.2, 3.7], [1.36, 3.78], [1.5, 3.78]],
  magnetic: [[0, 0], [0.32, 1.1], [0.52, 1.14], [0.82, 2.3], [1, 2.34], [1.32, 3.5], [1.5, 3.36]],
  fold: [[0, 0], [0.35, 0.95], [0.6, 1], [0.95, 1.95], [1.2, 2], [1.5, 2.9]],
};

const CHOREOGRAPHY_SECONDS = BEATS.form - BEATS.crumble;

/** Phase of a family's motion. Past the planned end it eases into a steady loop. */
export function familyPhase(family: Family, secondsSinceCrumble: number): number {
  const extra = Math.max(0, secondsSinceCrumble - CHOREOGRAPHY_SECONDS);
  return rhythm(FAMILY_RHYTHMS[family], secondsSinceCrumble) + extra * drag(extra, 3);
}
