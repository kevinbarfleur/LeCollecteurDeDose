import gsap from "gsap";

// Positions et angles sur la table. Les petites variations évitent un éventail régulier.
const landings = [
  [-0.63, 0.04, -34, false],
  [0.41, 0.32, 24, true],
  [-0.23, -0.44, 11, true],
  [0.76, -0.15, 32, false],
  [-0.83, 0.38, -19, true],
  [0.08, 0.49, -13, false],
  [0.48, -0.5, 42, true],
  [-0.43, 0.57, 21, false],
  [-0.06, -0.14, -8, true],
] as const;

export function playHomeCardDrop(
  cards: HTMLElement[],
  shadows: HTMLElement[],
  surface: HTMLElement,
  targetX: number,
  stageWidth: number,
  rotations: number[],
  onComplete: () => void,
) {
  const timeline = gsap.timeline({ onComplete });
  const spread = stageWidth / 2 - 44;
  const jitter = gsap.utils.random(-1, 1, 0.01, true);

  timeline.fromTo(surface, { opacity: 0 }, { opacity: 1, duration: 0.42 }, 0);
  timeline.to(surface, { opacity: 0, duration: 0.58, ease: "sine.inOut" }, 1.98);

  cards.forEach((card, index) => {
    const shadow = shadows[index];
    const face = card.querySelector<HTMLElement>(".flip-card");
    const [direction, distance, angle, faceUp] = landings[index % landings.length]!;
    const x = direction * spread + jitter() * 10;
    const y = 33 + distance * 98 + jitter() * 8;
    const rotation = angle + jitter() * 9;
    const lean = 57 + jitter() * 2;
    const touch = 0.52 + index * 0.023;
    const bounce = 0.14 + index % 3 * 0.044;
    const collect = 1.36 + index % 3 * 0.048;
    const join = 1.86 + index * 0.048;
    const offset = Math.min(cards.length - 1 - index, 4) * 3;

    timeline.set(card, {
      x: -20 + index * 1.3, y: -79 - index * 2.1, z: 375 + index * 3,
      rotateX: 32, rotateY: -12, rotateZ: -19 + index * 0.6,
      opacity: 0, zIndex: index + 1,
    }, 0);
    timeline.to(card, { opacity: 1, duration: 0.13, ease: "power1.out" }, 0);
    timeline.to(card, {
      x: x * 0.15, y: y * 0.3 + 18, z: 0,
      rotateX: lean + 13, rotateY: -3, rotateZ: rotation * 0.6,
      duration: touch, ease: "power2.in",
    }, 0);
    timeline.to(card, {
      x: x * 0.58, y: y * 0.53 - 6, z: 14 + index % 3 * 9,
      rotateX: lean - 12 - index % 3 * 8, rotateY: direction * 13, rotateZ: rotation * 1.15,
      duration: bounce, ease: "power2.out",
    }, touch);
    timeline.to(card, {
      x, y, z: index * 0.65, rotateX: lean, rotateY: 0, rotateZ: rotation,
      duration: 0.38 + index % 3 * 0.045, ease: "power2.out",
    }, touch + bounce);
    if (faceUp && face) {
      timeline.to(face, {
        rotateY: direction < 0 ? -180 : 180, duration: bounce + 0.28, ease: "power2.inOut",
      }, touch - 0.035);
      timeline.to(face, { rotateY: 0, duration: 0.32, ease: "sine.inOut" }, collect + 0.08);
    }

    // Les deux moitiés convergent par des arcs distincts, puis s’intercalent.
    timeline.to(card, {
      x: targetX + (index % 2 ? 1 : -1) * spread * 0.42,
      y: index % 2 ? -5 : 61, z: 16 + index % 3 * 5,
      rotateX: 43, rotateY: index % 2 ? 11 : -12, rotateZ: index % 2 ? 17 : -22,
      duration: 0.36, ease: "power2.inOut",
    }, collect);
    timeline.to(card, {
      x: targetX - offset, y: -offset, z: 0, rotateX: 0, rotateY: 0, rotateZ: rotations[index],
      duration: 0.34, ease: "power3.out",
    }, join);

    if (shadow) {
      timeline.fromTo(shadow, {
        x: 0, y: 34, rotateZ: -16, scale: 0.68, opacity: 0,
      }, {
        x: x * 0.15, y: y * 0.3 + 26, scale: 0.92, opacity: 0.64,
        duration: touch, ease: "power2.in",
      }, 0);
      timeline.to(shadow, {
        x, y: y + 5, rotateZ: rotation * 0.68, scale: 1, opacity: 0.86,
        duration: bounce + 0.4, ease: "power2.out",
      }, touch);
      timeline.to(shadow, { opacity: 0, duration: 0.26 }, collect);
    }
  });
  return timeline;
}
