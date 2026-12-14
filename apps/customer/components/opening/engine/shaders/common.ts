import { BEATS } from '../timeline';

export const f = (value: number) => value.toFixed(4);
export const vec = (values: readonly number[]) => `vec${values.length}(${values.map(f).join(', ')})`;
/** 0-255 colour to a GLSL vec3. */
export const rgb = (colour: readonly number[]) => vec(colour.map((c) => c / 255));

/** Seconds the crumble takes to cross the logo, right to left. */
const CRUMBLE_SWEEP = 0.34;

export const COMMON = /* glsl */ `
#define PI 3.14159265
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), w = fract(p);
  w = w * w * (3.0 - 2.0 * w);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), w.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), w.x), w.y);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// When the crumble reaches a point: u is 0..1 across the logo, r is random.
float crumbleAt(float u, float r) { return ${f(BEATS.crumble)} + (1.0 - u) * ${f(CRUMBLE_SWEEP)} + r * 0.1; }
// When the photograph replaces a block of the dish.
float photoAt(vec2 cell, float size) {
  return ${f(BEATS.refine)} + hash(cell) * 0.12 + length(cell * size - 0.5) * 0.24;
}
`;

/** Every mesh shares one light rig: warm key from the upper left, dim cool fill. */
export const LIGHT = /* glsl */ `
vec3 shade(vec3 base, vec3 n, float gloss, float wrap) {
  vec3 key = normalize(vec3(-0.45, 0.75, 0.65));
  float d = (dot(n, key) + wrap) / (1.0 + wrap);
  vec3 c = base * (0.24 + max(d, 0.0) * vec3(1.0, 0.95, 0.87));
  c += base * max(dot(n, normalize(vec3(0.75, -0.25, 0.4))), 0.0) * vec3(0.1, 0.17, 0.2);
  vec3 h = normalize(key + vec3(0.0, 0.0, 1.0));
  c += pow(max(dot(n, h), 0.0), 42.0) * gloss * vec3(1.0, 0.97, 0.92);
  return c;
}
`;

export const quadVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const screenVertex = /* glsl */ `
varying vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
