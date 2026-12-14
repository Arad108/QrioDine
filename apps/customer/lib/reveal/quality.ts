/** Cubes along each side of a QR module: about 5,000-9,000 cubes in all. */
export const CUBES_PER_MODULE = 2;

/** Starting resolution cap. The engine lowers it itself if frames are still slow. */
export function maxPixelRatio(): number {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const modest = (navigator.hardwareConcurrency || 4) <= 4 || (memory !== undefined && memory <= 3);
  return modest ? 1.5 : 2;
}
