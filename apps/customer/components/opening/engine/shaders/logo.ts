import { COLOURS, D_CENTRE, LOGO_LEFT, LOGO_SIZE, LOGO_WIDTH, POINTER, Q } from '../logo';
import { BEATS } from '../timeline';
import { COMMON, f, rgb, vec } from './common';

/** The teal leaf from which everything starts. */
export const sparkFragment = /* glsl */ `
uniform float uSpark;
varying vec2 vUv;
void main() {
  vec2 p = mat2(0.82, -0.57, 0.57, 0.82) * ((vUv - 0.5) * 2.0);
  // A leaf is where two discs overlap.
  float leaf = max(length(p - vec2(0.0, 0.34)), length(p + vec2(0.0, 0.34))) - 0.56;
  float aa = fwidth(leaf);
  float body = 1.0 - smoothstep(-aa, aa, leaf);
  vec3 c = mix(${rgb(COLOURS.teal)}, ${rgb(COLOURS.aqua)}, smoothstep(-0.25, 0.25, p.y));
  c = mix(vec3(0.85, 0.98, 0.96), c, smoothstep(0.02, 0.05, abs(p.y)));
  float light = exp(-dot(p, p) * 5.0) * 0.2 * (1.0 - smoothstep(0.6, 1.0, length(p)));
  gl_FragColor = vec4(mix(${rgb(COLOURS.teal)}, c, body), max(body, light) * uSpark);
}
`;

/** vPx is the position in logo pixels. */
export const logoVertex = /* glsl */ `
attribute vec2 aPx;
varying vec2 vPx;
void main() { vPx = aPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const LOGO = /* glsl */ `
uniform sampler2D uLogoArt;
uniform float uStory;
varying vec2 vPx;
${COMMON}
vec2 artUv(vec2 p) { return vec2(p.x / ${f(LOGO_SIZE[0])}, 1.0 - p.y / ${f(LOGO_SIZE[1])}); }
// 1 until the crumble reaches this point.
float standing(vec2 p) {
  return step(uStory, crumbleAt((p.x - ${f(LOGO_LEFT)}) / ${f(LOGO_WIDTH)}, hash(floor(p / 1.3))));
}
`;

/**
 * The mark. One picture, four parts that arrive in their own way: the Q is drawn round, the
 * QR code springs up, the finger slides in and the D unrolls. At rest it is the plain artwork.
 */
export const markFragment = /* glsl */ `
uniform float uDraw, uBody, uCode, uPoint, uUnfurl, uRelief;
${LOGO}
const vec2 TIP = ${vec(POINTER.tip)};
const vec2 END = ${vec(POINTER.end)};
float pointerZone(vec2 p) {
  vec2 d = END - TIP;
  float t = clamp(dot(p - TIP, d) / dot(d, d), 0.0, 1.0);
  return step(length(p - TIP - d * t), mix(5.5, 12.6, smoothstep(0.0, 0.35, t)));
}
// Artwork is stored with premultiplied alpha, so parts can simply be added.
vec4 art(vec2 p) { return texture2D(uLogoArt, artUv(p)); }
void main() {
  vec2 p = vPx;
  vec2 e = (p - ${vec(Q.centre)}) / ${vec(Q.radii)};
  float ring = length(e);
  float outside = step(${f(1 + (Q.half + 0.6) / Q.radii[1])}, ring);
  float inside = step(ring, ${f(1 - (Q.half + 0.6) / Q.radii[0])});

  // Q: drawn clockwise from the finger, behind the sauce; a hairline that fills out.
  float turn = fract((-atan(-e.y, e.x) - 0.85) / (2.0 * PI));
  float drawn = smoothstep(0.0, 0.03, uDraw * 1.04 - turn);
  float band = 1.0 - smoothstep(-0.02, 0.0, abs(ring - 1.0) - mix(0.025, 0.24, uBody));
  vec4 c = art(p) * drawn * band * (1.0 - outside) * (1.0 - inside) * (1.0 - pointerZone(p));

  // QR code: springs from its own centre.
  vec2 q = (p - ${vec(Q.centre)}) / max(uCode, 0.001) + ${vec(Q.centre)};
  float qr = step(length((q - ${vec(Q.centre)}) / ${vec(Q.radii)}), ${f(1 - (Q.half + 0.6) / Q.radii[0])});
  c += art(q) * qr * (1.0 - pointerZone(q)) * step(0.01, uCode) * (1.0 - c.a);

  // Finger: slides up along its own length.
  vec2 h = p - normalize(END - TIP) * 46.0 * (1.0 - uPoint);
  vec4 finger = art(h) * pointerZone(h) * clamp(uPoint * 2.5, 0.0, 1.0);
  c = finger + c * (1.0 - finger.a);

  // D: unrolls clockwise from where it meets the Q.
  vec2 d = p - ${vec(D_CENTRE)};
  float along = (2.6 - atan(-d.y, d.x)) / 4.9;
  c += art(p) * outside * (1.0 - pointerZone(p)) * smoothstep(0.0, 0.05, uUnfurl * 1.06 - along) * (1.0 - c.a);

  vec3 colour = c.rgb / max(c.a, 0.001);
  // While forming it reads as a solid, lit object; this fades to the flat logo.
  if (uRelief > 0.0) {
    float o = 1.6;
    vec2 slope = vec2(
      texture2D(uLogoArt, artUv(p + vec2(o, 0.0)), 2.5).a - texture2D(uLogoArt, artUv(p - vec2(o, 0.0)), 2.5).a,
      texture2D(uLogoArt, artUv(p - vec2(0.0, o)), 2.5).a - texture2D(uLogoArt, artUv(p + vec2(0.0, o)), 2.5).a
    );
    float key = dot(normalize(vec3(-slope * 2.2, 1.0)), normalize(vec3(-0.45, 0.75, 0.65)));
    vec3 solid = colour * (0.5 + 0.85 * max(key, 0.0)) + pow(max(key, 0.0), 14.0) * vec3(0.2, 0.25, 0.25);
    colour = mix(colour, solid, uRelief);
  }
  gl_FragColor = vec4(colour, c.a * standing(p));
}
`;

export const typeFragment = /* glsl */ `
${LOGO}
void main() {
  vec4 c = texture2D(uLogoArt, artUv(vPx));
  // Appears where the stream of cubes has just landed, left to right; the tagline follows.
  float at = ${f(BEATS.lockup + 0.1)} + (vPx.x - ${f(LOGO_LEFT)}) / ${f(LOGO_WIDTH)} * 0.13 + step(256.0, vPx.y) * 0.05;
  float shown = smoothstep(0.0, 0.07, uStory - at - hash(floor(vPx / 1.6)) * 0.03);
  gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a * shown * standing(vPx));
}
`;
