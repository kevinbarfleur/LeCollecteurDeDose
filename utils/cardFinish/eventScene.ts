// The scene of an event card, drawn whole: a niche of dark enamel and gold lines, the relic in front of it.
// Both are drawn like the ascendancies' emblems (tools/event-art), with what a light needs to play on
// them: their relief, their depth, and their own light, apart.
// - The relic is a puppet: its pieces are put together at each drawing (eventPuppet.ts), then lit here.
// - The view has depth: the hand moves, the niche sinks behind the relic.
// - The light is the hand's: it grazes the lines and catches their gold.
// - The channels fill. uStoneFlow says, for each point of them, how far the liquid runs before it gets
//   there: it leaves from under the relic, climbs along the frets and closes the frame. Gold for the
//   offering; blood for the sacrifice, which beats.
// The relic is the season's (its pictures lie beside the card's image); all the rest is the rarity's.

export const EVENT_LAYERS = ['uLight', 'uRelief', 'uStone', 'uStoneRelief', 'uStoneFlow', 'uStoneCrack'] as const
export type EventLayer = typeof EVENT_LAYERS[number]

/** The pictures of a card's scene, in the folder of its image: the sheet of the relic's pieces, with their
 *  relief and their light, then the niche. */
export function eventLayers(art: string): Record<EventLayer | 'uSheet', string> {
  const beside = (name: string) => art.replace(/[^/]+$/, `${name}.webp`)
  return {
    uSheet: beside('relic'), uLight: beside('relic-light'), uRelief: beside('relic-relief'),
    uStone: beside('niche'), uStoneRelief: beside('niche-relief'), uStoneFlow: beside('niche-flow'), uStoneCrack: beside('niche-crack'),
  }
}

const NOISE = /* glsl */ `
  uniform sampler2D uLight, uRelief, uStone, uStoneRelief, uStoneFlow, uStoneCrack;
  uniform float uReach;   // how far the liquid has been let go, 0 at rest
  uniform vec3 uBurst;    // where the light inside comes out of the relic, and how strong it is
  uniform vec4 uRelic;    // the relic: its centre and size in card widths, then how far the card is opened

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Two thumps and a rest
  float beat(float t) { float a = fract(t), b = fract(t - 0.17); return exp(-7.0 * a) + 0.6 * exp(-9.0 * b); }
  // Specks that rise, each at its own height above the card
  float motes(vec2 p, float cell, float speed, float size) {
    p.x += 0.10 * sin(p.y * 3.1 + uTime * 0.4);
    vec2 g = p * cell + vec2(0.0, uTime * speed);
    vec2 id = floor(g), at = fract(g) - 0.5;
    float pick = hash(id + uSeed);
    vec2 off = (vec2(hash(id + 4.7), hash(id + 9.2)) - 0.5) * 0.6;
    return step(0.80, pick) * smoothstep(size, 0.0, length(at - off)) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.0 + pick * 2.0) + pick * 60.0), 2.0));
  }
`

const SCENE = /* glsl */ /* wording-ignore */ `
  void main() {
    vec2 p = vec2(vUv.x, vUv.y * 1.4);                 // card widths, down
    float open = uRelic.w;
    vec2 hand = vec2(uPointer.x, -uPointer.y);          // -1..1, down
    // Left alone but opened, the card sways a little
    hand += vec2(sin(uTime * 0.55 + uSeed), cos(uTime * 0.41 + uSeed)) * 0.22 * uReach * (1.0 - min(1.0, length(hand) * 1.6));
    vec3 lamp = vec3(mix(vec2(0.24, 0.16), vec2(0.5 + hand.x * 0.62, 0.7 + hand.y * 0.82), min(1.0, uReach * 1.3)), 0.34);

    // ---- the stone, seen in depth
    vec2 q = (p - vec2(0.5, 0.7)) / mix(1.0, 1.035, open) + vec2(0.5, 0.7);
    // opened, the niche comes up into the window of the art (the seams are under the plates)
    q.y += 0.062 * open * smoothstep(0.075, 0.165, p.y) * (1.0 - smoothstep(0.80, 0.885, p.y));
    vec2 slide = hand * 0.040;
    vec2 s = q; float level = 0.0;
    for (int i = 0; i < 14; i++) {
      s = q + slide * level;
      if (texture2D(uStoneRelief, s / vec2(1.0, 1.4)).b <= level) break;
      level += 1.0 / 14.0;
    }
    vec2 suv = s / vec2(1.0, 1.4);
    vec3 baked = texture2D(uStone, suv).rgb;
    vec3 relief = texture2D(uStoneRelief, suv).rgb;
    vec3 n = normalize(vec3(relief.xy * 2.0 - 1.0, 0.0) + vec3(0.0, 0.0, 0.55));
    vec3 flow = texture2D(uStoneFlow, suv).rgb;
    float leaf = smoothstep(0.08, 0.30, baked.r - baked.b);

    vec3 way = lamp - vec3(p, -relief.b * 0.16);
    float far = length(way); way /= far;
    vec3 lit = vec3(way.x, way.y, way.z);
    float diffuse = max(dot(n, lit), 0.0) * 0.42 / (0.12 + far * far);
    float glint = pow(max(dot(n, normalize(lit + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
    float held = 0.45 + 0.55 * uReach;
    vec3 stone = baked * 0.80 + baked * LAMP * diffuse * 1.5 * held;
    stone += vec3(1.0, 0.74, 0.36) * leaf * glint * 0.9 * held / (0.35 + far * far);
    // the name's cartouche stays calm
    stone *= 1.0 - 0.56 * smoothstep(1.03, 1.12, p.y) * (1.0 - smoothstep(1.22, 1.30, p.y)) * (1.0 - open);

    // at rest the stone steps back, all the more towards its edges
    stone *= mix(0.80, 1.0, uReach) * (1.0 - 0.30 * smoothstep(0.35, 0.85, length((vUv - vec2(0.5, 0.42)) * vec2(1.0, 0.95))) * (1.0 - 0.5 * uReach));

    // ---- the liquid in its channels
    float ripple = noise(s * 46.0 + vec2(0.0, uTime * 0.9));
    float fill = REST + (1.12 - REST) * uReach * uBrand;
    float run = flow.g + (ripple - 0.5) * 0.022;
    float wet = smoothstep(0.010, -0.010, run - fill);
    float groove = smoothstep(0.42, 0.86, flow.r);
    // the liquid swells a little between its banks: that is what the lamp slides on
    vec3 swell = normalize(vec3(1.0 - relief.xy * 2.0, 1.15));
    float shine = pow(max(dot(swell, normalize(lit + vec3(0.0, 0.0, 1.0))), 0.0), 22.0) / (0.55 + far * far * 1.6);
    float front = exp(-abs(run - fill) * 26.0) * smoothstep(0.02, 0.10, uReach) * (1.0 - smoothstep(0.98, 1.10, fill));
    float halo = flow.b * smoothstep(0.05, -0.05, flow.g - fill);
    LIQUID

    // opened, the frame steps back behind the plates, and the window keeps its light for the niche
    stone *= 1.0 - 0.30 * open * smoothstep(0.440, 0.447, max(abs(p.x - 0.5), (abs(p.y - 0.7) - 0.7) + 0.5));
    stone *= 1.0 - 0.45 * open * smoothstep(0.17, 0.19, p.y) * (1.0 - smoothstep(0.78, 0.80, p.y)) * smoothstep(0.27, 0.36, abs(p.x - 0.5)) * (1.0 - smoothstep(0.440, 0.447, abs(p.x - 0.5)));

    // ---- the relic: its shadow first, away from the lamp
    vec2 middle = uRelic.xy; float side = uRelic.z * (1.0 + 0.035 * uReach * (1.0 - open));
    vec2 r = (p - middle) / side + 0.5 - hand * -0.010;
    vec2 fall = (p - middle - (p - lamp.xy) * 0.075 - vec2(0.0, 0.022)) / side + 0.5;
    float shade = 0.0;
    if (fall.x > 0.0 && fall.x < 1.0 && fall.y > 0.0 && fall.y < 1.0) shade = (texture2D(uArt, fall, 5.0).a * 0.65 + texture2D(uArt, fall, 3.5).a * 0.35) * smoothstep(0.0, 0.02, min(min(fall.x, 1.0 - fall.x), min(fall.y, 1.0 - fall.y)));
    stone *= 1.0 - 0.74 * shade;

    // the light inside, coming out: rays that turn slowly, over the stone behind the relic
    vec2 out_ = (p - middle) / side + 0.5 - hand * -0.010 - uBurst.xy;
    float away = length(out_);
    float round = atan(out_.y, out_.x);
    float rays = 0.55 * pow(0.5 + 0.5 * sin(round * 9.0 + uTime * 0.31), 3.0) + 0.45 * pow(0.5 + 0.5 * sin(round * 14.0 - uTime * 0.47 + 1.7), 4.0);
    stone += BURST * uBurst.z * (rays * 0.52 * exp(-away * 5.0) * smoothstep(0.04, 0.16, away) + 0.62 * exp(-away * away * 46.0)) + baked * BURST * uBurst.z * 5.0 * exp(-away * 5.5);

    vec3 color = stone;
    // dust hanging in the niche, behind the relic
    color += DUST * noise(p * 3.2 + vec2(uTime * 0.05, uTime * 0.11)) * relief.b * (0.05 + 0.10 * uReach);

    if (r.x > 0.0 && r.x < 1.0 && r.y > 0.0 && r.y < 1.0) {
      // (its pieces have already moved with the hand, each at its own depth)
      vec4 art = texture2D(uArt, r, -0.4);
      art.rgb /= max(art.a, 0.004);
      art.a *= smoothstep(0.004, 0.012, min(min(r.x, 1.0 - r.x), min(r.y, 1.0 - r.y)));
      vec3 form = texture2D(uRelief, r).rgb;
      vec3 m = vec3(form.x * 2.0 - 1.0, -(form.y * 2.0 - 1.0), 0.0);
      m.z = sqrt(max(0.02, 1.0 - dot(m.xy, m.xy)));
      vec3 toLamp = normalize(lamp + vec3(0.0, 0.0, 0.10) - vec3(p, 0.10));
      float bright = max(dot(m, toLamp), 0.0);
      float spark = pow(max(dot(m, normalize(toLamp + vec3(0.0, 0.0, 1.0))), 0.0), 38.0);
      float edge = pow(1.0 - m.z, 2.5) * max(dot(m.xy, normalize(toLamp.xy + 0.001)), 0.0);
      float metal = smoothstep(0.10, 0.34, art.r - art.b) * smoothstep(0.02, 0.14, art.g - art.b);
      vec3 body = art.rgb * (0.86 + 0.62 * bright * held) + LAMP * art.rgb * spark * metal * 1.6 * held + LAMP * edge * 0.16 * held;
      // what is inside lights the pieces around it, on the side that faces it
      vec3 toBurst = normalize(vec3(-out_, 0.10));
      body += (art.rgb * 1.3 + metal * 0.16) * BURST * uBurst.z * max(dot(m, toBurst), 0.0) * 2.3 * exp(-away * 5.2) * smoothstep(0.09, 0.18, away);
      // a sheen that runs over the gold, slowly, again and again
      float sheen = exp(-pow((fract((r.x + r.y * 0.55) * 0.55 - uTime * 0.115 + uSeed) - 0.5) * 15.0, 2.0));
      body += SHEEN * metal * sheen * (0.30 + 0.35 * uReach);
      body += texture2D(uLight, r, -0.4).rgb;
      color = mix(color, body, art.a);
    }

    // ---- in front of everything, specks, on two depths
    float rise = motes(p + hand * 0.05, 9.0, 0.30, 0.055) * 0.8 + motes(p + hand * 0.10 + 3.3, 5.0, 0.24, 0.045);
    color += MOTE * rise * (0.25 + 0.95 * uReach) * (1.0 - 0.7 * smoothstep(0.98, 1.10, p.y));

    // the edge of the slab, worn and lit from the lamp's side
    vec2 rimAt = min(vUv, 1.0 - vUv) * vec2(1.0, 1.4);
    color *= smoothstep(-0.004, 0.030, min(rimAt.x, rimAt.y)) * 0.45 + 0.55;
    gl_FragColor = vec4(color, 1.0);
  }
`

const LOOK = {
  offering: {
    BURST: 'vec3(1.0, 0.66, 0.24)', SHEEN: 'vec3(1.0, 0.80, 0.46)', LAMP: 'vec3(1.0, 0.80, 0.54)', DUST: 'vec3(0.80, 0.52, 0.22)', MOTE: 'vec3(1.0, 0.74, 0.34)', REST: '0.13',
    LIQUID: /* glsl */ `
    // metal, not light: dark, and bright only where it faces the lamp
    float stream = noise(vec2(flow.g * 60.0 - uTime * 0.9, dot(s, vec2(31.0, 23.0))));
    float gleam = pow(0.5 + 0.5 * sin(flow.g * 21.0 - uTime * 1.1), 10.0) * uReach;
    vec3 gold = mix(vec3(0.20, 0.088, 0.020), vec3(0.58, 0.33, 0.095), 0.25 + 0.55 * stream);
    gold += vec3(1.0, 0.74, 0.36) * (shine * (0.55 + 0.75 * uReach) + gleam * 0.30);
    gold = gold * mix(0.70, 1.0, uReach) + vec3(1.0, 0.72, 0.36) * front * 0.95;
    stone = mix(stone, gold, groove * wet);
    stone += baked * vec3(1.0, 0.56, 0.20) * halo * (0.20 + 0.75 * uReach) + vec3(1.0, 0.58, 0.22) * flow.b * front * 0.16;`,
  },
  sacrifice: {
    BURST: 'vec3(1.0, 0.13, 0.045)', SHEEN: 'vec3(1.0, 0.36, 0.20)', LAMP: 'vec3(1.0, 0.70, 0.55)', DUST: 'vec3(0.62, 0.07, 0.04)', MOTE: 'vec3(1.0, 0.26, 0.10)', REST: '0.30',
    LIQUID: /* glsl */ `
    float pulse = beat(uTime * 0.80 - flow.g * 0.55);
    float stream = noise(vec2(flow.g * 50.0 - uTime * 0.6, dot(s, vec2(31.0, 23.0))));
    vec3 blood = mix(vec3(0.075, 0.002, 0.004), vec3(0.30, 0.008, 0.010), 0.25 + 0.60 * stream);
    blood += vec3(0.62, 0.030, 0.016) * pulse * (0.22 + 0.42 * uReach);
    blood += vec3(1.0, 0.66, 0.58) * shine * (0.50 + 0.80 * uReach);
    blood += vec3(1.0, 0.20, 0.08) * front * 0.70;
    stone = mix(stone, blood, groove * wet);
    stone += baked * vec3(1.0, 0.09, 0.045) * halo * (0.35 + 0.80 * uReach + 0.95 * pulse) + vec3(0.8, 0.06, 0.02) * flow.b * front * 0.16;
    // the stone gives way: cracks, lit from behind at each beat
    vec3 crack = texture2D(uStoneCrack, suv).rgb;
    float ember = (0.22 + 0.30 * uReach + 0.62 * beat(uTime * 0.80 - 0.25)) * (0.55 + 0.45 * ripple);
    stone += (vec3(1.0, 0.24, 0.06) * smoothstep(0.25, 0.9, crack.r) + vec3(0.42, 0.030, 0.012) * crack.g * 0.40) * ember * (1.0 - groove);`,
  },
}

export function eventScene(finish: keyof typeof LOOK) {
  let body = SCENE
  for (const [name, value] of Object.entries(LOOK[finish])) body = body.replaceAll(name === 'LAMP' ? /\bLAMP\b/g : new RegExp(`\\b${name}\\b`, 'g'), value)
  return NOISE + body
}
