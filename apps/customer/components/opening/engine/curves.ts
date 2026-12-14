/** Easing and timing helpers. All are pure functions, so any moment can be replayed. */

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 before `from`, 1 after `to`, linear between. */
export const span = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from));

export const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Launches instantly and coasts to a stop, like something thrown through thick air. */
export const drag = (age: number, strength: number): number => (age <= 0 ? 0 : 1 - Math.exp(-age * strength));

/** Damped spring from 0 to 1: overshoots, then settles. `age` in seconds. */
export const spring = (age: number, stiffness = 11, wobble = 17): number =>
  age <= 0 ? 0 : 1 - Math.exp(-age * stiffness) * Math.cos(age * wobble);

/** [time, phase] pairs in increasing time. */
export type Rhythm = ReadonlyArray<readonly [number, number]>;

/**
 * Maps time to phase through the keys. Flat stretches are freezes and falling ones are
 * reverse motion. The curve never strays outside neighbouring keys, so a freeze stays frozen.
 */
export function rhythm(keys: Rhythm, time: number): number {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) return 0;
  if (time <= first[0]) return first[1];
  if (time >= last[0]) return last[1];

  const i = keys.findIndex(([t]) => t > time) - 1;
  const slope = (k: number): number => {
    const a = keys[k];
    const b = keys[k + 1];
    return a && b ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  };
  // Tangent at a key: zero at turning points, otherwise the harmonic mean of both sides.
  const tangent = (k: number): number => {
    const before = slope(k - 1);
    const after = slope(k);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  const [t0, p0] = keys[i] ?? first;
  const [t1, p1] = keys[i + 1] ?? last;
  const h = t1 - t0;
  const x = (time - t0) / h;
  const x2 = x * x;
  const x3 = x2 * x;
  return (
    p0 * (2 * x3 - 3 * x2 + 1) +
    p1 * (3 * x2 - 2 * x3) +
    h * (tangent(i) * (x3 - 2 * x2 + x) + tangent(i + 1) * (x3 - x2))
  );
}
