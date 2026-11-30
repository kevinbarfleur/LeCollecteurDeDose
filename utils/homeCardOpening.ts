import gsap from "gsap";
import type { playHomeCardDrop } from "~/utils/homeCardDrop";

// Spread across the table, depth, final angle, and which cards catch an edge.
const landings = [
  { across: -0.75, depth: 0.13, yaw: -27, turn: false },
  { across: 0.74, depth: 0.26, yaw: 29, turn: true },
  { across: -0.1, depth: -0.37, yaw: 11, turn: false },
  { across: 0.23, depth: 0.55, yaw: -19, turn: false },
  { across: -0.37, depth: 0.51, yaw: -34, turn: false },
  { across: 0.43, depth: -0.28, yaw: 14, turn: false },
  { across: -0.55, depth: -0.2, yaw: -7, turn: false },
  { across: -0.91, depth: -0.22, yaw: 34, turn: true },
  { across: 0.11, depth: 0.13, yaw: -4, turn: false },
] as const;

const radians = Math.PI / 180;
const tableTilt = 56;
const tableCos = Math.cos(tableTilt * radians);
const tableSin = Math.sin(tableTilt * radians);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (from: number, to: number, t: number) => from + (to - from) * t;

export const OPENING_DRAW_ROTATION = -3;
export const DECK_STACK_STEP = 3;

export const playCardOpening: typeof playHomeCardDrop = (
  cards, shadows, surface, targetX, stageWidth, rotations, onComplete,
) => {
  const width = cards[0]?.offsetWidth ?? 130;
  const height = cards[0]?.offsetHeight ?? 182;
  // About 0.3 mm thick for a standard 63 mm wide card.
  const halfThickness = width * 0.0024;
  const stage = surface.parentElement;
  const stageHeight = stage?.clientHeight ?? height;
  const projection = stage && getComputedStyle(stage);
  const cameraZ = Number.parseFloat(projection?.perspective ?? "") || 960;
  const [originX = stageWidth / 2, originY = stageHeight * 0.4] =
    projection?.perspectiveOrigin.split(" ").map(value => Number.parseFloat(value)) ?? [];
  const cameraX = originX - stageWidth / 2;
  const cameraY = originY - stageHeight / 2;
  const runway = Math.max(0, stageWidth / 2 - width * 0.61);
  const tableY = height * 0.18;
  const dropHeight = (stageHeight * 0.57 + height * 0.5) / tableSin;
  const impactX = -runway * 0.17;
  const impactDepth = -height * 0.07;
  const impactRoll = 17;
  const impactPitch = 6;
  const impactYaw = -13;
  const liftStart = 1.84;
  const gatherEnd = 2.26;
  const drawStart = 2.09;
  const end = 2.86;
  const topCard = cards.length - 1;
  const drawTargetX = -targetX; // The two stacks are mirrored around the stage center.

  // The two axes are measured in table space. The lowest corner determines the support height.
  const impactSupport = width / 2 * Math.sin(impactRoll * radians)
    + height / 2 * Math.cos(impactRoll * radians) * Math.sin(impactPitch * radians);

  const renderCards = cards.map((card, index) => {
    const landing = landings[index % landings.length]!;
    const shadow = shadows[index];
    const hit = 0.59 + index * 0.009;
    const settle = landing.turn ? 0.37 + index * 0.009 : 0.21 + index * 0.009;
    const coast = settle + 0.26;
    const collect = hit + coast - (landing.turn ? 0.07 : 0.12);
    const layers = Math.max(0, Math.min(topCard - 1 - index, 4));
    const tableOffset = layers * width * 0.01;
    const deckOffset = layers * DECK_STACK_STEP;
    const contactHeight = halfThickness + index * halfThickness;
    const landingX = landing.across * runway;
    const landingDepth = landing.depth * height;
    const restRoll = landing.turn ? 180 : 0;
    const finalYaw = rotations[index] ?? 0;

    const front = card.querySelector<HTMLElement>(".flip-card__face--front");
    const back = card.querySelector<HTMLElement>(".flip-card__face--back");
    let showFront: boolean | undefined;

    card.classList.add("arriving-card--paper");
    card.style.zIndex = String(index + 1);
    card.style.opacity = "1";
    card.style.willChange = "transform";
    for (const face of [front, back]) {
      if (face) face.style.transform = `translateZ(${halfThickness}px)`;
    }

    return (time: number) => {
      let x: number;
      let depth: number;
      let yaw: number;
      let pitch: number;
      let roll: number;
      let clearance = 0;
      let tilt = tableTilt;
      let originY = tableY;
      let lift = 0;

      if (time < hit) {
        const p = time / hit;
        x = impactX - width * 0.25 * (1 - p);
        depth = impactDepth - height * 0.24 * (1 - p);
        yaw = mix(-9, impactYaw, p);
        pitch = mix(-5, impactPitch, p);
        roll = mix(7, impactRoll, p);
        clearance = dropHeight * (1 - p) * (1 + p * 0.52) + index * 2 * halfThickness * (1 - p);
      } else {
        const afterHit = time - hit;
        const p = clamp(afterHit / settle);
        const slide = 1 - (1 - clamp(afterHit / coast)) ** 2;
        x = mix(impactX, landingX, slide);
        depth = mix(impactDepth, landingDepth, slide);
        yaw = mix(impactYaw, landing.yaw, slide);
        pitch = impactPitch * (1 - p) * (1 - 2 * p);
        roll = landing.turn
          ? mix(impactRoll, restRoll, p)
          : impactRoll * (1 - p) * (1 - 2.7 * p);
        const bounceHeight = landing.turn ? width * 0.42 : height * 0.038;
        const centerHeight = impactSupport * (1 - p) + 4 * bounceHeight * p * (1 - p);
        const support = width / 2 * Math.abs(Math.sin(roll * radians))
          + height / 2 * Math.abs(Math.cos(roll * radians) * Math.sin(pitch * radians));
        clearance = Math.max(0, centerHeight - support);

        // Blend in the gather while the outgoing slide is still slowing down.
        const gather = smooth(clamp((time - collect) / (gatherEnd - collect)));
        lift = smooth(clamp((time - liftStart) / (gatherEnd - liftStart)));
        x = mix(x, targetX - mix(tableOffset, deckOffset, lift), gather);
        depth = mix(depth, -tableOffset, gather);
        yaw = mix(yaw, finalYaw, gather);
        if (landing.turn) {
          roll += 180 * gather;
          clearance += Math.sin(Math.PI * gather) * width * 0.10;
        }

        // The packet tips up during its last stretch. Its top card is already
        // peeling off by the time the rest of the stack reaches its final pose.
        depth *= 1 - lift;
        tilt = mix(tableTilt, 0, lift);
        originY = mix(tableY, -deckOffset, lift);
        clearance += Math.sin(Math.PI * lift) * height * 0.05;

        if (index === topCard) {
          const draw = smooth(clamp((time - drawStart) / (end - drawStart)));
          const arc = Math.sin(Math.PI * draw);
          x = mix(x, drawTargetX, draw);
          depth *= 1 - draw;
          originY -= arc * height * 0.09;
          clearance += arc * height * 0.05;
          yaw = mix(yaw, OPENING_DRAW_ROTATION, draw);
          roll += 180 * draw;
        }
      }

      const a = yaw * radians;
      const b = roll * radians;
      const c = pitch * radians;
      const cosA = Math.cos(a), sinA = Math.sin(a);
      const cosB = Math.cos(b), sinB = Math.sin(b);
      const cosC = Math.cos(c), sinC = Math.sin(c);
      const rightZ = -sinB;
      const downZ = cosB * sinC;
      const support = width / 2 * Math.abs(rightZ) + height / 2 * Math.abs(downZ);
      const center = support + contactHeight * (1 - lift) + clearance;

      const tiltCos = tilt === tableTilt ? tableCos : Math.cos(tilt * radians);
      const tiltSin = tilt === tableTilt ? tableSin : Math.sin(tilt * radians);
      const rightY = sinA * cosB;
      const downY = sinA * sinB * sinC + cosA * cosC;
      const normalY = sinA * sinB * cosC - cosA * sinC;
      const normalZ = cosB * cosC;

      const y = originY + depth * tiltCos - center * tiltSin;
      const z = depth * tiltSin + center * tiltCos;
      const normalX = cosA * sinB * cosC + sinA * sinC;
      const screenNormalY = normalY * tiltCos - normalZ * tiltSin;
      const screenNormalZ = normalY * tiltSin + normalZ * tiltCos;
      const towardCamera = normalX * (cameraX - x) + screenNormalY * (cameraY - y)
        + screenNormalZ * (cameraZ - z);
      const facingFront = towardCamera < 0;

      // Orient the painted face toward the camera without changing the physical plane.
      // Multiplying by a local half-turn reverses the right and normal axes, not the pose.
      const side = facingFront ? -1 : 1;
      if (showFront !== facingFront) {
        showFront = facingFront;
        if (front) front.style.visibility = facingFront ? "visible" : "hidden";
        if (back) back.style.visibility = facingFront ? "hidden" : "visible";
      }
      card.style.transform = `matrix3d(${[
        side * cosA * cosB, side * (rightY * tiltCos - rightZ * tiltSin), side * (rightY * tiltSin + rightZ * tiltCos), 0,
        cosA * sinB * sinC - sinA * cosC, downY * tiltCos - downZ * tiltSin, downY * tiltSin + downZ * tiltCos, 0,
        side * normalX, side * screenNormalY, side * screenNormalZ, 0,
        x, y, z, 1,
      ].join(",")})`;

      if (shadow) {
        const distance = clamp(clearance / (height * 0.65));
        const shadowFade = 1 - smooth(clamp((time - liftStart) / (gatherEnd - liftStart)));
        shadow.style.opacity = String((0.48 - distance * 0.44) * shadowFade);
        shadow.style.transform = `translate(${x}px, ${tableY + depth * tableCos + 2}px) rotate(${yaw * 0.67}deg) scale(${1 + distance * 0.27})`;
      }
    };
  });

  const playhead = { time: 0 };
  const render = () => {
    for (const renderCard of renderCards) renderCard(playhead.time);
  };

  render();
  const timeline = gsap.timeline({ paused: true, onComplete });
  timeline.to(playhead, { time: end, duration: end, ease: "none", onUpdate: render }, 0);
  timeline.fromTo(surface, { opacity: 0.16 }, { opacity: 1, duration: 0.64, ease: "sine.inOut" }, 0);
  timeline.to(surface, { opacity: 0, duration: gatherEnd - liftStart, ease: "sine.inOut" }, liftStart);
  return timeline;
};
