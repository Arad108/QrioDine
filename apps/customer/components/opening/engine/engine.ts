import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  type IUniform,
  type Object3D,
  type Side,
} from 'three';
import type { DishAsset } from '@/lib/reveal/dish';
import { FAMILIES, type MotionParams } from '@/lib/reveal/families';
import { buildTargets } from '@/lib/reveal/silhouette';
import { clamp01, mix, smooth, span, spring } from './curves';
import { buildGeometry, castPieces, createPose, KIND_SIDE, KINDS, posePiece, type Piece } from './ingredients';
import { LOGO_CENTRE, LOGO_SIZE, LOGO_WIDTH, MARK_RECT, Q, sampleLogo, TYPE_RECT } from './logo';
import { quadVertex, screenVertex } from './shaders/common';
import { cubeFragment, cubeVertex } from './shaders/cubes';
import {
  ingredientFragment,
  ingredientVertex,
  pointFragment,
  pointVertex,
  sauceFragment,
  sauceVertex,
} from './shaders/food';
import { logoVertex, markFragment, sparkFragment, typeFragment } from './shaders/logo';
import { dishFragment, roomFragment, veilFragment } from './shaders/room';
import { advanceStory, beatAt, BEATS, familyPhase, MAX_STALL_SECONDS, type Beat } from './timeline';

const FIELD_OF_VIEW = 32;
const DISH_SIZE = 2.25;
/** World units that must stay visible on any screen. */
const MIN_WIDTH = 2.6;
const MIN_HEIGHT = 3.4;
/** The dish sits above the restaurant name; the logo sits nearer the middle. */
const DISH_LIFT = 0.28;
const LOGO_LIFT = 0.1;
/** World units per logo pixel, for the finished logo and for the large Q before it. */
const LOGO_SCALE = 2.06 / LOGO_WIDTH;
const EMBLEM_SCALE = 0.0112;
const RING_RADIUS = ((Q.radii[0] + Q.radii[1]) / 2) * EMBLEM_SCALE;
const SLOW_FRAME_MS = 24;

export interface Quality {
  cubes: number;
  points: number;
  maxPixelRatio: number;
}

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  /** The decoded picture at LOGO_SRC. */
  logo: HTMLImageElement;
  motion: MotionParams;
  random: () => number;
  quality: Quality;
  onBeat: (beat: Beat) => void;
  /** The photo never arrived, or the GPU gave up: go straight to the menu. */
  onAbort: (reason: 'stalled' | 'context-lost') => void;
}

export interface EngineStats {
  frames: number;
  averageMs: number;
  worstMs: number;
  cubes: number;
  pixelRatio: number;
}

/** Runs acts 1 and 2 on a canvas. The constructor throws if WebGL is unavailable. */
export class OpeningEngine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 60);
  /** Act 1 objects that live around the ring. */
  private readonly kitchen = new Group();
  private readonly stage = new Group();
  private readonly mark: Mesh;
  private readonly type: Mesh;
  private readonly spark: Mesh;
  private readonly cubes = new InstancedBufferGeometry();
  private readonly pieces: { mesh: InstancedMesh; fx: InstancedBufferAttribute; cast: Piece[] }[] = [];
  private readonly uniforms;
  private readonly resizeObserver: ResizeObserver;
  private readonly textures: Texture[] = [];
  private readonly pose = createPose();
  private readonly matrix = new Matrix4();
  private readonly corner = new Vector3();
  private waitingDish: DishAsset | null = null;
  private frame = 0;
  private lastTick = 0;
  private story = 0;
  private motion = 0;
  private stalled = 0;
  private distance = 10;
  private beat: Beat | null = null;
  private frameTimes: number[] = [];
  private pixelRatio: number;
  private stopped = false;

  constructor(private readonly options: EngineOptions) {
    const { canvas, logo, motion, random, quality } = options;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);

    const uniform = <T>(value: T): IUniform<T> => ({ value });
    this.uniforms = {
      uStory: uniform(0),
      uMotion: uniform(0),
      uPhase: uniform(0),
      uPhaseLate: uniform(0),
      uFamily: uniform(FAMILIES.indexOf(motion.family)),
      uDirection: uniform(motion.direction),
      uTilt: uniform(motion.tilt),
      uSpread: uniform(motion.spread),
      uTumble: uniform(motion.tumble),
      uEye: uniform(new Vector3()),
      uEmblem: uniform(new Vector3(0, 0, EMBLEM_SCALE)),
      uLogo: uniform(new Vector3(0, 0, LOGO_SCALE)),
      uRingRadius: uniform(RING_RADIUS),
      uSpark: uniform(0),
      uDraw: uniform(0),
      uBody: uniform(0),
      uCode: uniform(0),
      uPoint: uniform(0),
      uUnfurl: uniform(0),
      uRelief: uniform(1),
      uLogoArt: uniform<Texture | null>(null),
      uPhoto: uniform<Texture | null>(null),
      uHasDish: uniform(0),
      uDishSize: uniform(DISH_SIZE),
      uDishCell: uniform(0.02),
      uTones: uniform(new Vector2(0, 1)),
      uDishRect: uniform(new Vector4(0, 0, 1, 1)),
      uAspect: uniform(1),
      uHorizon: uniform(0),
      uWarmth: uniform(0),
      uPixels: uniform(1),
      uDustFade: uniform(1),
    };

    const art = new Texture(logo);
    art.premultiplyAlpha = true;
    art.needsUpdate = true;
    art.anisotropy = 4;
    this.textures.push(art);
    this.uniforms.uLogoArt.value = art;

    const screen = new PlaneGeometry(2, 2);
    this.add(this.scene, new Mesh(screen, this.material(screenVertex, roomFragment)), 0);
    this.add(this.kitchen, new Points(this.buildPoints(), this.material(pointVertex, pointFragment)), 1);
    this.addIngredients();
    this.add(this.kitchen, new Mesh(buildTube(), this.material(sauceVertex, sauceFragment, true)), 3);
    // Measured from the middle of the Q, so the mark can grow and travel about it.
    this.mark = this.add(
      this.stage,
      new Mesh(logoPlane(MARK_RECT, Q.centre), this.material(logoVertex, markFragment)),
      4,
    );
    this.type = this.add(
      this.stage,
      new Mesh(logoPlane(TYPE_RECT, LOGO_CENTRE), this.material(logoVertex, typeFragment)),
      4,
    );
    this.spark = this.add(
      this.kitchen,
      new Mesh(new PlaneGeometry(0.42, 0.42), this.material(quadVertex, sparkFragment)),
      4,
    );
    this.buildCubes(logo, quality.cubes, random);
    this.add(this.stage, new Mesh(this.cubes, this.material(cubeVertex, cubeFragment, true)), 5);
    const dish = new Mesh(new PlaneGeometry(DISH_SIZE, DISH_SIZE), this.material(quadVertex, dishFragment));
    this.add(this.stage, dish, 6);
    this.add(this.scene, new Mesh(screen, this.material(screenVertex, veilFragment)), 7);
    this.scene.add(this.kitchen, this.stage);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  /** Compiles shaders without blocking where the phone allows it, then starts the clock. */
  async start(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.stopped) return;
    // Objects cost most on their first draw. Pay that now, unseen, not in the middle of the show.
    for (const time of [BEATS.vortex + 0.2, BEATS.hold, 0]) {
      this.story = time;
      this.render();
    }
    this.emitBeat();
    this.lastTick = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Supplies the dish. May arrive any time; the cubes wait for it before forming. */
  setDish(dish: DishAsset): void {
    this.waitingDish = dish;
  }

  /** Debugging and screenshots: freeze on an exact moment. */
  seek(time: number): void {
    cancelAnimationFrame(this.frame);
    if (this.stopped) return;
    this.stopped = true;
    this.show(time);
  }

  /** Draws one exact moment. Only meaningful after seek(). */
  show(time: number): void {
    this.applyDish();
    this.story = time;
    this.motion = time;
    this.render();
    this.emitBeat();
  }

  /** Where the finished dish is on the page, in CSS pixels, for a seamless hand-off. */
  dishRect(): DOMRect {
    const bounds = this.options.canvas.getBoundingClientRect();
    const { x, y, z, w } = this.uniforms.uDishRect.value;
    return new DOMRect(
      bounds.left + ((x - z + 1) / 2) * bounds.width,
      bounds.top + ((1 - y - w) / 2) * bounds.height,
      z * bounds.width,
      w * bounds.height,
    );
  }

  stats(): EngineStats {
    const total = this.frameTimes.reduce((sum, ms) => sum + ms, 0);
    return {
      frames: this.frameTimes.length,
      averageMs: total / Math.max(1, this.frameTimes.length),
      worstMs: Math.max(0, ...this.frameTimes),
      cubes: this.options.quality.cubes,
      pixelRatio: this.pixelRatio,
    };
  }

  dispose(): void {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.options.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.scene.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof Points)) return;
      (object.geometry as BufferGeometry).dispose();
      (object.material as ShaderMaterial).dispose();
      if (object instanceof InstancedMesh) object.dispose();
    });
    for (const texture of this.textures) texture.dispose();
    this.renderer.dispose();
    // Give the GPU back before the menu starts scrolling. React may reuse a canvas still on the page.
    if (!this.options.canvas.isConnected) this.renderer.forceContextLoss();
  }

  // ------------------------------------------------------------------ building

  private material(vertexShader: string, fragmentShader: string, solid = false, side: Side = FrontSide) {
    // Layers are drawn in one explicit order, so only solid objects need depth.
    return new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      side,
      transparent: true,
      depthTest: solid,
      depthWrite: solid,
    });
  }

  private add<T extends Object3D>(parent: Object3D, object: T, order: number): T {
    object.renderOrder = order;
    object.frustumCulled = false;
    parent.add(object);
    return object;
  }

  private addIngredients(): void {
    const cast = castPieces(this.options.random);
    KINDS.forEach((kind, index) => {
      const own = cast.filter((piece) => piece.kind === kind);
      const geometry = buildGeometry(kind);
      const fx = new InstancedBufferAttribute(new Float32Array(own.length * 2), 2);
      geometry.setAttribute('aFx', fx);
      const material = this.material(ingredientVertex, ingredientFragment, true, KIND_SIDE[kind]);
      material.defines = { KIND: index };
      const mesh = this.add(this.kitchen, new InstancedMesh(geometry, material, own.length), 2);
      this.pieces.push({ mesh, fx, cast: own });
    });
  }

  private buildPoints(): BufferGeometry {
    const { quality, random } = this.options;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(quality.points * 3), 3));
    geometry.setAttribute('aRand', new BufferAttribute(new Float32Array(quality.points * 4).map(random), 4));
    return geometry;
  }

  private buildCubes(logo: HTMLImageElement, count: number, random: () => number): void {
    const box = new BoxGeometry(1, 1, 1);
    this.cubes.index = box.index;
    this.cubes.setAttribute('position', box.getAttribute('position'));
    this.cubes.setAttribute('normal', box.getAttribute('normal'));
    this.cubes.instanceCount = count;

    const detail = 2;
    const [width, height] = [LOGO_SIZE[0] * detail, LOGO_SIZE[1] * detail];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('2D canvas is unavailable');
    context.drawImage(logo, 0, 0, width, height);
    const points = sampleLogo(context.getImageData(0, 0, width, height).data, detail, count, random);
    this.setCubeData('aHome', points.homes, 2);
    this.setCubeData('aHomeColour', points.colours, 3);
    this.setCubeData('aPart', points.parts, 1);
    this.setCubeData('aRand', new Float32Array(count * 4).map(random), 4);
    this.setCubeData('aTarget', new Float32Array(count * 3), 3);
    this.setCubeData('aColour', new Float32Array(count * 3), 3);
  }

  private setCubeData(name: string, data: Float32Array, size: number): void {
    this.cubes.setAttribute(name, new InstancedBufferAttribute(data, size));
  }

  private applyDish(): void {
    if (!this.waitingDish) return;
    const { pixels, silhouette, cutout } = this.waitingDish;
    this.waitingDish = null;
    const targets = buildTargets(pixels, silhouette.mask, this.options.quality.cubes, this.options.random);
    this.setCubeData('aTarget', targets.positions, 3);
    this.setCubeData('aColour', targets.colours, 3);
    this.uniforms.uTones.value.set(...toneRange(targets.colours));
    const texture = new CanvasTexture(cutout);
    this.textures.push(texture);
    this.uniforms.uPhoto.value = texture;
    this.uniforms.uDishCell.value = targets.cell;
    this.uniforms.uHasDish.value = 1;
    this.renderer.initTexture(texture); // upload now instead of when the photo first shows
  }

  // ------------------------------------------------------------------- running

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    cancelAnimationFrame(this.frame);
    if (!this.stopped) this.options.onAbort('context-lost');
    this.stopped = true;
  };

  private readonly handleVisibility = (): void => {
    this.lastTick = performance.now();
  };

  private readonly tick = (now: number): void => {
    if (this.stopped) return;
    const elapsedMs = Math.max(0, now - this.lastTick);
    this.lastTick = now;
    this.recordFrame(elapsedMs);

    // Preparing the dish costs a few milliseconds, so it waits for the still logo to hide it.
    if (this.story >= BEATS.hold + 0.06) this.applyDish();

    const delta = Math.min(elapsedMs / 1000, 0.05); // a hitch pauses the story, never skips it
    const before = this.story;
    this.story = advanceStory(this.story, delta, this.uniforms.uHasDish.value === 1);
    this.motion += delta;
    if (this.story - before < delta / 2) this.stalled += delta;

    this.render();
    this.emitBeat();
    if (this.beat === 'done') return;
    if (this.stalled > MAX_STALL_SECONDS) {
      this.options.onAbort('stalled');
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Drops resolution if the phone cannot keep up, at most twice. */
  private recordFrame(ms: number): void {
    this.frameTimes.push(ms);
    if (this.pixelRatio <= 1 || this.frameTimes.length % 20 !== 0) return;
    // The median: one long hitch says nothing about how fast the phone draws.
    const typical = this.frameTimes.slice(-20).sort((a, b) => a - b)[10] ?? 0;
    if (typical > SLOW_FRAME_MS) {
      this.pixelRatio = this.pixelRatio > 1.5 ? 1.5 : 1;
      this.resize();
    }
  }

  private emitBeat(): void {
    const beat = beatAt(this.story);
    if (beat === this.beat) return;
    this.beat = beat;
    this.options.onBeat(beat);
  }

  private render(): void {
    const t = this.story;
    const u = this.uniforms;
    u.uStory.value = t;
    u.uMotion.value = this.motion;
    this.poseFamily();
    this.poseLogo(t);
    this.poseIngredients(t);
    this.poseCamera(t);

    // Nothing hidden is drawn.
    this.kitchen.visible = t < BEATS.refine;
    this.mark.visible = t > BEATS.vortex && t < BEATS.crumble + 0.6;
    this.type.visible = t > BEATS.lockup && t < BEATS.crumble + 0.6;
    this.spark.visible = t < BEATS.vortex + 0.3;
    u.uDustFade.value = 1 - smooth(span(t, BEATS.form, BEATS.refine));
    u.uWarmth.value = smooth(span(t, BEATS.veilOut, BEATS.colour)) * (1 - smooth(span(t, BEATS.refine, BEATS.end)));
    this.renderer.render(this.scene, this.camera);
  }

  private poseFamily(): void {
    // The motion clock keeps running while the story waits for a slow photo.
    const since = this.motion - BEATS.crumble;
    const { family } = this.options.motion;
    this.uniforms.uPhase.value = familyPhase(family, since);
    this.uniforms.uPhaseLate.value = familyPhase(family, since - 0.13);
  }

  private poseLogo(t: number): void {
    const u = this.uniforms;
    // A leaf pops into being, waits, then is used up by the scatter.
    u.uSpark.value = clamp01(t / 0.08) * (1 - smooth(span(t, BEATS.scatter + 0.02, BEATS.vortex)));
    this.spark.scale.setScalar(spring(t, 13, 22) * mix(1, 2.2, smooth(span(t, BEATS.scatter - 0.03, BEATS.hang))));
    this.spark.position.y = 0.05 * (1 - smooth(span(t, 0, BEATS.ripple)));

    u.uDraw.value = smooth(span(t, BEATS.vortex + 0.1, BEATS.gather + 0.08));
    u.uBody.value = spring(t - BEATS.dissolve - 0.13, 18, 20);
    u.uCode.value = spring(t - BEATS.freeze + 0.06, 12, 20);
    u.uPoint.value = spring(t - BEATS.dissolve - 0.07, 14, 17);
    u.uUnfurl.value = smooth(span(t, BEATS.lockup + 0.02, BEATS.lockup + 0.24));
    u.uRelief.value = 1 - smooth(span(t, BEATS.lockup, BEATS.hold));

    // Breathes in slightly before it breaks.
    const brace = 1 - 0.035 * smooth(span(t, BEATS.crumble - 0.16, BEATS.crumble - 0.02));
    const scale = LOGO_SCALE * brace;
    const lift = LOGO_LIFT - DISH_LIFT;
    u.uLogo.value.set(0, lift, scale);

    const travel = spring(t - BEATS.lockup, 15, 15);
    const x = (Q.centre[0] - LOGO_CENTRE[0]) * scale;
    const y = (LOGO_CENTRE[1] - Q.centre[1]) * scale;
    u.uEmblem.value.set(x * travel, lift + y * travel, mix(EMBLEM_SCALE, scale, travel));
    this.mark.position.set(u.uEmblem.value.x, u.uEmblem.value.y, 0);
    this.mark.scale.setScalar(u.uEmblem.value.z);
    this.type.position.set(0, lift, 0);
    this.type.scale.setScalar(scale);
  }

  private poseIngredients(t: number): void {
    const visible = t > BEATS.scatter && t < BEATS.lockup;
    for (const { mesh, fx, cast } of this.pieces) {
      mesh.visible = visible;
      if (!visible) continue;
      cast.forEach((piece, i) => {
        const { position, rotation, scale, teal, eroded } = posePiece(piece, t, RING_RADIUS, this.pose);
        mesh.setMatrixAt(i, this.matrix.compose(position, rotation, scale));
        fx.setXY(i, teal, eroded);
      });
      mesh.instanceMatrix.needsUpdate = true;
      fx.needsUpdate = true;
    }
  }

  private poseCamera(t: number): void {
    // Punches in with the scatter, leans in through the dance, and is always home for a reveal.
    const punch = 0.05 * Math.exp(-Math.max(0, t - BEATS.scatter) * 7) * clamp01((t - BEATS.scatter) * 40);
    const orbit = 0.05 * smooth(span(t, BEATS.hang, 1.15)) * (1 - smooth(span(t, 1.2, BEATS.freeze)));
    const lean = 0.09 * smooth(span(t, BEATS.crumble, BEATS.veilOut)) * (1 - smooth(span(t, BEATS.form - 0.15, BEATS.colour)));
    this.camera.position.z = this.distance * (1 - punch - orbit - lean);
    this.camera.updateMatrixWorld();

    // A slow sway shows the depth of the blocks. Zero whenever the logo or the photo is shown.
    const sway = smooth(span(t, BEATS.crumble + 0.1, BEATS.veilOut)) * (1 - smooth(span(t, BEATS.colour - 0.1, BEATS.refine)));
    this.stage.rotation.y = Math.sin(this.motion * 1.1) * 0.24 * sway;
    this.stage.rotation.x = -0.12 * sway;
    this.stage.updateMatrixWorld();
    this.stage.worldToLocal(this.uniforms.uEye.value.copy(this.camera.position));

    const centre = this.corner.set(0, DISH_LIFT, 0).project(this.camera);
    const { x, y } = centre;
    this.corner.set(DISH_SIZE / 2, DISH_LIFT + DISH_SIZE / 2, 0).project(this.camera);
    this.uniforms.uDishRect.value.set(x, y, this.corner.x - x, this.corner.y - y);
    this.uniforms.uHorizon.value = this.corner.set(0, LOGO_LIFT, 0).project(this.camera).y;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.canvas;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);

    const aspect = width / height;
    const halfAngle = (FIELD_OF_VIEW * Math.PI) / 360;
    this.distance = Math.max(MIN_WIDTH / aspect, MIN_HEIGHT) / 2 / Math.tan(halfAngle);
    this.camera.aspect = aspect;
    this.camera.position.z = this.distance;
    this.camera.updateProjectionMatrix();
    this.kitchen.position.y = LOGO_LIFT;
    this.stage.position.y = DISH_LIFT;
    this.uniforms.uAspect.value = aspect;
    this.uniforms.uPixels.value = (height * this.pixelRatio) / 2 / Math.tan(halfAngle);
    this.render();
  }
}

/**
 * A plane over part of the logo, one unit per logo pixel, with `origin` at its zero point.
 * Each corner carries its own position in the logo, y down.
 */
function logoPlane(
  [left, top, width, height]: readonly [number, number, number, number],
  [originX, originY]: readonly [number, number],
): BufferGeometry {
  const plane = new PlaneGeometry(width, height).translate(
    left + width / 2 - originX,
    originY - (top + height / 2),
    0,
  );
  const position = plane.getAttribute('position');
  const pixels = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    pixels.set([position.getX(i) + originX, originY - position.getY(i)], i * 2);
  }
  plane.setAttribute('aPx', new BufferAttribute(pixels, 2));
  return plane;
}

/** Brightness range of a dish, ignoring extremes, so pale and dark dishes both show relief. */
function toneRange(colours: Float32Array): [number, number] {
  const tones: number[] = [];
  for (let i = 0; i < colours.length; i += 3) {
    tones.push(0.299 * (colours[i] ?? 0) + 0.587 * (colours[i + 1] ?? 0) + 0.114 * (colours[i + 2] ?? 0));
  }
  tones.sort((a, b) => a - b);
  const low = tones[Math.floor(tones.length * 0.04)] ?? 0;
  const high = tones[Math.floor(tones.length * 0.96)] ?? 1;
  return [low - 0.04, Math.max(high, low + 0.2)];
}

/** Parameter grid for the sauce: the vertex shader bends it into a ribbon. */
function buildTube(): BufferGeometry {
  const [along, around] = [160, 8];
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= along; i += 1) {
    for (let j = 0; j <= around; j += 1) {
      positions.push(i / along, (j / around) * Math.PI * 2, 0);
      if (i === along || j === around) continue;
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  return geometry;
}
