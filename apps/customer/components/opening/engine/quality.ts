import type { Quality } from './engine';

/** Starting quality. The engine lowers the resolution itself if frames are still slow. */
export function chooseQuality(): Quality {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const modest = (navigator.hardwareConcurrency || 4) <= 4 || (memory !== undefined && memory <= 3);
  return modest
    ? { cubes: 3600, points: 180, maxPixelRatio: 1.5 }
    : { cubes: 5600, points: 340, maxPixelRatio: 2 };
}
