// The room of the gift (components/event/GiftScreen.vue): one temple wall broken in two by a rift, with
// the card standing in it. On the left a colossal head asleep and channels of gold; on the right the
// same head dead, its jaws open on the orb, and channels of blood. The side the hand leans to gains
// ground on the other; the choice made, it takes the whole wall.
// The walls are drawn like the ascendancies' emblems (tools/event-art); this lights them and lets them run. The
// idols stand apart, in front of them: they breathe, their feathers sway, the one awake laughs.
import { FINISH_VERTEX } from './cardFinish/shaders'
import { reliefLetters } from './reliefLetters'

/** Both walls are drawn in the same measure: 1 wide from the screen's edge to the rift, 1.25 high. */
export const WALL = { height: 1.25, axis: .37, plateTop: .950, plateBottom: 1.160, plateHalf: .285, mouth: .7083, mouthSize: .112 }

/** What the page moves (GSAP): `gold` and `blood` are followed smoothly, the rest is taken as it is. */
export type WallState = {
  /** Where the rift is, 0 (left edge) to 1. */
  rift: number
  /** How much each side is let go, 0 to 1. */
  gold: number
  blood: number
  shake: number
  dark: number
  /** How much of the letters is there, 0 to 1. */
  words: number
}

/** How the walls lie on a screen: pixels per wall width, and where the wall starts. */
export function wallLayout(width: number, height: number) {
  const half = width / 2, tall = height > width * 1.05
  // Upright, the walls hold the lower part of the screen, cut close around the heads; the card is above
  const unit = tall ? half / .625 : Math.max(half, height / WALL.height)
  const left = Math.max(0, WALL.axis - half / unit / 2) * (half / unit < 1 ? 1 : 0)
  // On a phone the plates are too small for the buttons, which go under them
  const small = tall && unit < 480
  const top = tall ? WALL.plateBottom - (height - (small ? 72 : unit * .07)) / unit : Math.max(0, WALL.height - height / unit) * .82
  return { unit, left, top, tall, small }
}

const FRAGMENT = /* glsl */ /* wording-ignore */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uLeft, uRight, uLeftRelief, uRightRelief, uFlow, uCrack, uWords;
  uniform vec2 uSize, uHand;      // pixels; the hand, -1..1, down
  uniform vec4 uLayout;           // unit, left, top, upright
  uniform float uTime, uRift, uGold, uBlood, uShake, uDark, uBorn, uSpell;
  uniform sampler2D uLeftIdol, uRightIdol, uLeftIdolRelief, uRightIdolRelief;
  uniform vec2 uGrain;            // one pixel of the letters' map

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float saw(float x) { return abs(fract(x) - 0.5) * 2.0 - 0.5; }
  float beat(float t) { float a = fract(t), b = fract(t - 0.17); return exp(-7.0 * a) + 0.6 * exp(-9.0 * b); }
  float motes(vec2 p, float cell, float speed, float size) {
    p.x += 0.06 * sin(p.y * 3.1 + uTime * 0.4);
    vec2 g = p * cell + vec2(0.0, uTime * speed), id = floor(g), at = fract(g) - 0.5;
    float pick = hash(id);
    vec2 off = (vec2(hash(id + 4.7), hash(id + 9.2)) - 0.5) * 0.6;
    return step(0.86, pick) * smoothstep(size, 0.0, length(at - off)) * (0.3 + 0.7 * pow(0.5 + 0.5 * sin(uTime * (1.0 + pick * 2.0) + pick * 60.0), 2.0));
  }

  void main() {
    vec2 px = vUv * uSize;
    float unit = uLayout.x;
    float pulse = beat(uTime * 0.80);
    px += (vec2(noise(vec2(uTime * 31.0, 1.0)), noise(vec2(uTime * 29.0, 7.0))) - 0.5) * uShake * unit * 0.030;

    // The rift: a broken line, down the middle of the screen
    float down = px.y / unit;
    float jag = 0.026 * saw(down * 2.3 + 0.1) + 0.014 * saw(down * 6.1 + 0.37) + 0.006 * saw(down * 17.0) + 0.004 * (noise(vec2(down * 60.0, 3.0)) - 0.5);
    float riftAt = uSize.x * uRift + jag * unit;
    float side = (px.x - riftAt) / unit;                    // < 0: gold, > 0: blood
    float dead = step(0.0, side);

    // Both walls are folded on the middle of the screen: alone, one of them makes a whole room
    float mirrored = step(uSize.x * 0.5, px.x);
    vec2 wall = vec2(min(px.x, uSize.x - px.x) / unit + uLayout.y, down + uLayout.z);
    vec2 toHand = uHand * vec2(mix(1.0, -1.0, mirrored), 1.0);
    vec2 uv = wall / vec2(1.0, 1.25);
    float high = mix(texture2D(uLeftRelief, uv).b, texture2D(uRightRelief, uv).b, dead);
    vec2 at = wall + toHand * (high - 0.42) * 0.022;
    uv = at / vec2(1.0, 1.25);
    vec3 baked = mix(texture2D(uLeft, uv).rgb, texture2D(uRight, uv).rgb, dead);
    vec3 relief = mix(texture2D(uLeftRelief, uv).rgb, texture2D(uRightRelief, uv).rgb, dead);
    vec3 flow = texture2D(uFlow, uv).rgb;
    float idol = 0.0;
    {
      // the idol stands in front of its shrine, and moves: it breathes, its feathers sway, awake it laughs
      vec2 on = wall - toHand * 0.012;
      vec2 from = on - vec2(0.370, 0.490);
      float feathers = smoothstep(0.23, 0.33, length(from)) * smoothstep(0.62, 0.50, on.y);
      on += vec2(-from.y, from.x) * feathers * (0.026 + 0.022 * mix(uGold, uBlood, dead)) * sin(uTime * (0.9 + 0.5 * dead) + atan(from.x, -from.y) * 3.0);
      on -= from * 0.012 * sin(uTime * 1.15 + dead * 1.7);
      float laugh = dead * uBlood * smoothstep(0.1, 0.5, sin(uTime * 1.35)) * (0.35 + 0.65 * abs(sin(uTime * 10.0)));
      on.y -= laugh * 0.011 * smoothstep(0.700, 0.775, on.y) * smoothstep(0.17, 0.10, abs(from.x)) * (1.0 - smoothstep(0.850, 0.880, on.y));
      vec2 cut = (on - vec2(0.0, 0.12)) / vec2(0.74, 0.80);
      vec2 shadow = cut + vec2(-toHand.x * 0.010, -0.022);
      baked *= 1.0 - 0.72 * mix(texture2D(uLeftIdol, shadow, 4.0).a, texture2D(uRightIdol, shadow, 4.0).a, dead);
      vec4 drawn = mix(texture2D(uLeftIdol, cut), texture2D(uRightIdol, cut), dead);
      idol = drawn.a * step(0.0, cut.y) * step(cut.y, 1.0) * step(cut.x, 1.0);
      baked = mix(baked, drawn.rgb, idol);
      relief = mix(relief, mix(texture2D(uLeftIdolRelief, cut).rgb, texture2D(uRightIdolRelief, cut).rgb, dead), idol);
      at = mix(at, on, idol);
      uv = at / vec2(1.0, 1.25);
    }
    vec3 n = vec3(relief.xy * 2.0 - 1.0, 0.0);
    n.z = sqrt(max(0.04, 1.0 - dot(n.xy, n.xy)));

    // ---- two lights: the card's, from the rift, and the hand's
    float power = mix(uGold, uBlood, dead);
    vec3 tint = mix(vec3(1.0, 0.80, 0.53), vec3(0.86, 0.22, 0.13), dead);
    float middle = uSize.x * 0.5 / unit + uLayout.y;
    vec3 card = vec3(middle, 0.55, 0.34) - vec3(at, relief.b * 0.2);
    vec2 handAt = (uHand * 0.5 + 0.5) * uSize / unit;
    handAt.x = mix(handAt.x, uSize.x / unit - handAt.x, mirrored) + uLayout.y; handAt.y += uLayout.z;
    vec3 hand = vec3(handAt, 0.40) - vec3(at, relief.b * 0.2);
    float dc = length(card), dh = length(hand);
    float fromCard = max(dot(n, card / dc), 0.0) / (0.30 + dc * dc * 2.4);
    float fromHand = max(dot(n, hand / dh), 0.0) / (0.30 + dh * dh * 5.0);
    float glint = pow(max(dot(n, normalize(hand / dh + vec3(0.0, 0.0, 1.0))), 0.0), 24.0) / (0.4 + dh * dh * 3.0);
    float leaf = smoothstep(0.07, 0.28, baked.r - baked.b) * smoothstep(0.02, 0.12, baked.g - baked.b);
    vec3 stone = baked * mix(vec3(0.62, 0.60, 0.60), vec3(0.50, 0.40, 0.39), dead) * (0.50 + 0.75 * power);
    stone += baked * tint * (fromCard * (0.40 + 0.95 * power) + fromHand * (0.25 + 0.85 * power));
    stone += vec3(1.0, 0.76, 0.40) * leaf * glint * (0.25 + 0.75 * power);

    // the gold is a line: a sheen runs over it, again and again
    float shimmer = exp(-pow((fract((at.x - at.y * 0.5) * 0.7 - uTime * 0.085) - 0.5) * 15.0, 2.0));
    stone += tint * leaf * shimmer * (0.10 + 0.50 * power);

    // ---- what runs in the channels
    float ripple = noise(at * 46.0 + vec2(0.0, uTime * 0.9));
    float groove = smoothstep(0.40, 0.85, flow.r) * step(0.0, wall.y) * (1.0 - idol);
    float fill = -0.03 + 1.12 * power * uBorn;
    float run = flow.g + (ripple - 0.5) * 0.020;
    float wet = smoothstep(0.010, -0.010, run - fill);
    float front = exp(-abs(run - fill) * 30.0) * (1.0 - smoothstep(0.96, 1.08, fill));
    float halo = flow.b * smoothstep(0.05, -0.05, flow.g - fill);
    vec3 swell = normalize(vec3(-n.xy, 1.15));
    float shine = pow(max(dot(swell, normalize(hand / dh + vec3(0.0, 0.0, 1.0))), 0.0), 20.0) / (0.5 + dh * dh * 2.0) + 0.35 * pow(max(dot(swell, normalize(card / dc + vec3(0.0, 0.0, 1.0))), 0.0), 20.0);
    float stream = noise(vec2(flow.g * 60.0 - uTime * 0.9, dot(at, vec2(31.0, 23.0))));
    float gleam = pow(0.5 + 0.5 * sin(flow.g * 19.0 - uTime * 1.1), 10.0) * uGold;
    vec3 gold = mix(vec3(0.22, 0.10, 0.022), vec3(0.62, 0.36, 0.10), 0.25 + 0.55 * stream) + vec3(1.0, 0.74, 0.36) * (shine * 0.9 + gleam * 0.35);
    float wave = beat(uTime * 0.80 - flow.g * 0.50);
    vec3 blood = mix(vec3(0.085, 0.002, 0.004), vec3(0.34, 0.008, 0.010), 0.25 + 0.60 * stream) + vec3(0.70, 0.035, 0.018) * wave * (0.20 + 0.50 * uBlood) + vec3(1.0, 0.66, 0.58) * shine * 0.8;
    vec3 liquid = mix(gold, blood, dead) + mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.20, 0.08), dead) * front * 0.9;
    stone = mix(stone, liquid, groove * wet);
    stone += baked * mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.09, 0.045) * (1.0 + 0.8 * wave), dead) * halo * (0.3 + 0.9 * power);

    if (dead > 0.5) {
      // ---- the dead head: cracks that glow, a stare that follows, blood over the teeth
      vec3 crack = texture2D(uCrack, uv).rgb;
      crack = mix(crack, vec3(crack.b, crack.b, 0.0), idol);
      float ember = (0.12 + 0.75 * uBlood) * (0.45 + 0.75 * pulse) * (0.6 + 0.4 * ripple);
      stone += (vec3(1.0, 0.24, 0.06) * smoothstep(0.3, 0.9, crack.r) + vec3(0.42, 0.030, 0.012) * crack.g * 0.35) * ember * (1.0 - groove);
      vec2 head = at - vec2(0.370, 0.5085);
      vec2 socket = vec2(abs(head.x) - 0.0740, head.y);
      vec2 gaze = vec2(socket.x * sign(head.x), socket.y) - clamp((handAt - vec2(0.370, 0.5085)) * 0.05, -0.016, 0.016);
      float hole = 1.0 - smoothstep(0.036, 0.050, length(socket));
      float awake = 0.16 + 0.95 * uBlood + 0.25 * uBlood * pulse;
      stone += hole * awake * (vec3(1.0, 0.30, 0.08) * smoothstep(0.0125, 0.0045, length(gaze)) * 1.3 + vec3(0.75, 0.07, 0.02) * exp(-length(gaze) * 62.0) * 0.85);
      vec2 jaw = (at - vec2(0.370, 0.7083)) / vec2(0.081, 0.0705);
      float bone = smoothstep(0.05, 0.16, dot(baked, vec3(0.333)));
      float throat = (1.0 - smoothstep(0.55, 1.05, length(jaw))) * (1.0 - 0.9 * bone);
      stone += baked * vec3(1.0, 0.72, 0.48) * bone * (1.0 - smoothstep(0.95, 1.10, length(jaw))) * (0.35 + 0.9 * uBlood);
      stone += vec3(0.62, 0.035, 0.015) * throat * (0.12 + 0.55 * uBlood + 0.35 * uBlood * pulse) * (0.4 + 0.6 * relief.b);
    }

    // ---- the rift: the light of both, and what it does to its edges
    float open = 1.0 - smoothstep(0.03, 0.10, abs(uRift - 0.5) - 0.36);
    float gap = abs(side), breadth = 0.0045 + 0.0035 * noise(vec2(down * 14.0, uTime * 0.3)) + 0.012 * uShake;
    vec3 heat = mix(vec3(1.0, 0.66, 0.26), vec3(1.0, 0.13, 0.05), smoothstep(-0.012, 0.012, side));
    stone *= 1.0 - 0.55 * open * exp(-gap * 42.0);
    stone += heat * open * uBorn * (exp(-gap * 26.0) * (0.10 + 0.22 * power) + smoothstep(breadth, breadth * 0.35, gap) * 1.25 + exp(-gap * 190.0) * 0.55) * (0.85 + 0.15 * sin(uTime * 2.1 + down * 9.0));

    // ---- air: dust in the gold, embers in the blood; the dark at the edges and behind the title
    vec2 air = px / unit + uHand * 0.02;
    float specks = motes(air, 11.0, 0.22, 0.050) * 0.8 + motes(air + 3.3, 6.0, 0.17, 0.040);
    stone += mix(vec3(1.0, 0.76, 0.38), vec3(1.0, 0.24, 0.08), dead) * specks * (0.15 + 0.85 * power);
    vec2 v = (vUv - vec2(0.5, 0.52)) * vec2(0.92, 1.0);
    stone *= 1.0 - 0.62 * smoothstep(0.34, 0.74, length(v));
    float behind = exp(-pow((px.x - uSize.x * 0.5) / (unit * 0.42), 2.0) * 1.4) * (1.0 - smoothstep(0.06, 0.20, vUv.y));
    stone *= 1.0 - 0.72 * behind * (1.0 - uLayout.w);
    // Upright, the wall ends in the dark, over which the card stands
    stone *= mix(1.0, smoothstep(0.02, 0.24, wall.y), uLayout.w);
    // The plates of the words stay calm
    float plate = smoothstep(0.012, -0.004, max(abs(at.x - 0.370) - 0.292, abs(at.y - 1.055) - 0.108));
    stone *= 1.0 - 0.50 * plate * (1.0 - groove);

    // ---- the words: letters of metal set in the wall, cut to a ridge; gold here, blood there
    vec2 wordAt = px / uSize;
    vec4 word = texture2D(uWords, wordAt);
    float settle = smoothstep(0.0, 0.22, uSpell * 1.24 - noise(px * 0.055) * 0.62 - noise(px * 0.21) * 0.38);
    float under = texture2D(uWords, wordAt - uGrain * vec2(0.0, 2.6)).g;
    stone *= 1.0 - 0.90 * settle * smoothstep(0.0, 1.0, max(word.g * 0.80, under));
    if (word.b > 0.004) {
      vec2 e = uGrain * 1.1;
      vec2 slope = vec2(texture2D(uWords, wordAt + vec2(e.x, 0.0)).r - texture2D(uWords, wordAt - vec2(e.x, 0.0)).r,
                        texture2D(uWords, wordAt + vec2(0.0, e.y)).r - texture2D(uWords, wordAt - vec2(0.0, e.y)).r);
      float steep = length(slope);
      vec3 face = normalize(vec3(-slope / max(steep, 1e-4) * smoothstep(0.01, 0.10, steep) * 0.95, 0.85));
      // a flat enamel, its ridge barely told
      float day = mix(0.62, max(dot(face, normalize(vec3(-0.35, -0.78, 0.52))), 0.0), 0.42);
      vec3 toLight = vec3((uHand * 0.5 + 0.5) * uSize - px, unit * 0.30) / unit;
      float away = length(toLight);
      toLight /= away;
      float near = max(dot(face, toLight), 0.0) / (0.55 + away * away * 3.2);
      float star = pow(max(dot(face, normalize(toLight + vec3(0.0, 0.0, 1.0))), 0.0), 26.0) / (0.5 + away * away * 1.6);
      float sweep = exp(-pow((fract(uTime * 0.085 - (px.x + px.y * 0.6) / unit * 0.42) - 0.5) * 17.0, 2.0));
      vec3 goldMetal = mix(vec3(0.26, 0.115, 0.026), vec3(1.0, 0.735, 0.34), pow(day, 1.15)) + vec3(1.0, 0.72, 0.36) * near * 0.55;
      goldMetal += vec3(1.0, 0.92, 0.70) * (star * 0.85 + sweep * pow(day, 2.0) * 0.55);
      vec3 bloodMetal = mix(vec3(0.24, 0.010, 0.010), vec3(1.0, 0.225, 0.125), pow(day, 1.15)) + vec3(1.0, 0.20, 0.10) * near * 0.55;
      bloodMetal += vec3(1.0, 0.74, 0.62) * (star * 0.80 + sweep * pow(day, 2.0) * 0.40) + vec3(0.42, 0.035, 0.015) * pulse * (0.25 + 0.5 * uBlood);
      vec3 metal = mix(goldMetal, bloodMetal, dead);
      metal *= mix(mix(0.40, 1.06, smoothstep(0.0, 0.42, power)), 1.06, word.a);
      stone = mix(stone, metal, word.b * settle);
    }
    stone *= (0.25 + 0.75 * uBorn) * (1.0 - uDark);
    gl_FragColor = vec4(stone, 1.0);
  }
`

const PICTURES = { uLeft: 'wall-left', uRight: 'wall-right', uLeftRelief: 'wall-left-relief', uRightRelief: 'wall-right-relief', uFlow: 'wall-flow', uCrack: 'wall-crack' } as const
const IDOLS = { uLeftIdol: 'idol-left', uRightIdol: 'idol-right', uLeftIdolRelief: 'idol-left-relief', uRightIdolRelief: 'idol-right-relief' } as const
// A wall is large and soft: more pixels than this would not show, and would cost
const PIXELS = 2_300_000
const FRAME_MS = 1000 / 60

/** Starts the room on a canvas, with the walls of `folder`. `engrave` gives it the words to set in the wall, read where they lie. `state` is read at every image; `hand` too (-1..1, down). */
export async function startGiftWalls(canvas: HTMLCanvasElement, state: WallState, hand: { x: number, y: number }, folder: string) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false }) as WebGL2RenderingContext | null
  if (!gl) return null
  const pictures: Record<string, string> = { ...PICTURES, ...IDOLS }
  const names = Object.keys(pictures)
  const images = await Promise.all(names.map(async name => {
    const image = new Image()
    image.src = `${folder}${pictures[name]}.webp`
    await image.decode()
    return image
  }))
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'shader')
    return shader
  }
  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl.VERTEX_SHADER, FINISH_VERTEX))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.bindAttribLocation(program, 0, 'aPosition')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'program')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  names.forEach((name, i) => {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[i]!)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    const wrap = name in IDOLS ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    gl.uniform1i(at(name), i)
  })
  const uniform = { size: at('uSize'), hand: at('uHand'), layout: at('uLayout'), time: at('uTime'), rift: at('uRift'), gold: at('uGold'), blood: at('uBlood'), shake: at('uShake'), dark: at('uDark'), born: at('uBorn'), spell: at('uSpell'), grain: at('uGrain') }
  // The letters: no picture until some are given
  const letters = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + names.length)
  gl.bindTexture(gl.TEXTURE_2D, letters)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value)
  gl.uniform1i(at('uWords'), names.length)
  gl.uniform2f(uniform.grain, 1, 1)
  const sizeOf = (width: number, height: number) => {
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS / (width * height)))
    return [Math.round(width * scale), Math.round(height * scale)] as const
  }
  const engrave = (elements: HTMLElement[]) => {
    const box = canvas.getBoundingClientRect()
    if (!running || !box.width || !box.height) return
    const [w, h] = sizeOf(box.width, box.height)
    gl.activeTexture(gl.TEXTURE0 + names.length)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, reliefLetters(elements, box, w, h))
    gl.uniform2f(uniform.grain, 1 / w, 1 / h)
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const shown = { gold: 0, blood: 0, x: 0, y: 0, born: 0 }
  let frame = 0, last = 0, time = 12, running = true
  const draw = (now: number) => {
    if (!running) return
    frame = requestAnimationFrame(draw)
    if (now - last < FRAME_MS - 2) return
    const passed = Math.min(.1, (now - (last || now)) / 1000)
    last = now
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (!width || !height) return
    const [w, h] = sizeOf(width, height)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    // Reduced motion: the room is there at once and nothing moves in it by itself
    const go = (speed: number) => still.matches ? 1 : 1 - Math.exp(-passed * speed)
    if (!still.matches) time += passed
    shown.gold += (state.gold - shown.gold) * go(1.9)
    shown.blood += (state.blood - shown.blood) * go(1.9)
    shown.x += ((still.matches ? 0 : hand.x) - shown.x) * go(5)
    shown.y += ((still.matches ? 0 : hand.y) - shown.y) * go(5)
    shown.born += (1 - shown.born) * go(1.3)
    const { unit, left, top, tall } = wallLayout(width, height)
    gl.viewport(0, 0, w, h)
    gl.uniform2f(uniform.size, width, height)
    gl.uniform2f(uniform.hand, shown.x, shown.y)
    gl.uniform4f(uniform.layout, unit, left, top, tall ? 1 : 0)
    gl.uniform1f(uniform.time, time)
    gl.uniform1f(uniform.rift, state.rift)
    gl.uniform1f(uniform.gold, shown.gold)
    gl.uniform1f(uniform.blood, shown.blood)
    gl.uniform1f(uniform.shake, still.matches ? 0 : state.shake)
    gl.uniform1f(uniform.dark, state.dark)
    gl.uniform1f(uniform.born, shown.born)
    gl.uniform1f(uniform.spell, state.words)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  frame = requestAnimationFrame(draw)
  return {
    engrave,
    stop: () => {
      running = false
      cancelAnimationFrame(frame)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
