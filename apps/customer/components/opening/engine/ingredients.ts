import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Side,
} from 'three';
import { clamp01, drag, mix, rhythm, smooth, span, spring } from './curves';
import { BEATS, INGREDIENT_RHYTHM } from './timeline';

/** Order matters: the index is the KIND number in the ingredient shader. */
export const KINDS = [
  'tomato',
  'onion',
  'capsicum',
  'paneer',
  'mushroom',
  'herb',
  'spice',
  'sauce',
] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_SIDE: Partial<Record<Kind, Side>> = { herb: DoubleSide };

interface Character {
  count: number;
  size: readonly [number, number];
  /** Full turns in the vortex. */
  turns: number;
  tumble: number;
  /** Seconds it reacts late. Light pieces are quicker. */
  lag: number;
}

const CHARACTER: Record<Kind, Character> = {
  tomato: { count: 5, size: [0.27, 0.33], turns: 0.9, tumble: 1, lag: 0.05 },
  onion: { count: 6, size: [0.26, 0.34], turns: 1.15, tumble: 1.7, lag: 0.02 },
  capsicum: { count: 5, size: [0.27, 0.34], turns: 1, tumble: 1.3, lag: 0.03 },
  paneer: { count: 7, size: [0.17, 0.22], turns: 0.8, tumble: 0.9, lag: 0.06 },
  mushroom: { count: 4, size: [0.23, 0.28], turns: 0.9, tumble: 1.1, lag: 0.05 },
  herb: { count: 8, size: [0.22, 0.3], turns: 1.4, tumble: 2.2, lag: 0 },
  spice: { count: 26, size: [0.03, 0.055], turns: 1.7, tumble: 3, lag: 0 },
  sauce: { count: 34, size: [0.025, 0.07], turns: 2, tumble: 0, lag: 0 },
};

const lathe = (points: ReadonlyArray<readonly [number, number]>, segments: number) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    segments,
  );

/** All shapes are about one unit across. */
export function buildGeometry(kind: Kind): BufferGeometry {
  switch (kind) {
    case 'tomato':
      // A thick slice with a rounded skin edge, facing the viewer.
      return lathe(
        [[0, -0.1], [0.4, -0.1], [0.46, -0.085], [0.5, -0.04], [0.5, 0.04], [0.46, 0.085], [0.4, 0.1], [0, 0.1]],
        40,
      ).rotateX(Math.PI / 2);
    case 'onion':
      return new TorusGeometry(0.4, 0.085, 8, 26, 2.3).rotateZ(-1.15).translate(-0.2, 0, 0).scale(1, 1, 1.5);
    case 'capsicum': {
      const points = Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2;
        const r = 0.39 * (1 + 0.15 * Math.cos(a * 3) + 0.03 * Math.sin(a * 2));
        return new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
      });
      return new TubeGeometry(new CatmullRomCurve3(points, true), 60, 0.06, 8, true).scale(1, 1, 2);
    }
    case 'paneer':
      return roundedBox(0.17);
    case 'mushroom':
      return lathe(
        [
          [0, -0.5], [0.13, -0.49], [0.15, -0.4], [0.13, -0.15], [0.15, -0.03], [0.42, -0.06],
          [0.5, 0.02], [0.48, 0.16], [0.38, 0.31], [0.22, 0.4], [0, 0.43],
        ],
        28,
      );
    case 'herb':
      return coriander();
    case 'spice':
      return new IcosahedronGeometry(0.5, 1);
    case 'sauce':
      return new SphereGeometry(0.5, 12, 8);
  }
}

function roundedBox(radius: number): BufferGeometry {
  const box = new BoxGeometry(1, 0.9, 1, 8, 8, 8);
  const position = box.getAttribute('position');
  const normal = box.getAttribute('normal');
  const max = new Vector3(0.5, 0.45, 0.5).subScalar(radius);
  const min = max.clone().negate();
  const point = new Vector3();
  const core = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    core.copy(point).clamp(min, max);
    point.sub(core).normalize();
    normal.setXYZ(i, point.x, point.y, point.z);
    core.addScaledVector(point, radius);
    position.setXYZ(i, core.x, core.y, core.z);
  }
  return box;
}

/** Three lobed leaflets on a stalk, gently cupped. */
function coriander(): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const steps = 30;
  const leaflet = (angle: number, size: number) => {
    const cx = Math.cos(angle) * 0.24;
    const cy = Math.sin(angle) * 0.24 - 0.05;
    const centre = positions.length / 3;
    positions.push(cx, cy, 0.05);
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const r = size * (1 + 0.3 * Math.cos(a * 5) + 0.1 * Math.cos(a * 10)) * (1 + 0.18 * Math.cos(a));
      const x = cx + Math.cos(a + angle) * r;
      const y = cy + Math.sin(a + angle) * r;
      positions.push(x, y, 0.05 - 0.3 * (x * x + y * y) + 0.02 * Math.cos(a * 5));
      if (i > 0) index.push(centre, centre + i, centre + i + 1);
    }
  };
  leaflet(Math.PI / 2, 0.2);
  leaflet(Math.PI / 2 + 1.75, 0.17);
  leaflet(Math.PI / 2 - 1.75, 0.17);
  const stalk = positions.length / 3;
  positions.push(-0.018, -0.5, -0.06, 0.018, -0.5, -0.06, 0.014, 0.08, 0.04, -0.014, 0.08, 0.04);
  index.push(stalk, stalk + 1, stalk + 2, stalk, stalk + 2, stalk + 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export interface Piece {
  kind: Kind;
  size: number;
  /** Angle on the ring where it lands. */
  slot: number;
  /** How far out it is thrown. */
  reach: number;
  /** How far from the ring's line it rests. */
  rest: number;
  depth: number;
  turns: number;
  axis: Vector3;
  startAngle: number;
  tumble: number;
  delay: number;
  bend: number;
  wobble: number;
}

/** The cast, in KINDS order. Everything random is decided here, from the seed. */
export function castPieces(random: () => number): Piece[] {
  const between = (min: number, max: number) => min + random() * (max - min);
  const isSolid = (kind: Kind) => kind !== 'spice' && kind !== 'sauce';
  const solids = KINDS.filter(isSolid).reduce((sum, kind) => sum + CHARACTER[kind].count, 0);
  // Spread each kind round the ring instead of bunching it.
  const slots = Array.from({ length: solids }, (_, i) => i);
  for (let i = solids - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [slots[i], slots[j]] = [slots[j] ?? 0, slots[i] ?? 0];
  }

  return KINDS.flatMap((kind) => {
    const { count, size, turns, tumble, lag } = CHARACTER[kind];
    const solid = isSolid(kind);
    return Array.from({ length: count }, (): Piece => {
      const near = solid && random() < 0.16;
      const slot = solid ? ((slots.pop() ?? 0) + between(-0.2, 0.2)) / solids : random();
      return {
        kind,
        size: between(...size),
        slot: slot * Math.PI * 2,
        reach: between(0.62, 1.35),
        rest: solid ? between(-0.05, 0.07) : between(-0.14, 0.2),
        depth: near ? between(2.6, 4) : between(-1.4, 1.3),
        turns: turns * between(0.85, 1.2),
        axis: new Vector3(between(-1, 1), between(-1, 1), between(-0.6, 0.6)).normalize(),
        startAngle: between(0, Math.PI * 2),
        tumble: tumble * between(0.7, 1.3) * (random() < 0.5 ? -1 : 1),
        delay: lag + between(0, 0.07),
        bend: between(-0.5, 0.5),
        wobble: between(0.6, 1.4),
      };
    });
  });
}

export interface Pose {
  position: Vector3;
  rotation: Quaternion;
  scale: Vector3;
  /** 0 = natural colour, 1 = brand teal. */
  teal: number;
  /** 0 = whole, 1 = gone. */
  eroded: number;
}

export const createPose = (): Pose => ({
  position: new Vector3(),
  rotation: new Quaternion(),
  scale: new Vector3(),
  teal: 0,
  eroded: 0,
});

const LONG_AXIS = new Vector3(0, 1, 0);
const heading = new Vector3();

/** Where a piece is at `time`, around a ring of `ringRadius` centred on the origin. */
export function posePiece(piece: Piece, time: number, ringRadius: number, out: Pose): Pose {
  place(piece, time, ringRadius, out.position);

  const age = time - BEATS.scatter - piece.delay;
  const gathered = smooth(span(time, BEATS.gather, BEATS.freeze));
  // The change to teal runs round the ring rather than happening everywhere at once.
  const round = piece.slot / (Math.PI * 2);
  const front = smooth(span(time, BEATS.dissolve - 0.06, BEATS.lockup - 0.08) * 1.5 - round * 0.5);
  let size = piece.size * drag(age, 13) * mix(1, 0.8, gathered);

  if (piece.kind === 'sauce') {
    // Droplets stretch along their path while fast, and are round again when they stop.
    place(piece, time + 0.016, ringRadius, heading);
    const speed = heading.sub(out.position).length() / 0.016;
    const stretch = 1 + Math.min(2.4, speed * 0.22);
    size *= 1 - 0.75 * smooth(span(time, BEATS.gather + 0.08, BEATS.dissolve + 0.1));
    if (speed > 0.01) out.rotation.setFromUnitVectors(LONG_AXIS, heading.normalize());
    out.scale.set(size / Math.sqrt(stretch), size * stretch, size / Math.sqrt(stretch));
  } else {
    // Tumbling follows the same phases as travel, so a freeze really stops the piece.
    const spin = rhythm(INGREDIENT_RHYTHM, time - piece.delay);
    const turn = piece.startAngle + piece.tumble * (1.5 * drag(age, 7) + 4.6 * spin);
    out.rotation.setFromAxisAngle(piece.axis, turn);
    out.scale.setScalar(size * (1 - 0.35 * front));
  }
  out.teal = clamp01(front * 1.9);
  out.eroded = clamp01(front * 1.7 - 0.65);
  return out;
}

function place(piece: Piece, time: number, ringRadius: number, out: Vector3): void {
  const thrown = drag(time - BEATS.scatter - piece.delay, piece.kind === 'sauce' ? 12 : 7.5);
  const spin = rhythm(INGREDIENT_RHYTHM, time - piece.delay);
  const landedFor = time - BEATS.gather - piece.delay * 0.8;
  // The vortex draws everything in before the final snap.
  const drawIn = smooth(span(time, BEATS.vortex, BEATS.gather)) * 0.3;
  // Neighbours knock each other as they land.
  const bump =
    landedFor > 0 ? 0.07 * piece.wobble * Math.exp(-landedFor * 13) * Math.sin(landedFor * 46) : 0;
  const radius = mix(piece.reach * thrown * (1 - drawIn), ringRadius + piece.rest, spring(landedFor, 15, 19)) + bump;
  const sway = piece.wobble * 0.05 * Math.sin(time * 5 + piece.slot) * (1 - smooth(span(time, BEATS.gather, BEATS.freeze)));
  const angle = piece.slot + (1 - spin) * piece.turns * Math.PI * 2 + piece.bend * (1 - thrown) + sway;

  // Tall scatter to suit a phone, round by the time it meets the ring.
  const tall = mix(1.55, 1, smooth(span(time, BEATS.vortex, BEATS.gather + 0.05)));
  // The spiral leans away from the viewer, then stands upright for the logo.
  const lean =
    0.75 *
    smooth(span(time, BEATS.hang, BEATS.vortex + 0.2)) *
    (1 - smooth(span(time, BEATS.gather - 0.1, BEATS.gather + 0.1)));
  const depth = piece.depth * thrown * (1 - smooth(span(time, BEATS.vortex, BEATS.gather + 0.06)));
  const y = Math.sin(angle) * radius;
  out.set(Math.cos(angle) * radius, y * tall * Math.cos(lean), depth + y * Math.sin(lean));
}
