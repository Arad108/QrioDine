import { BEATS } from './timeline';

const f = (value: number) => value.toFixed(4);

/**
 * Every cube's path is a pure function of story time, motion time and its random values,
 * so the GPU does all the work and any moment can be replayed or scrubbed.
 */
export const cubeVertex = /* glsl */ `
#define PI 3.14159265
attribute vec2 aQr;
attribute float aTone;
attribute vec3 aTarget;
attribute vec3 aColour;
attribute vec4 aRand;

uniform float uStory, uMotion, uQrSize, uQrCell, uDishSize, uDishCell;
uniform vec3 uEye; // camera position in stage space
uniform int uFamily;
uniform float uDirection, uSpeed, uTilt, uSpread, uTumble;

varying vec3 vNormal;
varying vec3 vBase;
varying float vFlat;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
vec3 onSphere(vec2 r) {
  float z = r.x * 2.0 - 1.0, a = r.y * 2.0 * PI, s = sqrt(max(0.0, 1.0 - z * z));
  return vec3(s * cos(a), s * sin(a), z);
}
vec3 spin(vec3 v, vec3 axis, float a) {
  return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - cos(a));
}

vec3 vortex(float t, float p) {
  float r = (0.12 + 1.25 * pow(aRand.x, 0.7)) * mix(1.15, 0.6, p);
  float arm = floor(aRand.y * 3.0) * 2.0 * PI / 3.0;
  float a = arm + r * 2.6 + (aRand.z - 0.5) * 0.9 - t * 2.4 / (0.45 + r);
  vec3 v = vec3(cos(a) * r, sin(a) * r, (aRand.w - 0.5) * 0.3 - 0.25 / (0.35 + r));
  v.yz = rot(0.75) * v.yz;
  return v;
}
vec3 wave(float t) {
  float u = aRand.x * 2.0 - 1.0;
  float lane = (aRand.y - 0.5) * 0.62;
  return vec3(
    u * 1.45,
    sin(u * 3.4 - t * 3.2) * 0.42 + sin(u * 1.7 + t * 1.6) * 0.16 + lane * cos(u * 2.0 + t),
    cos(u * 2.8 - t * 2.6) * 0.5 + lane * sin(u * 2.0 + t) + (aRand.z - 0.5) * 0.12
  );
}
vec3 burst(float t, float p) {
  vec3 d = onSphere(aRand.xy);
  float r = 1.75 * (1.0 - exp(-t * 2.6)) * (0.35 + 0.65 * sqrt(aRand.z));
  r *= mix(1.0, 0.32, smoothstep(0.45, 1.0, p));
  d.xz = rot(t * 0.7) * d.xz;
  return d * r;
}
vec3 orbit(float t) {
  if (aRand.x < 0.42) {
    vec3 core = onSphere(aRand.yz) * 0.46 * pow(aRand.w, 0.33);
    core.xz = rot(t * 1.1) * core.xz;
    return core;
  }
  float ring = floor(aRand.y * 3.0);
  float r = 0.82 + ring * 0.27 + (aRand.z - 0.5) * 0.07;
  float a = aRand.w * 2.0 * PI + t * (2.2 - ring * 0.45);
  vec3 v = vec3(cos(a) * r, (aRand.x - 0.71) * 0.1, sin(a) * r);
  v.xy = rot(ring * 1.05 - 0.9) * v.xy;
  v.yz = rot(0.45) * v.yz;
  return v;
}
vec3 magnetic(float t) {
  float k = floor(aRand.x * 4.0);
  // Cubes follow their attractor with different lags, drawing comet-like tails.
  float s = t * 1.25 - aRand.y * aRand.y * 1.1 + k * 1.7;
  vec3 pull = vec3(sin(s * 1.3 + k) * 0.95, cos(s * 1.7 + k * 2.0) * 0.85, sin(s * 0.9 + k * 1.3) * 0.6);
  return pull + onSphere(aRand.zw) * (0.08 + 0.26 * aRand.y);
}
vec3 fold(float t) {
  float layer = floor(aRand.z * 5.0) - 2.0;
  vec3 v = vec3((aRand.x - 0.5) * 1.9, (aRand.y - 0.5) * 1.7, 0.0);
  float bend = 1.25 * sin(t * 1.7 + layer * 0.35);
  v.z = abs(v.y) * sin(bend) + layer * 0.17;
  v.y *= cos(bend);
  v.xz = rot(t * 0.8 + layer * 0.12) * v.xz;
  v.yz = rot(0.35) * v.yz;
  return v;
}

void main() {
  float t = max(0.0, uMotion - ${f(BEATS.breakup)}) * uSpeed;
  float p = clamp((uStory - ${f(BEATS.breakup)}) / ${f(BEATS.form - BEATS.breakup)}, 0.0, 1.0);

  vec3 start = vec3(aQr * uQrSize, 0.0);
  vec3 drift;
  if (uFamily == 0) drift = vortex(t, p);
  else if (uFamily == 1) drift = wave(t);
  else if (uFamily == 2) drift = burst(t, p);
  else if (uFamily == 3) drift = orbit(t);
  else if (uFamily == 4) drift = magnetic(t);
  else drift = fold(t);
  drift.x *= uDirection;
  drift.xy = rot(uTilt) * drift.xy;
  drift *= uSpread;

  // Breakup sweeps from right to left so the left edge still reads as a QR.
  float leave = ease((uStory - ${f(BEATS.breakup)} - (0.5 - aQr.x) * 0.45 - aRand.x * 0.15) / 0.7);
  vec3 pos = mix(start, drift, leave);
  pos += onSphere(aRand.zy) * sin(leave * PI) * 0.22;

  // A few cubes rush the viewer, then fall back into the dance.
  float rush = step(aRand.w, 0.06) *
    sin(PI * clamp((uStory - ${f(BEATS.breakup + 0.2)} - aRand.y * 0.35) / 1.1, 0.0, 1.0));
  pos = mix(pos, uEye, rush * (0.62 + 0.28 * aRand.z));
  pos.xy += (aRand.xy - 0.5) * rush * vec2(0.9, 1.5);

  float centre = length(aTarget.xy);
  float land = ease((uStory - ${f(BEATS.form)} - aRand.y * 0.3 - centre * 0.25) / 0.68);
  float refine = ease((uStory - ${f(BEATS.refine)}) / 0.45);
  vec3 goal = vec3(aTarget.xy, aTarget.z * (1.0 - refine)) * uDishSize;
  pos = mix(pos, goal, land);
  pos.xy += rot(1.57) * goal.xy * sin(land * PI) * 0.35 * uDirection;

  float flying = leave * (1.0 - land);
  // Mostly small cubes with a few chunky ones: the size range is what reads as depth.
  float chunk = fract(aRand.z * 7.13 + aRand.x * 3.7);
  float flightSize = uQrCell * (0.75 + 2.6 * pow(chunk, 5.0) + rush * 1.2);
  // Hairline gaps keep the silhouette visibly built from blocks until the photo takes over.
  float block = uDishCell * uDishSize * mix(0.9, 1.0, refine);
  float size = mix(mix(uQrCell, flightSize, leave), block, land);
  vec3 axis = onSphere(aRand.yx);
  float angle = flying * (aRand.x * 6.0 + t * 2.2 * uTumble);

  vNormal = spin(normal, axis, angle);
  vec3 world = pos + spin(position * size, axis, angle);

  vec3 dark = vec3(0.105, 0.1, 0.098);
  vec3 light = vec3(0.9, 0.85, 0.77);
  float lum = dot(aColour, vec3(0.299, 0.587, 0.114));
  vec3 mono = mix(dark, light, smoothstep(0.02, 0.72, lum));
  float tint = ease((uStory - ${f(BEATS.colour)} - centre * 0.6 - aRand.x * 0.12) / 0.32);
  vBase = mix(mix(mix(dark, light, aTone), mono, smoothstep(0.35, 1.0, land)), aColour, tint);
  vBase *= 1.0 - rush * 0.8;
  vFlat = max(1.0 - leave, refine);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}
`;

/** Matte cubes under one soft warm key light, a dim cool fill and a thin gold rim. */
export const cubeFragment = /* glsl */ `
varying vec3 vNormal;
varying vec3 vBase;
varying float vFlat;
void main() {
  vec3 n = normalize(vNormal);
  float key = max(dot(n, normalize(vec3(-0.45, 0.75, 0.65))), 0.0);
  float fill = max(dot(n, normalize(vec3(0.7, -0.2, 0.5))), 0.0);
  float rim = pow(1.0 - max(n.z, 0.0), 3.0) * max(n.y, 0.0);
  vec3 lit = vBase * (0.26 + key * vec3(1.04, 0.94, 0.8) + fill * vec3(0.13, 0.17, 0.2));
  lit += rim * vec3(0.83, 0.69, 0.22) * 0.16;
  gl_FragColor = vec4(mix(lit, vBase, vFlat * step(0.9, n.z)), 1.0);
}
`;

export const dishVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Reveals the photograph block by block, on the same grid the cubes occupy. */
export const dishFragment = /* glsl */ `
uniform sampler2D uPhoto;
uniform float uStory, uDishCell;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec4 photo = texture2D(uPhoto, vUv);
  vec2 block = floor(vUv / uDishCell);
  float wait = hash(block) * 0.22 + length(block * uDishCell - 0.5) * 0.35;
  float shown = smoothstep(0.0, 0.22, uStory - ${f(BEATS.refine)} - wait);
  gl_FragColor = vec4(photo.rgb, photo.a * shown);
}
`;

export const screenVertex = /* glsl */ `
varying vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Warm charcoal room that cools to brand navy as the menu approaches. */
export const roomFragment = /* glsl */ `
uniform float uStory, uAspect;
varying vec2 vNdc;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = length(vec2(vNdc.x * uAspect, vNdc.y - 0.12) / max(uAspect, 0.7));
  vec3 warm = mix(vec3(0.125, 0.1, 0.082), vec3(0.027, 0.025, 0.026), smoothstep(0.0, 1.25, d));
  vec3 navy = vec3(0.031, 0.086, 0.125);
  vec3 colour = mix(warm, navy, smoothstep(${f(BEATS.brand)}, ${f(BEATS.end)}, uStory));
  colour += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither: stops banding on OLED
  gl_FragColor = vec4(colour, 1.0);
}
`;

/** Darkens the whole screen except a food-shaped window onto the cubes. */
export const veilFragment = /* glsl */ `
uniform sampler2D uPhoto;
uniform float uStory, uHasDish;
uniform vec4 uDishRect; // centre xy, half-size xy in NDC
varying vec2 vNdc;
void main() {
  float pulse = smoothstep(${f(BEATS.veilIn)}, ${f(BEATS.veilIn + 0.3)}, uStory)
    * (1.0 - smoothstep(${f(BEATS.veilOut - 0.25)}, ${f(BEATS.veilOut + 0.1)}, uStory));
  vec2 uv = (vNdc - uDishRect.xy) / uDishRect.zw * 0.5 + 0.5;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float window = texture2D(uPhoto, uv).a * inside * uHasDish;
  gl_FragColor = vec4(0.02, 0.018, 0.018, pulse * 0.86 * (1.0 - window));
}
`;
