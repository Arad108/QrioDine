import { COLOURS, LOGO_CENTRE, LOGO_LEFT, LOGO_WIDTH, Q } from '../logo';
import { BEATS } from '../timeline';
import { COMMON, f, LIGHT, rgb, vec } from './common';

/** Intermediate movement. Adapted from Animation V1's six families, driven by a phase, not a time. */
const FAMILIES_GLSL = /* glsl */ `
vec3 vortex(float t, float p) {
  float u = pow(aRand.x, 0.75);
  float r = (0.1 + 1.3 * u) * mix(1.12, 0.72, p);
  // Two long arms. Most cubes hug an arm, a few stray; the inside turns a little faster.
  float stray = (aRand.z - 0.5) * (0.5 + 2.2 * pow(abs(aRand.z - 0.5) * 2.0, 8.0));
  float a = step(0.5, aRand.y) * PI + u * 5.4 + stray - t * (1.9 + 0.5 * (1.0 - u));
  vec3 v = vec3(cos(a) * r, sin(a) * r, (aRand.w - 0.5) * 0.3 - 0.25 / (0.35 + r));
  v.yz = rot(0.75) * v.yz;
  return v;
}
vec3 wave(float t) {
  float u = aRand.x * 2.0 - 1.0, lane = (aRand.y - 0.5) * 0.62;
  return vec3(
    u * 1.45,
    sin(u * 3.4 - t * 2.6) * 0.46 + sin(u * 1.7 + t * 1.3) * 0.16 + lane * cos(u * 2.0 + t),
    cos(u * 2.8 - t * 2.1) * 0.5 + lane * sin(u * 2.0 + t) + (aRand.z - 0.5) * 0.12
  );
}
vec3 burst(float t, float p) {
  vec3 d = onSphere(aRand.xy);
  float r = 1.8 * (1.0 - exp(-t * 2.4)) * (0.35 + 0.65 * sqrt(aRand.z));
  r *= mix(1.0, 0.3, smoothstep(0.62, 1.0, p));
  d.xz = rot(t * 0.8) * d.xz;
  return d * r;
}
vec3 orbit(float t) {
  if (aRand.x < 0.42) {
    vec3 core = onSphere(aRand.yz) * 0.46 * pow(aRand.w, 0.33);
    core.xz = rot(t * 0.9) * core.xz;
    return core;
  }
  float ring = floor(aRand.y * 3.0);
  float r = 0.82 + ring * 0.27 + (aRand.z - 0.5) * 0.07;
  // Each ring turns at its own rate, the middle one the other way.
  float a = aRand.w * 2.0 * PI + t * (2.4 - ring * 0.75) * (ring == 1.0 ? -1.0 : 1.0);
  vec3 v = vec3(cos(a) * r, (aRand.x - 0.71) * 0.1, sin(a) * r);
  v.xy = rot(ring * 1.05 - 0.9) * v.xy;
  v.yz = rot(0.45) * v.yz;
  return v;
}
vec3 magnetic(float t) {
  float k = floor(aRand.x * 4.0);
  // Cubes follow their attractor with different lags, drawing comet-like tails.
  float s = t * 1.2 - aRand.y * aRand.y * 1.1 + k * 1.7;
  vec3 pull = vec3(sin(s * 1.3 + k) * 0.82, cos(s * 1.7 + k * 2.0) * 0.85, sin(s * 0.9 + k * 1.3) * 0.6);
  return pull + onSphere(aRand.zw) * (0.08 + 0.26 * aRand.y);
}
vec3 fold(float t) {
  // A sheet pleated like paper: it closes on odd phases and opens on even ones.
  float along = (aRand.y - 0.5) * 2.7, across = aRand.x - 0.5;
  float pleat = along / 0.54 + 0.5;
  float zigzag = abs(fract(pleat * 0.5) * 2.0 - 1.0) - 0.5;
  // The fold travels down the sheet instead of closing everywhere at once.
  float shut = 0.16 + 1.12 * (0.5 - 0.5 * cos(t * PI - (aRand.y - 0.5) * 0.7));
  vec3 v = vec3(across * 1.5, along * cos(shut), zigzag * 1.08 * sin(shut) + (aRand.z - 0.5) * 0.05);
  v.xz = rot(0.55 + t * 0.12) * v.xz;
  v.yz = rot(0.5) * v.yz;
  return v;
}
`;

/**
 * The cubes that build the logo, crumble out of it, dance, and become the dish.
 * A cube's path is a pure function of story time, the family's phase and its random values.
 */
export const cubeVertex = /* glsl */ `
attribute vec2 aHome;   // logo pixels
attribute vec3 aHomeColour;
attribute float aPart;  // 0 Q, QR code and finger; 1 the D and the lettering
attribute vec3 aTarget;
attribute vec3 aColour;
attribute vec4 aRand;

uniform vec2 uTones; // darkest and lightest parts of the dish
uniform float uStory, uPhase, uPhaseLate, uDishSize, uDishCell;
uniform vec3 uEye;     // camera position in stage space
uniform vec3 uEmblem;  // x, y, world units per logo pixel
uniform vec3 uLogo;
uniform int uFamily;
uniform float uDirection, uTilt, uSpread, uTumble;

varying vec3 vNormal, vBase;
varying float vFlat;
${COMMON}
const float CUBE = 0.0235;

float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
// Slow to notice, fast to arrive: iron filings to a magnet.
float magnet(float t) { return pow(clamp(t, 0.0, 1.0), 3.2); }
// Leaves at full speed and coasts.
float fling(float t) { return 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 3.5); }
// Starts quickly, passes the goal slightly and settles on it exactly.
float snap(float t) {
  t = clamp(t, 0.0, 1.0);
  float s = pow(t, 1.5);
  return 1.0 - exp(-6.0 * s) * cos(7.5 * s) * (1.0 - s);
}
vec3 onSphere(vec2 r) {
  float z = r.x * 2.0 - 1.0, a = r.y * 2.0 * PI, s = sqrt(max(0.0, 1.0 - z * z));
  return vec3(s * cos(a), s * sin(a), z);
}
vec3 spin(vec3 v, vec3 axis, float a) {
  return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - cos(a));
}
${FAMILIES_GLSL}

void main() {
  vec3 emblem = vec3(uEmblem.xy, 0.0);
  vec3 home = vec3((aHome - ${vec(LOGO_CENTRE)}) * vec2(uLogo.z, -uLogo.z) + uLogo.xy, 0.0);
  float across = (aHome.x - ${f(LOGO_LEFT)}) / ${f(LOGO_WIDTH)};
  vec3 pos;
  float arrive, size;

  // --- Act 1: gather into the logo -------------------------------------------
  if (aPart < 0.5) {
    vec3 goal = emblem + vec3((aHome - ${vec(Q.centre)}) * vec2(uEmblem.z, -uEmblem.z), 0.0);
    // Different starts, one shared finish: the arrival is synchronised.
    float start = ${f(BEATS.gather + 0.04)} + aRand.y * 0.2;
    arrive = magnet((uStory - start) / (${f(BEATS.lockup - 0.02)} - start));
    float a = aRand.x * PI * 2.0;
    vec3 away = vec3(vec2(cos(a), sin(a)) * (0.75 + 0.7 * aRand.z), (aRand.w - 0.4) * 1.6);
    away.xy = rot(-arrive * (0.9 + aRand.y)) * away.xy;
    pos = mix(emblem + away, goal, arrive);
    size = smoothstep(start, start + 0.12, uStory) * mix(CUBE * (0.6 + aRand.w), uEmblem.z * 2.3, arrive);
    size *= 1.0 - smoothstep(${f(BEATS.lockup - 0.03)}, ${f(BEATS.lockup + 0.05)}, uStory);
  } else {
    float column = across;
    float age = (uStory - (${f(BEATS.lockup - 0.06)} + column * 0.1 + aRand.y * 0.06)) / 0.17;
    arrive = fling(age);
    pos = mix(emblem, home, arrive);
    pos.y += sin(arrive * PI) * (aRand.z - 0.4) * 0.5;
    pos.z += sin(arrive * PI) * aRand.w * 0.7;
    size = step(0.0, age) * mix(CUBE * 0.7, uLogo.z * 2.3, arrive) * (1.0 - smoothstep(0.9, 1.5, age));
  }

  // --- Act 2: crumble, rush, dance -------------------------------------------
  float since = uStory - crumbleAt(across, aRand.y);
  float left = step(0.0, since);
  float leave = fling(since / 0.62);
  float p = clamp((uStory - ${f(BEATS.crumble)}) / ${f(BEATS.form - BEATS.crumble)}, 0.0, 1.0);
  // Heavier cubes answer the rhythm later, so the crowd never moves as one block.
  float t = max(0.0, mix(uPhase, uPhaseLate, aRand.w));

  vec3 drift;
  if (uFamily == 0) drift = vortex(mix(uPhase, uPhaseLate, aRand.w * 0.15), p);
  else if (uFamily == 1) drift = wave(t);
  else if (uFamily == 2) drift = burst(t, p);
  else if (uFamily == 3) drift = orbit(t);
  else if (uFamily == 4) drift = magnetic(t);
  else drift = fold(t);
  drift.x *= uDirection;
  drift.xy = rot(uTilt) * drift.xy * uSpread;
  drift.z *= uSpread;
  drift += (vec3(noise(aRand.xy * 40.0 + t), noise(aRand.yz * 40.0 + t * 1.3), noise(aRand.zx * 40.0 - t)) - 0.5) * 0.14;

  if (left > 0.5) {
    // Blown to the right and towards the viewer before the family takes hold.
    vec3 gust = home + vec3(0.5 + 0.5 * aRand.x, (aRand.z - 0.42) * 1.2, 0.5 + 1.5 * aRand.w) * fling(since / 0.45);
    pos = mix(gust, drift, ease(since / 0.7));
  }
  float rush = sin(PI * clamp((uStory - ${f(BEATS.crumble + 0.12)} - aRand.y * 0.3) / 0.85, 0.0, 1.0));
  rush *= rush * left * step(aRand.w, 0.05);
  pos = mix(pos, uEye, rush * (0.62 + 0.28 * aRand.z));
  pos.xy += (aRand.xy - 0.5) * rush * vec2(0.9, 1.5);

  // --- The dish ---------------------------------------------------------------
  float centre = length(aTarget.xy);
  float landing = (uStory - ${f(BEATS.form)} - aRand.y * 0.11 - centre * 0.12) / 0.42;
  float landed = smoothstep(0.0, 0.55, landing);
  float refine = ease((uStory - ${f(BEATS.refine)}) / 0.3);
  vec3 goal = vec3(aTarget.xy, aTarget.z * (1.0 - refine)) * uDishSize;
  pos = mix(pos, goal, snap(landing));
  pos.xy += rot(1.57) * goal.xy * sin(clamp(landing, 0.0, 1.0) * PI) * 0.3 * uDirection * (1.0 - landed * 0.7);
  // The surface ripples once as colour arrives.
  float colourAge = uStory - ${f(BEATS.colour)} - centre * 0.4 - aRand.x * 0.06;
  pos.z += step(0.0, colourAge) * exp(-colourAge * 12.0) * sin(colourAge * 26.0) * 0.07 * (1.0 - refine);

  float flying = leave * (1.0 - landed) * left;
  float chunk = fract(aRand.z * 7.13 + aRand.x * 3.7);
  float flightSize = CUBE * (0.72 + 2.6 * pow(chunk, 5.0) + rush * 1.2);
  // Hairline gaps keep the dish visibly built from blocks until the photo takes over.
  float block = uDishCell * uDishSize * mix(0.9, 1.0, refine);
  if (left > 0.5) size = mix(mix(uLogo.z * 2.3, flightSize, leave), block, landed);
  // Each block goes once the photograph covers it, so none peek out around its edge.
  vec2 cell = floor((aTarget.xy + 0.5) / uDishCell);
  size *= 1.0 - smoothstep(0.1, 0.2, uStory - photoAt(cell, uDishCell));
  vec3 axis = onSphere(aRand.yx);
  // The folding sheet stays a sheet: its cubes lie flat and its pleats alternate in tone.
  float tumble = uFamily == 5 ? 0.12 : 1.0;
  float angle = flying * tumble * (aRand.x * 6.0 + t * 2.4 * uTumble) + (1.0 - left) * (1.0 - arrive) * 7.0 * aRand.z;

  vNormal = spin(normal, axis, angle);
  vec3 world = pos + spin(position * size, axis, angle);

  vec3 dark = vec3(0.075, 0.115, 0.14);
  vec3 light = vec3(0.86, 0.87, 0.84);
  vec3 mono = mix(dark, light, smoothstep(uTones.x, uTones.y, dot(aColour, vec3(0.299, 0.587, 0.114))));
  float pale = step(0.62, fract(aRand.x * 13.7));
  if (uFamily == 5) pale = mix(step(0.5, fract(((aRand.y - 0.5) * 2.5 + 0.5) * 0.5)), pale, step(0.8, aRand.z));
  vec3 crowd = mix(dark, light, pale);
  crowd = mix(crowd, ${rgb(COLOURS.teal)} * 0.8, step(0.93, fract(aRand.y * 9.1)));
  vec3 flight = mix(aHomeColour, crowd, smoothstep(0.02, 0.45, since));
  vBase = mix(mix(flight, mono, smoothstep(0.2, 0.9, landing)), aColour, ease(colourAge / 0.22));
  vBase *= 1.0 - rush * 0.8;
  vFlat = max(refine, left < 0.5 ? smoothstep(0.7, 1.0, arrive) : 1.0 - smoothstep(0.0, 0.12, since));

  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}
`;

/** Matte cubes under the shared key light, with a thin gold edge. */
export const cubeFragment = /* glsl */ `
varying vec3 vNormal, vBase;
varying float vFlat;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  vec3 lit = shade(vBase, n, 0.0, 0.1);
  lit += pow(1.0 - max(n.z, 0.0), 3.0) * max(n.y, 0.0) * vec3(0.83, 0.69, 0.22) * 0.14;
  gl_FragColor = vec4(mix(lit, vBase, vFlat * step(0.6, n.z)), 1.0);
}
`;
