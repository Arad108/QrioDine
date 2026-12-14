export const FAMILIES = ['vortex', 'wave', 'burst', 'orbit', 'magnetic', 'fold'] as const;
export type Family = (typeof FAMILIES)[number];

export interface MotionParams {
  family: Family;
  /** +1 or -1. */
  direction: number;
  speed: number;
  /** Tilt of the whole formation, radians. */
  tilt: number;
  /** Size of the formation. */
  spread: number;
  /** Cube tumble rate. */
  tumble: number;
}

/** Varies each run within limits that keep the formation on a portrait screen. */
export function chooseMotion(random: () => number, forced?: Family): MotionParams {
  const between = (min: number, max: number) => min + random() * (max - min);
  const picked = FAMILIES[Math.floor(random() * FAMILIES.length)] ?? 'vortex';
  return {
    family: forced ?? picked,
    direction: random() < 0.5 ? -1 : 1,
    speed: between(0.85, 1.25),
    tilt: between(-0.35, 0.35),
    spread: between(0.88, 1.12),
    tumble: between(0.7, 1.4),
  };
}

export function isFamily(value: string | null | undefined): value is Family {
  return FAMILIES.includes(value as Family);
}
