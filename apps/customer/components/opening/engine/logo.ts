/**
 * The official logo, in pixels of docs/assets/qriodine-logo.png (315 x 291). The picture is
 * public/opening/logo.webp; this file only says where its parts are, so they can move.
 */
export const LOGO_SRC = '/opening/logo.webp';
export const LOGO_SIZE = [315, 291] as const;

/** Middle and width of the visible artwork. */
export const LOGO_CENTRE = [154.5, 152.5] as const;
export const LOGO_LEFT = 13.7;
export const LOGO_WIDTH = 281;

/** The Q: a very slightly tall ring. Ingredients land on it and the QR code sits inside it. */
export const Q = { centre: [116.83, 93], radii: [53.33, 56], half: 9.1 } as const;
/** The finger pointing at the QR code, tip first. */
export const POINTER = { tip: [129.2, 107], end: [176.3, 157] } as const;
/** Middle of the D's curve. */
export const D_CENTRE = [192, 92.5] as const;
/** left, top, width, height */
export const MARK_RECT = [45, 18, 220, 160] as const;
export const TYPE_RECT = [0, 180, 315, 111] as const;

export const COLOURS = {
  teal: [0, 194, 184],
  aqua: [73, 224, 210],
} as const;

/** 0 = Q, QR code and pointer, which form first; 1 = the D and the lettering, which follow. */
export function partAt(x: number, y: number): 0 | 1 {
  if (y >= TYPE_RECT[1]) return 1;
  const ring = Math.hypot((x - Q.centre[0]) / (Q.radii[0] + Q.half), (y - Q.centre[1]) / (Q.radii[1] + Q.half));
  const { tip, end } = POINTER;
  const [dx, dy] = [end[0] - tip[0], end[1] - tip[1]];
  const along = Math.min(1, Math.max(0, ((x - tip[0]) * dx + (y - tip[1]) * dy) / (dx * dx + dy * dy)));
  const fromPointer = Math.hypot(x - tip[0] - dx * along, y - tip[1] - dy * along);
  return ring < 1.02 || fromPointer < 12 ? 0 : 1;
}

export interface LogoPoints {
  /** x, y per cube in logo pixels. */
  homes: Float32Array;
  /** r, g, b per cube, 0..1. */
  colours: Float32Array;
  parts: Float32Array;
}

/**
 * Scatters cubes evenly over the artwork and gives each the colour beneath it.
 * `rgba` is the logo drawn at `scale` times its size.
 */
export function sampleLogo(
  rgba: Uint8ClampedArray,
  scale: number,
  count: number,
  random: () => number,
): LogoPoints {
  const [width, height] = LOGO_SIZE;
  const inked: { mark: number[]; type: number[] } = { mark: [], type: [] };
  for (let i = 0; i < width * scale * height * scale; i += 1) {
    if ((rgba[i * 4 + 3] ?? 0) < 160) continue;
    const y = Math.floor(i / (width * scale)) / scale;
    inked[y < TYPE_RECT[1] ? 'mark' : 'type'].push(i);
  }

  const points: LogoPoints = {
    homes: new Float32Array(count * 2),
    colours: new Float32Array(count * 3),
    parts: new Float32Array(count),
  };
  for (let cube = 0; cube < count; cube += 1) {
    const pool = cube < count * 0.62 ? inked.mark : inked.type;
    const pixel = pool[Math.floor(random() * pool.length)] ?? 0;
    const x = ((pixel % (width * scale)) + 0.5) / scale;
    const y = (Math.floor(pixel / (width * scale)) + 0.5) / scale;
    points.homes.set([x, y], cube * 2);
    points.colours.set([0, 1, 2].map((c) => (rgba[pixel * 4 + c] ?? 0) / 255), cube * 3);
    points.parts[cube] = partAt(x, y);
  }
  return points;
}
