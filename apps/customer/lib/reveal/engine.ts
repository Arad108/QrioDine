import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import type { DishAsset } from './dish';
import { FAMILIES, type MotionParams } from './families';
import type { QrLayout } from './qr-layout';
import {
  cubeFragment,
  cubeVertex,
  dishFragment,
  dishVertex,
  roomFragment,
  screenVertex,
  veilFragment,
} from './shaders';
import { buildTargets } from './silhouette';
import { advanceStory, beatAt, MAX_STALL_SECONDS, type Beat } from './timeline';

const FIELD_OF_VIEW = 32;
const QR_SIZE = 1.75;
const DISH_SIZE = 2.25;
/** World units that must stay visible on any screen. */
const MIN_WIDTH = 2.6;
const MIN_HEIGHT = 3.4;
/** Lifts the scene so the dish sits above the restaurant name. */
const LIFT = 0.28;
const SLOW_FRAME_MS = 25;

export interface RevealOptions {
  canvas: HTMLCanvasElement;
  qr: QrLayout;
  motion: MotionParams;
  random: () => number;
  maxPixelRatio: number;
  onBeat: (beat: Beat) => void;
  /** The dish never arrived, or the GPU gave up: go straight to the menu. */
  onAbort: (reason: 'stalled' | 'context-lost') => void;
}

export interface RevealStats {
  frames: number;
  averageMs: number;
  worstMs: number;
  cubes: number;
  pixelRatio: number;
}

/** Runs one QR-to-dish reveal on a canvas. The constructor throws if WebGL is unavailable. */
export class RevealEngine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 60);
  private readonly stage = new Group();
  private readonly cubes = new InstancedBufferGeometry();
  private readonly uniforms;
  private readonly count: number;
  private readonly resizeObserver: ResizeObserver;
  private texture: CanvasTexture | null = null;
  private frame = 0;
  private lastTick = 0;
  private story = 0;
  private motion = 0;
  private stalled = 0;
  private beat: Beat | null = null;
  private frameTimes: number[] = [];
  private pixelRatio: number;
  private paused = false;

  constructor(private readonly options: RevealOptions) {
    const { canvas, qr, motion, random } = options;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, options.maxPixelRatio);
    this.count = qr.tones.length;

    this.uniforms = {
      uStory: { value: 0 },
      uMotion: { value: 0 },
      uQrSize: { value: QR_SIZE },
      uQrCell: { value: QR_SIZE / qr.side },
      uDishSize: { value: DISH_SIZE },
      uDishCell: { value: 0.02 },
      uEye: { value: new Vector3(0, 0, 8) },
      uFamily: { value: FAMILIES.indexOf(motion.family) },
      uDirection: { value: motion.direction },
      uSpeed: { value: motion.speed },
      uTilt: { value: motion.tilt },
      uSpread: { value: motion.spread },
      uTumble: { value: motion.tumble },
      uAspect: { value: 1 },
      uPhoto: { value: null as CanvasTexture | null },
      uHasDish: { value: 0 },
      uDishRect: { value: new Vector4(0, 0, 1, 1) },
    };

    const box = new BoxGeometry(1, 1, 1);
    this.cubes.index = box.index;
    this.cubes.setAttribute('position', box.getAttribute('position'));
    this.cubes.setAttribute('normal', box.getAttribute('normal'));
    this.cubes.instanceCount = this.count;
    this.setCubeData('aQr', qr.positions, 2);
    this.setCubeData('aTone', qr.tones, 1);
    this.setCubeData('aRand', new Float32Array(this.count * 4).map(random), 4);
    this.setCubeData('aTarget', new Float32Array(this.count * 3), 3);
    this.setCubeData('aColour', new Float32Array(this.count * 3), 3);

    const screen = new PlaneGeometry(2, 2);
    const dishPlane = new PlaneGeometry(DISH_SIZE, DISH_SIZE);
    this.add(this.scene, screen, screenVertex, roomFragment, 0);
    this.add(this.stage, this.cubes, cubeVertex, cubeFragment, 1);
    this.add(this.stage, dishPlane, dishVertex, dishFragment, 2);
    this.add(this.scene, screen, screenVertex, veilFragment, 3);
    this.stage.position.y = LIFT;
    this.scene.add(this.stage);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  start(): void {
    this.lastTick = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Supplies the dish. May arrive any time; the cubes wait for it before converging. */
  setDish(dish: DishAsset): void {
    const { pixels, silhouette, cutout } = dish;
    const targets = buildTargets(pixels, silhouette.mask, this.count, this.options.random);
    this.setCubeData('aTarget', targets.positions, 3);
    this.setCubeData('aColour', targets.colours, 3);
    this.texture = new CanvasTexture(cutout);
    this.uniforms.uPhoto.value = this.texture;
    this.uniforms.uDishCell.value = targets.cell;
    this.uniforms.uHasDish.value = 1;
    // Upload now instead of hitching when the photo first appears.
    this.renderer.initTexture(this.texture);
  }

  /** Debugging and screenshots: freeze on an exact moment. */
  seek(time: number): void {
    this.paused = true;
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

  stats(): RevealStats {
    const total = this.frameTimes.reduce((sum, ms) => sum + ms, 0);
    return {
      frames: this.frameTimes.length,
      averageMs: total / Math.max(1, this.frameTimes.length),
      worstMs: Math.max(0, ...this.frameTimes),
      cubes: this.count,
      pixelRatio: this.pixelRatio,
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.paused = true;
    this.resizeObserver.disconnect();
    this.options.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      (object.geometry as BufferGeometry).dispose();
      (object.material as ShaderMaterial).dispose();
    });
    this.texture?.dispose();
    this.renderer.dispose();
  }

  private setCubeData(name: string, data: Float32Array, size: number): void {
    this.cubes.setAttribute(name, new InstancedBufferAttribute(data, size));
  }

  private add(
    parent: Scene | Group,
    geometry: BufferGeometry,
    vertexShader: string,
    fragmentShader: string,
    renderOrder: number,
  ): void {
    // Layers are drawn in one explicit order, so only the cubes need depth.
    const isCubes = geometry === this.cubes;
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: isCubes,
      depthWrite: isCubes,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    cancelAnimationFrame(this.frame);
    this.options.onAbort('context-lost');
  };

  private readonly handleVisibility = (): void => {
    this.lastTick = performance.now();
  };

  private readonly tick = (now: number): void => {
    if (this.paused) return;
    const elapsedMs = Math.max(0, now - this.lastTick);
    this.lastTick = now;
    this.recordFrame(elapsedMs);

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

  /** Drops resolution once if the phone cannot keep up. */
  private recordFrame(ms: number): void {
    if (this.story === 0) return; // first frame includes shader compilation
    this.frameTimes.push(ms);
    if (this.pixelRatio <= 1 || this.frameTimes.length < 20) return;
    const recent = this.frameTimes.slice(-20).reduce((sum, value) => sum + value, 0) / 20;
    if (recent > SLOW_FRAME_MS) {
      this.pixelRatio = 1;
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
    this.uniforms.uStory.value = this.story;
    this.uniforms.uMotion.value = this.motion;
    // A slow sway shows the depth of the blocks, settling before the photo appears.
    const settle = Math.max(0, Math.min(1, (4.6 - this.story) / 1.2));
    this.stage.rotation.y = Math.sin(this.motion * 1.1) * 0.22 * settle;
    this.stage.rotation.x = -0.12 * settle * Math.min(1, this.story);
    this.stage.updateMatrixWorld();
    this.stage.worldToLocal(this.uniforms.uEye.value.copy(this.camera.position));
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.options.canvas;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);

    const aspect = width / height;
    const visibleHeight = Math.max(MIN_WIDTH / aspect, MIN_HEIGHT);
    const distance = visibleHeight / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    this.camera.aspect = aspect;
    this.camera.position.z = distance;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const centre = new Vector3(0, LIFT, 0).project(this.camera);
    const corner = new Vector3(DISH_SIZE / 2, LIFT + DISH_SIZE / 2, 0).project(this.camera);
    this.uniforms.uDishRect.value.set(centre.x, centre.y, corner.x - centre.x, corner.y - centre.y);
    this.uniforms.uAspect.value = aspect;
    this.render();
  }
}
