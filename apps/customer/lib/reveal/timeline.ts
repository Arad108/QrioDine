/** Story beats in seconds. The shaders receive these as constants: change them only here. */
export const BEATS = {
  /** QR modules start to separate (the QR is whole and recognisable before this). */
  breakup: 0.5,
  /** Some cubes rush the viewer; the screen darkens around a food-shaped window. */
  veilIn: 0.95,
  veilOut: 1.6,
  /** Cubes leave the choreography and converge on the dish. */
  form: 3.0,
  /** Monochrome silhouette complete; colour starts to spread. */
  colour: 4.15,
  /** Blocks resolve into the photograph. */
  refine: 4.7,
  /** Restaurant name appears. */
  brand: 4.85,
  end: 5.7,
} as const;

export type Beat = 'qr' | 'choreography' | 'silhouette' | 'colour' | 'brand' | 'done';

export function beatAt(time: number): Beat {
  if (time >= BEATS.end) return 'done';
  if (time >= BEATS.brand) return 'brand';
  if (time >= BEATS.colour) return 'colour';
  if (time >= BEATS.form) return 'silhouette';
  if (time >= BEATS.breakup) return 'choreography';
  return 'qr';
}

/** How long the choreography may keep looping while a slow dish photo downloads. */
export const MAX_STALL_SECONDS = 4;

/**
 * Advances story time. Without a dish the story waits just before cubes converge,
 * while the motion clock keeps running so nothing on screen freezes.
 */
export function advanceStory(story: number, delta: number, dishReady: boolean): number {
  const next = story + delta;
  return dishReady || next < BEATS.form ? next : Math.max(story, BEATS.form - 0.001);
}
