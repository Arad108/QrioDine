import { COLOURS } from '../logo';
import { BEATS } from '../timeline';
import { COMMON, f, rgb } from './common';

const HERO_DARK = [3, 11, 16];
const DEEP_NAVY = [13, 37, 51];
/** Must equal --color-midnight-navy: the canvas disappears on to the menu's background. */
const MENU_NAVY = [8, 22, 32];

/** Navy room with the opening ripple, ending as the menu's exact background colour. */
export const roomFragment = /* glsl */ `
uniform float uStory, uAspect, uHorizon, uWarmth;
varying vec2 vNdc;
${COMMON}
void main() {
  vec2 p = vec2(vNdc.x * uAspect, vNdc.y - uHorizon) / max(uAspect, 0.7);
  float d = length(p);
  vec3 c = mix(${rgb(DEEP_NAVY)}, ${rgb(HERO_DARK)}, smoothstep(0.0, 1.35, d));
  c = mix(${rgb(HERO_DARK)}, c, 0.35 + 0.65 * smoothstep(0.1, 1.2, uStory));
  c += vec3(0.05, 0.034, 0.018) * uWarmth * (1.0 - smoothstep(0.0, 1.0, d)); // table light for the food

  // Rings on still water, seen at a low angle under the spark.
  float age = uStory - ${f(BEATS.ripple)};
  float w = length(vec2(p.x, (p.y + 0.13) * 4.2));
  float front = 1.5 * (1.0 - exp(-max(age, 0.0) * 2.6));
  float rings = sin((w - front) * 52.0) * exp(-abs(w - front * 0.72) * 5.5) * step(w, front);
  float fade = step(0.0, age) * (1.0 - smoothstep(0.25, 0.75, age));
  c += ${rgb(COLOURS.teal)} * max(rings, 0.0) * fade * 0.3;

  float flat_ = smoothstep(${f(BEATS.refine)}, ${f(BEATS.end - 0.05)}, uStory);
  c = mix(c, ${rgb(MENU_NAVY)}, flat_);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * (1.0 - flat_); // dither: stops banding on OLED
  gl_FragColor = vec4(c, 1.0);
}
`;

/** Darkens the whole screen except a window in the shape of the coming dish. */
export const veilFragment = /* glsl */ `
uniform sampler2D uPhoto;
uniform float uStory, uHasDish;
uniform vec4 uDishRect; // centre xy, half-size xy in NDC
varying vec2 vNdc;
void main() {
  float pulse = smoothstep(${f(BEATS.veilIn)}, ${f(BEATS.veilIn + 0.2)}, uStory)
    * (1.0 - smoothstep(${f(BEATS.veilOut - 0.25)}, ${f(BEATS.veilOut)}, uStory));
  vec2 uv = (vNdc - uDishRect.xy) / uDishRect.zw * 0.5 + 0.5;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float window = texture2D(uPhoto, uv).a * inside * uHasDish;
  gl_FragColor = vec4(0.008, 0.022, 0.032, pulse * 0.84 * (1.0 - window));
}
`;

/** Reveals the photograph block by block, on the same grid the cubes occupy. */
export const dishFragment = /* glsl */ `
uniform sampler2D uPhoto;
uniform float uStory, uDishCell;
varying vec2 vUv;
${COMMON}
void main() {
  vec4 photo = texture2D(uPhoto, vUv);
  vec2 block = floor(vUv / uDishCell);
  float shown = smoothstep(0.0, 0.16, uStory - photoAt(block, uDishCell));
  gl_FragColor = vec4(photo.rgb, photo.a * shown);
}
`;
