import type { CardFinish } from '~/types/card'
import { ORB_ALONE } from './eventPuppet'
import { eventScene } from './eventScene'

/** What the shared renderer draws: a card's art through its finish, the whole scene of an event card, or its Vaal orb alone. */
export type FinishShader = CardFinish | 'orb'

// The finishes as fragment shaders over a card's art. Each works on the art's own pixels, mostly in
// hue / saturation / lightness, so that the art keeps its shading whatever happens to its colours:
// - corrupted: the art bled toward red, veins pulsing through it, rows that jolt now and then.
// uBrand (0 to 1) is how far the finish has taken the art: 1 at rest, rising when the Altar brands
// a card, so the corruption spreads from the art's heart instead of appearing at once.

const COMMON = /* glsl */ `
  precision highp float;
  uniform sampler2D uArt;
  uniform float uTime, uSeed, uBrand;
  uniform vec2 uPointer;   // -1..1, the pointer over the card
  varying vec2 vUv;

  vec3 toHsl(vec3 c) {
    float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
    float l = (hi + lo) * 0.5;
    if (hi - lo < 1e-5) return vec3(0.0, 0.0, l);
    float d = hi - lo;
    float s = l < 0.5 ? d / (hi + lo) : d / (2.0 - hi - lo);
    float h = hi == c.r ? (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0) : hi == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
    return vec3(h / 6.0, s, l);
  }
  float channel(float p, float q, float t) {
    t = fract(t);
    if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
    if (t < 0.5) return q;
    if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
    return p;
  }
  vec3 fromHsl(vec3 hsl) {
    if (hsl.y < 1e-5) return vec3(hsl.z);
    float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
    float p = 2.0 * hsl.z - q;
    return vec3(channel(p, q, hsl.x + 1.0 / 3.0), channel(p, q, hsl.x), channel(p, q, hsl.x - 1.0 / 3.0));
  }
  // Overlapping ripples from three drifting centres: a slow, smooth field in 0..1
  float ripples(vec2 p, float t) {
    vec2 a = vec2(sin(t * 0.21 + uSeed), cos(t * 0.17 + uSeed * 1.3)) * 0.9;
    vec2 b = vec2(cos(t * 0.13 - uSeed), sin(t * 0.19 + uSeed * 0.7)) * 1.1;
    vec2 c = vec2(sin(t * 0.11 + uSeed * 2.1), sin(t * 0.23 - uSeed)) * 0.8;
    float v = cos(length(p - a) * 4.1) + sin(length(p - b) * 3.3) * cos((p.y - b.y) * 5.2) + cos(length(p - c) * 2.7) * sin((p.x - c.x) * 4.6);
    return 0.5 + v / 6.0;
  }
`

const BODIES: Record<FinishShader, string> = {
  corrupted: /* glsl */ `
    void main() {
      vec2 uv = vUv;
      // The corruption reaches out from the art's heart while the card is branded
      float reach = smoothstep(uBrand * 1.25 - 0.18, uBrand * 1.25, length((vUv - 0.5) * vec2(1.0, 1.15)) + ripples((vUv - 0.5) * 4.0, 3.0) * 0.12);
      float taken = 1.0 - reach;
      // Now and then a few rows jolt sideways
      float jolt = step(0.94, fract(uTime * 0.31 + uSeed)) * taken;
      uv.x += jolt * (step(0.5, fract(uv.y * 9.0 + floor(uTime * 20.0) * 0.37)) - 0.5) * 0.035;
      vec4 art = texture2D(uArt, uv);
      vec3 hsl = toHsl(art.rgb);
      // Bled toward red
      hsl.x = mix(hsl.x, hsl.x > 0.5 ? 1.0 : 0.0, 0.55);
      hsl.y = min(1.0, hsl.y * 0.7 + 0.35);
      hsl.z *= 0.88;
      vec3 color = mix(art.rgb, fromHsl(hsl), taken);
      // Veins: the iso-lines of a slow field, pulsing
      float field = ripples((vUv - 0.5) * 2.6, uTime * 0.25);
      float line = abs(fract(field * 9.0) - 0.5);
      float vein = 1.0 - smoothstep(0.02, 0.07, line);
      float pulse = 0.55 + 0.45 * sin(uTime * 3.2 - field * 12.0);
      color = mix(color, vec3(1.0, 0.16, 0.08), vein * pulse * 0.85 * art.a * taken);
      // The front of the spreading corruption burns for a moment
      float front = (1.0 - smoothstep(0.0, 0.09, abs(reach - 0.5) * 2.0)) * (1.0 - step(0.999, uBrand));
      color = mix(color, vec3(1.0, 0.35, 0.12), front * 0.8 * art.a);
      gl_FragColor = vec4(color, art.a);
    }`,
  offering: eventScene('offering'),
  sacrifice: eventScene('sacrifice'),
  orb: ORB_ALONE,
}

export const FINISH_VERTEX = /* glsl */ `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`

export const finishFragment = (finish: FinishShader) => COMMON + BODIES[finish]
