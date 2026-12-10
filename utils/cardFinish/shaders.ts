import type { CardFinish } from '~/types/card'

// The finishes as fragment shaders over a card's art. Each works on the art's own pixels, mostly in
// hue / saturation / lightness, so that the art keeps its shading whatever happens to its colours:
// - negative: black and white, then inverted, on cold paper, with blue-violet shimmers
// - polychrome: the hue turned by a slow field of ripples, the colours pushed up
// - holographic: a cold copy of the art, its hue swept by the field and a fine lattice
// - corrupted: the art bled toward red, veins pulsing through it, rows that jolt now and then
// - mirrored: the art reversed, cooled, behind glass that catches the light under the pointer

const COMMON = /* glsl */ `
  precision highp float;
  uniform sampler2D uArt;
  uniform float uTime, uSeed;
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
  // Thin crests where moving bands of light interfere, in 0..1
  float crests(vec2 uv, float t) {
    float b1 = sin(uv.x * 11.0 + uv.y * 4.5 + t * 1.6 + cos(uv.y * 4.4 - uv.x * 3.6 + t * 0.8));
    float b2 = sin(uv.x * 7.0 - uv.y * 8.0 - t * 1.1 + sin(uv.x * 6.2 + t * 0.5));
    float b3 = sin(uv.x * 3.2 + uv.y * 10.5 + t * 0.7);
    return smoothstep(0.55, 0.98, max(0.0, b1 * 0.55 + b2 * 0.35 + b3 * 0.3));
  }
`

const BODIES: Record<CardFinish, string> = {
  negative: /* glsl */ `
    void main() {
      vec4 art = texture2D(uArt, vUv);
      float t = uTime + uPointer.x * 1.2 + uPointer.y * 0.8;
      // Black and white first, then inverted
      float grey = dot(art.rgb, vec3(0.299, 0.587, 0.114));
      float inverse = 1.0 - grey;
      // Cold paper: the lights a little blue, the darks a little violet
      vec3 color = mix(vec3(0.07, 0.05, 0.13), vec3(0.9, 0.93, 1.0), inverse);
      // Shimmers of blue and violet, stronger in the light parts
      float c = crests(vUv, t);
      float hue = 0.62 + 0.1 * sin(vUv.y * 6.0 + t * 0.9);
      color += c * fromHsl(vec3(hue, 0.8, 0.6)) * (0.18 + 0.5 * inverse);
      gl_FragColor = vec4(color, art.a);
    }`,
  polychrome: /* glsl */ `
    void main() {
      vec4 art = texture2D(uArt, vUv);
      vec3 hsl = toHsl(art.rgb);
      float t = uTime * 0.55 + uPointer.x * 0.9 + uPointer.y * 0.6;
      float f = ripples((vUv - 0.5) * 3.2, t);
      hsl.x = fract(hsl.x + f * 1.6 + uTime * 0.03);
      hsl.y = min(0.85, hsl.y * 0.6 + 0.55);
      hsl.z = clamp(hsl.z * 1.04 + 0.02, 0.0, 1.0);
      vec3 color = fromHsl(hsl);
      color += crests(vUv * 0.8, t) * 0.12 * hsl.z;
      gl_FragColor = vec4(color, art.a);
    }`,
  holographic: /* glsl */ `
    void main() {
      vec4 art = texture2D(uArt, vUv);
      float t = uTime * 0.8 + uPointer.x * 1.5 + uPointer.y;
      // A cold copy of the art
      vec3 hsl = toHsl(mix(art.rgb, vec3(0.2, 0.45, 1.0), 0.45));
      // A fine lattice of diamonds that catches the light
      vec2 g = vUv * vec2(16.0, 22.0);
      float lattice = max(max(0.0, 6.0 * abs(cos(g.x)) - 5.0), max(max(0.0, 6.0 * cos(g.y + g.x) - 5.0), max(0.0, 6.0 * cos(g.y - g.x) - 5.0)));
      hsl.x = fract(hsl.x + ripples((vUv - 0.5) * 6.0, t) * 1.3 + lattice * 0.35);
      hsl.y = min(1.0, hsl.y * 1.35);
      hsl.z = hsl.z * 0.55 + 0.4;
      vec3 holo = fromHsl(hsl) * vec3(0.9, 0.85, 1.15);
      float spread = max(max(art.r, art.g), art.b) - min(min(art.r, art.g), art.b);
      float amount = 0.3 + 0.35 * spread + 0.1 * lattice;
      gl_FragColor = vec4(mix(art.rgb, holo, amount), art.a);
    }`,
  corrupted: /* glsl */ `
    void main() {
      vec2 uv = vUv;
      // Now and then a few rows jolt sideways
      float jolt = step(0.94, fract(uTime * 0.31 + uSeed));
      uv.x += jolt * (step(0.5, fract(uv.y * 9.0 + floor(uTime * 20.0) * 0.37)) - 0.5) * 0.035;
      vec4 art = texture2D(uArt, uv);
      vec3 hsl = toHsl(art.rgb);
      // Bled toward red
      hsl.x = mix(hsl.x, hsl.x > 0.5 ? 1.0 : 0.0, 0.55);
      hsl.y = min(1.0, hsl.y * 0.7 + 0.35);
      hsl.z *= 0.88;
      vec3 color = fromHsl(hsl);
      // Veins: the iso-lines of a slow field, pulsing
      float field = ripples((vUv - 0.5) * 2.6, uTime * 0.25);
      float line = abs(fract(field * 9.0) - 0.5);
      float vein = 1.0 - smoothstep(0.02, 0.07, line);
      float pulse = 0.55 + 0.45 * sin(uTime * 3.2 - field * 12.0);
      color = mix(color, vec3(1.0, 0.16, 0.08), vein * pulse * 0.85 * art.a);
      gl_FragColor = vec4(color, art.a);
    }`,
  mirrored: /* glsl */ `
    void main() {
      vec2 uv = vec2(1.0 - vUv.x, vUv.y);
      vec4 art = texture2D(uArt, uv);
      // Cooled: most of the colour drained, what is left leaning to steel blue
      float grey = dot(art.rgb, vec3(0.299, 0.587, 0.114));
      vec3 color = mix(vec3(grey), art.rgb, 0.3) * vec3(0.9, 0.97, 1.1) + 0.04;
      // The glass: a bright reflection that slides with the pointer, and a fainter one behind it
      float along = vUv.x * 0.85 + vUv.y * 0.5;
      float at = 0.65 + uPointer.x * 0.45 - uPointer.y * 0.2;
      float glint = exp(-pow((along - at) * 9.0, 2.0)) + 0.45 * exp(-pow((along - at - 0.16) * 18.0, 2.0));
      color += glint * vec3(0.85, 0.93, 1.0) * 0.55;
      gl_FragColor = vec4(color, art.a);
    }`,
}

export const FINISH_VERTEX = /* glsl */ `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`

export const finishFragment = (finish: CardFinish) => COMMON + BODIES[finish]
