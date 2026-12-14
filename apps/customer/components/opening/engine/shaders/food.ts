import { COLOURS } from '../logo';
import { BEATS } from '../timeline';
import { COMMON, f, LIGHT, rgb } from './common';

export const ingredientVertex = /* glsl */ `
attribute vec2 aFx; // teal, eroded
varying vec3 vObject, vNormal;
varying vec2 vFx;
varying float vDepth, vSeed;
void main() {
  vObject = position;
  vFx = aFx;
  vSeed = fract(float(gl_InstanceID) * 0.618);
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vDepth = world.z;
  // Scales are uniform except for droplets, where the error is not visible.
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** Compiled once per ingredient with KIND defined: see KINDS in ingredients.ts. */
export const ingredientFragment = /* glsl */ `
varying vec3 vObject, vNormal;
varying vec2 vFx;
varying float vDepth, vSeed;
${COMMON}
${LIGHT}
void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 p = vObject;
  vec3 c;
  float gloss = 0.3, wrap = 0.25;
#if KIND == 0 // tomato: skin, flesh walls, gel chambers with seeds
  float r = length(p.xy) / 0.5, a = atan(p.y, p.x) + vSeed * 6.0;
  float cell = cos(a * 5.0) * 0.5 + 0.5;
  float chamber = smoothstep(0.22, 0.42, cell) * smoothstep(0.26, 0.36, r) * (1.0 - smoothstep(0.76, 0.84, r));
  c = mix(vec3(0.80, 0.17, 0.11), vec3(0.86, 0.33, 0.2), noise(p.xy * 16.0) * 0.6 + (1.0 - smoothstep(0.0, 0.3, r)) * 0.6);
  c = mix(c, vec3(0.62, 0.11, 0.05), chamber * 0.85);
  vec2 sg = vec2(a * 7.5 / PI, r * 7.0);
  float seed = 1.0 - smoothstep(0.16, 0.34, length((fract(sg) - 0.5) * vec2(1.0, 0.75)));
  c = mix(c, vec3(0.92, 0.74, 0.45), seed * chamber * step(0.4, hash(floor(sg))) * 0.9);
  c = mix(c, vec3(0.66, 0.06, 0.04), smoothstep(0.89, 0.95, r));
  gloss = 0.55;
#elif KIND == 1 // onion: purple skin outside, pale flesh inside
  float ro = length(p.xy + vec2(0.2, 0.0));
  c = mix(vec3(0.9, 0.82, 0.88), vec3(0.46, 0.13, 0.33), smoothstep(0.385, 0.47, ro));
  c = mix(c, vec3(0.72, 0.45, 0.63), 0.35 * noise(vec2(atan(p.y, p.x) * 22.0, ro * 40.0)));
  wrap = 0.5; gloss = 0.4;
#elif KIND == 2 // capsicum: glossy skin, pale inner wall
  float rc = length(p.xy) / (0.39 * (1.0 + 0.15 * cos(atan(p.y, p.x) * 3.0)));
  c = mix(vec3(0.62, 0.76, 0.36), vec3(0.14, 0.4, 0.07), smoothstep(0.93, 1.06, rc));
  c *= 0.9 + 0.2 * noise(p.xy * 12.0);
  gloss = 0.6;
#elif KIND == 3 // paneer: cream with griddle marks
  c = mix(vec3(0.95, 0.89, 0.76), vec3(0.88, 0.79, 0.62), noise(p.xy * 9.0 + p.z * 7.0));
  float toasted = smoothstep(0.52, 0.8, noise(p.xz * 5.0 + vSeed * 9.0) * 0.65 + noise(p.yx * 14.0) * 0.35);
  c = mix(c, vec3(0.5, 0.27, 0.1), toasted * 0.75);
  wrap = 0.5; gloss = 0.12;
#elif KIND == 4 // mushroom: cream cap, brown gills
  float rm = length(p.xz);
  c = mix(vec3(0.91, 0.85, 0.76), vec3(0.72, 0.58, 0.44), noise(p.xz * 7.0 + p.y * 5.0) * 0.7);
  float under = step(p.y, 0.02) * step(0.15, rm);
  c = mix(c, vec3(0.42, 0.29, 0.2) * (0.75 + 0.25 * sin(atan(p.z, p.x) * 46.0)), under);
  wrap = 0.4; gloss = 0.16;
#elif KIND == 5 // coriander
  c = mix(vec3(0.15, 0.39, 0.08), vec3(0.34, 0.6, 0.17), noise(p.xy * 11.0 + vSeed * 5.0));
  c *= 0.85 + 0.3 * smoothstep(-0.5, 0.4, p.y);
  wrap = 0.6; gloss = 0.14;
#elif KIND == 6 // peppercorn, chilli flake, coriander seed
  c = vSeed < 0.4 ? vec3(0.17, 0.11, 0.08) : vSeed < 0.72 ? vec3(0.58, 0.13, 0.05) : vec3(0.66, 0.47, 0.22);
  c *= 0.7 + 0.6 * noise(p.xy * 8.0 + p.z * 6.0);
  gloss = 0.1;
#else // sauce
  c = mix(vec3(0.36, 0.09, 0.03), vec3(0.62, 0.22, 0.06), pow(1.0 - max(n.z, 0.0), 2.0));
  gloss = 0.9;
#endif
  vec3 lit = shade(c, n, gloss, wrap);
  // Pieces far behind sink into the room.
  lit = mix(lit, vec3(0.03, 0.08, 0.115), clamp(-vDepth * 0.38, 0.0, 0.7));

  // Turns teal along a ragged front, then erodes away.
  float grain = noise(p.xy * 9.0 + p.z * 8.0 + vSeed * 20.0) * 0.8 + hash(floor(p.xy * 18.0)) * 0.2;
  float gone = vFx.y * 1.15 - grain;
  if (vFx.y > 0.0 && gone > 0.0) discard;
  vec3 teal = shade(mix(vec3(0.0, 0.5, 0.48), ${rgb(COLOURS.teal)}, grain), n, 0.5, 0.4);
  lit = mix(lit, teal, smoothstep(0.0, 0.35, vFx.x * 1.35 - grain));

  // Very near pieces go soft at the edges, as if out of focus.
  float soft = clamp((vDepth - 1.6) * 0.5, 0.0, 1.0);
  float alpha = mix(1.0, smoothstep(0.0, 0.75, abs(n.z)) * 0.88, soft);
  gl_FragColor = vec4(lit, alpha);
}
`;

/** A tube along an arc. position.x = 0..1 along it, position.y = angle around it. */
export const sauceVertex = /* glsl */ `
uniform float uStory, uRingRadius;
varying vec3 vNormal;
varying float vAlong, vAround;
void main() {
  float u = position.x, v = position.y;
  // The head whips round and brakes; the tail is slower to start and then catches up.
  float h = clamp((uStory - ${f(BEATS.vortex + 0.02)}) / 0.46, 0.0, 1.0);
  float q = clamp((uStory - ${f(BEATS.gather - 0.12)}) / 0.4, 0.0, 1.0);
  float head = h * h * (3.0 - 2.0 * h), tail = q * q * q;
  float s = mix(tail, head, u);
  float close = smoothstep(${f(BEATS.vortex)}, ${f(BEATS.gather + 0.1)}, uStory);
  float a = -0.85 - s * 6.66;
  float wave = sin(s * 21.0 - uStory * 11.0) * (1.0 - close);
  float r = uRingRadius * (1.0 + (1.0 - close) * (0.75 - s * 0.35)) + wave * 0.045;
  float len = max(head - tail, 0.0);
  float girth = 0.062 * pow(max(sin(3.14159 * u), 0.0), 0.55) * smoothstep(0.0, 0.2, len)
    * (0.72 + 0.34 * sin(s * 33.0 + uStory * 7.0) + 0.2 * sin(s * 57.0));
  vec3 radial = vec3(cos(a), sin(a), 0.0);
  vec3 n = radial * cos(v) + vec3(0.0, 0.0, 1.0) * sin(v);
  vec3 p = radial * r + vec3(0.0, 0.0, 0.1 + sin(s * 9.0 - uStory * 6.0) * 0.3 * (1.0 - close)) + n * girth;
  vNormal = normalize(mat3(modelMatrix) * n);
  vAlong = s;
  vAround = v;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const sauceFragment = /* glsl */ `
uniform float uStory;
varying vec3 vNormal;
varying float vAlong, vAround;
${COMMON}
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  n.xy += (noise(vec2(vAlong * 46.0, vAround * 2.0)) - 0.5) * 0.5;
  n = normalize(n);
  float edge = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);
  vec3 c = mix(vec3(0.33, 0.075, 0.025), vec3(0.66, 0.25, 0.07), edge);
  c = mix(c, vec3(0.2, 0.32, 0.08), step(0.86, noise(vec2(vAlong * 120.0, vAround * 5.0))) * 0.6); // herb flecks
  c = shade(c, n, 0.85, 0.35);
  float teal = smoothstep(${f(BEATS.gather - 0.02)}, ${f(BEATS.gather + 0.2)}, uStory);
  c = mix(c, shade(vec3(0.0, 0.62, 0.59), n, 0.5, 0.35), teal);
  gl_FragColor = vec4(c, 1.0);
}
`;

/** aRand.w below 0.3 is background dust, otherwise sugar. */
export const pointVertex = /* glsl */ `
attribute vec4 aRand;
uniform float uStory, uMotion, uRingRadius, uPixels, uDustFade;
varying float vAlpha;
varying vec3 vColour;
${COMMON}
void main() {
  vec3 p;
  float size;
  if (aRand.w < 0.3) {
    // Dust: only ever drifts, at a depth of its own.
    p = vec3((aRand.x - 0.5) * 5.0, (aRand.y - 0.5) * 8.0, mix(-5.0, 3.0, aRand.z));
    p.x += sin(uMotion * 0.23 + aRand.y * 30.0) * 0.22;
    p.y += uMotion * (0.04 + aRand.x * 0.06);
    size = 0.018 + 0.03 * aRand.x * aRand.x;
    vAlpha = (0.1 + 0.22 * aRand.y) * smoothstep(0.05, 0.7, uStory) * uDustFade;
    vColour = mix(${rgb(COLOURS.aqua)}, vec3(0.8, 0.87, 0.88), step(0.5, aRand.x));
  } else {
    // Sugar: flung out almost at once, hangs trembling, then is swept on to the ring.
    float born = ${f(BEATS.scatter)} + aRand.z * 0.08 + step(0.66, aRand.w) * 0.5;
    float age = uStory - born;
    float flung = age <= 0.0 ? 0.0 : 1.0 - exp(-age * 15.0);
    float swirl = smoothstep(${f(BEATS.vortex)}, ${f(BEATS.gather)}, uStory);
    float pull = pow(clamp((uStory - ${f(BEATS.gather - 0.06)} - aRand.y * 0.1) / 0.3, 0.0, 1.0), 2.4);
    float a = aRand.x * PI * 2.0 - swirl * (3.0 + 5.0 * aRand.y);
    float r = mix(mix(0.35, 1.6, sqrt(aRand.y)) * flung, uRingRadius, pull);
    p = vec3(cos(a) * r, sin(a) * r * mix(1.5, 1.0, swirl), (aRand.z - 0.5) * 2.2 * (1.0 - pull));
    p.xy += vec2(sin(uMotion * 61.0 + aRand.x * 90.0), cos(uMotion * 53.0 + aRand.y * 90.0)) * 0.006 * flung;
    size = 0.012 + 0.02 * aRand.z;
    float glint = pow(0.5 + 0.5 * sin(uMotion * (9.0 + 8.0 * aRand.y) + aRand.x * 60.0), 8.0);
    vAlpha = flung * (0.28 + 0.62 * glint) * (1.0 - smoothstep(0.92, 1.0, pull));
    vColour = mix(vec3(0.93, 0.95, 0.95), ${rgb(COLOURS.aqua)}, pull);
  }
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp(size * uPixels / -view.z, 1.0, 22.0);
}
`;

export const pointFragment = /* glsl */ `
varying float vAlpha;
varying vec3 vColour;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vColour, vAlpha * (1.0 - smoothstep(0.25, 1.0, d)));
}
`;
