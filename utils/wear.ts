/**
 * Usure procédurale : fissures, taches, éclats et ornements abîmés.
 * Tout dérive d'une graine (souvent useId()), donc le rendu serveur et le rendu
 * navigateur tirent exactement le même hasard : chaque panneau est unique,
 * mais il ne change pas d'un chargement à l'autre.
 */

export type Rand = () => number;

export function hashSeed(input: string): number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function seededRandom(seed: string | number): Rand {
  let a = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (rand: Rand, min: number, max: number) => min + rand() * (max - min);
export const pick = <T>(rand: Rand, items: readonly T[]): T => items[Math.floor(rand() * items.length)];

const r1 = (n: number) => Math.round(n * 10) / 10;

export interface CrackStroke {
  d: string;
  /** contour effilé : large à l'origine, réduit à rien au bout */
  outline: string;
  depth: number;
}

/** Transforme une ligne brisée en cassure effilée (polygone). */
function taper(rand: Rand, points: [number, number][], startWidth: number): string {
  const n = points.length;
  if (n < 2) return "";
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i];
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(n - 1, i + 1)];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const t = i / (n - 1);
    const w = (startWidth * Math.pow(1 - t, 0.75) * between(rand, 0.55, 1.35)) / 2;
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    left.push(`${r1(x + nx)} ${r1(y + ny)}`);
    right.unshift(`${r1(x - nx)} ${r1(y - ny)}`);
  }
  return `M${left.join(" L")} L${right.join(" L")} Z`;
}

/**
 * Une fissure : marche aléatoire qui part de (0, 0) vers le bas (+y),
 * dévie à chaque pas et se ramifie parfois. Les branches sont plus fines.
 */
export function crackStrokes(rand: Rand, length: number, spread = 0.5): CrackStroke[] {
  const strokes: CrackStroke[] = [];

  function walk(x: number, y: number, heading: number, remaining: number, depth: number, width: number) {
    const points: [number, number][] = [[x, y]];
    let travelled = 0;
    let wander = 0;
    while (travelled < remaining) {
      const step = between(rand, 5, 14);
      // zigzag nerveux autour d'un cap qui dérive lentement
      wander = wander * 0.45 + (rand() - 0.5) * 1.45;
      heading += (rand() - 0.5) * 0.14;
      const angle = heading + wander;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
      travelled += step;
      points.push([x, y]);
      if (depth < 2 && rand() < 0.2 && remaining - travelled > 14) {
        const side = rand() < 0.5 ? -1 : 1;
        const progress = travelled / remaining;
        walk(
          x,
          y,
          heading + side * between(rand, 0.45, 1.05) * spread * 2,
          (remaining - travelled) * between(rand, 0.3, 0.6),
          depth + 1,
          width * (1 - progress) * 0.7
        );
      }
    }
    strokes.push({
      d: `M${points.map(([px, py]) => `${r1(px)} ${r1(py)}`).join(" L")}`,
      outline: taper(rand, points, width),
      depth,
    });
  }

  walk(0, 0, Math.PI / 2 + (rand() - 0.5) * 0.7, length, 0, between(rand, 1.8, 3.2));
  return strokes;
}

/** Tirets irréguliers : un trait gravé qui s'est ébréché par endroits. */
export function chippedDash(rand: Rand, total = 400, breakChance = 0.45): string {
  const parts: number[] = [];
  let sum = 0;
  while (sum < total) {
    const solid = rand() < breakChance ? between(rand, 8, 40) : between(rand, 40, 140);
    const gap = between(rand, 1, 3.5);
    parts.push(r1(solid), r1(gap));
    sum += solid + gap;
  }
  return parts.join(" ");
}

export type GemState = "lit" | "dull" | "cracked" | "empty";

export interface OrnamentWear {
  gem: GemState;
  leaves: boolean[];
  frameDash: string;
  scrollDash: string;
  erosion: number;
  turbulenceSeed: number;
}

/** L'état d'un ornement : gemme rougeoyante, éteinte, fendue ou arrachée, feuilles perdues. */
export function ornamentWear(seed: string): OrnamentWear {
  const rand = seededRandom(seed);
  const roll = rand();
  const gem: GemState = roll < 0.28 ? "lit" : roll < 0.62 ? "dull" : roll < 0.84 ? "cracked" : "empty";
  return {
    gem,
    leaves: [0, 1, 2, 3].map(() => rand() > 0.3),
    frameDash: chippedDash(rand, 240, 0.5),
    scrollDash: chippedDash(rand, 140, 0.35),
    erosion: between(rand, 1.2, 2.2),
    turbulenceSeed: Math.floor(rand() * 997),
  };
}
