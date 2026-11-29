<script setup lang="ts">
/**
 * Clef pendante de la corniche : un médaillon gravé d'un labyrinthe circulaire,
 * coiffé d'une couronne impériale à pointes. Au cœur du dédale couve une braise ;
 * la corruption a fendu la pierre jusqu'à la goutte qui pend dessous.
 * Clin d'œil au Labyrinthe de l'empereur, sans en reprendre l'emblème.
 */
const CX = 60;
const CY = 34;

const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (r: number, deg: number) => `${(CX + r * Math.cos(rad(deg))).toFixed(2)} ${(CY + r * Math.sin(rad(deg))).toFixed(2)}`;

/** Arc horaire de `from` à `to` (degrés, 0 = droite, 90 = bas). */
function arc(r: number, from: number, to: number) {
  const sweep = (((to - from) % 360) + 360) % 360;
  return `M${pt(r, from)} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${pt(r, to)}`;
}

/** Cloison radiale entre deux anneaux. */
const wall = (deg: number, r0: number, r1: number) => `M${pt(r0, deg)} L${pt(r1, deg)}`;

// Trois couloirs : on entre par le haut, on contourne, on descend vers le cœur
const maze = [
  arc(19.5, -76, 256),
  arc(14.5, 104, 436),
  arc(9.5, -164, 164),
  wall(0, 14.5, 19.5),
  wall(180, 14.5, 19.5),
  wall(-90, 9.5, 14.5),
  wall(30, 9.5, 14.5),
].join(" ");

// Couronne impériale : pointes sur la moitié haute du médaillon
const crown = Array.from({ length: 9 }, (_, i) => {
  const deg = -168 + i * 19.5;
  const tall = i % 2 === 0 ? 6.2 : 4.2;
  return `M${pt(24.6, deg - 3.2)} L${pt(24.6 + tall, deg)} L${pt(24.6, deg + 3.2)}`;
}).join(" ");
</script>

<template>
  <svg class="labyrinth-keystone" viewBox="0 0 120 68" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="lc-keystone-face" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1a1611" />
        <stop offset="1" stop-color="#0a0908" />
      </linearGradient>
      <radialGradient id="lc-keystone-heart" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ff8a4a" />
        <stop offset="0.45" stop-color="#b3260f" />
        <stop offset="1" stop-color="#3a0b06" />
      </radialGradient>
    </defs>

    <!-- attache à la corniche, médaillon, goutte -->
    <path class="labyrinth-keystone__stone" d="M36 0 H84 L78.5 8.6 H41.5 Z" />
    <path class="labyrinth-keystone__stone" :d="crown + ' Z'" />
    <circle class="labyrinth-keystone__stone" :cx="CX" :cy="CY" r="24.6" />
    <path class="labyrinth-keystone__stone" d="M56.4 57.6 L60 66 L63.6 57.6 Z" />

    <g class="labyrinth-keystone__shadow" transform="translate(0 1.2)">
      <path :d="crown" />
      <circle :cx="CX" :cy="CY" r="22.8" />
      <path :d="maze" />
      <path d="M44 4.3 H76" />
    </g>
    <g class="labyrinth-keystone__metal">
      <path :d="crown" />
      <circle :cx="CX" :cy="CY" r="22.8" />
      <path :d="maze" />
      <path d="M44 4.3 H76" />
    </g>

    <!-- la corruption a fendu le dédale depuis son cœur -->
    <path class="labyrinth-keystone__vein" d="M60 38 L58.2 43.5 L61 48 L59 53.5 L60.4 60" />
    <path class="labyrinth-keystone__crack" d="M60 38 L58.2 43.5 L61 48 L59 53.5 L60.4 60" />
    <path class="labyrinth-keystone__crack labyrinth-keystone__crack--thin" d="M43.5 22 L47.6 25.2 L46.8 28.6 L50.2 31" />

    <path class="labyrinth-keystone__heart" :d="`M${CX} ${CY - 4.6} L${CX + 4.6} ${CY} L${CX} ${CY + 4.6} L${CX - 4.6} ${CY} Z`" />
    <circle class="labyrinth-keystone__bead" cx="60" cy="66" r="1.8" />
  </svg>
</template>

<style scoped>
.labyrinth-keystone {
  display: block;
  overflow: visible;
}

.labyrinth-keystone__stone {
  fill: url(#lc-keystone-face);
  stroke: #040303;
  stroke-width: 1;
  stroke-linejoin: round;
}

.labyrinth-keystone__shadow,
.labyrinth-keystone__metal {
  fill: none;
  stroke-width: 1.15;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.labyrinth-keystone__shadow {
  stroke: rgba(0, 0, 0, 0.9);
}

.labyrinth-keystone__metal {
  stroke: var(--orn-metal);
}

.labyrinth-keystone__crack {
  fill: none;
  stroke: #030202;
  stroke-width: 1.2;
  stroke-linejoin: round;
}

.labyrinth-keystone__crack--thin {
  stroke-width: 0.8;
}

.labyrinth-keystone__vein {
  fill: none;
  stroke: rgba(210, 50, 28, 0.6);
  stroke-width: 3;
  filter: blur(1.5px);
  animation: heart-smoulder 5s ease-in-out infinite;
}

.labyrinth-keystone__heart {
  fill: url(#lc-keystone-heart);
  stroke: #e0703c;
  stroke-width: 0.7;
  filter: drop-shadow(0 0 3px rgba(255, 80, 40, 0.85));
  animation: heart-smoulder 5s ease-in-out infinite;
}

.labyrinth-keystone__bead {
  fill: var(--orn-metal);
  stroke: #040303;
  stroke-width: 0.7;
}

@keyframes heart-smoulder {
  0%,
  100% {
    opacity: 0.7;
  }
  50% {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .labyrinth-keystone__vein,
  .labyrinth-keystone__heart {
    animation: none;
  }
}
</style>
