<script setup lang="ts">
// The bot's power button (its box in the sidebar, its banner on the bot's tab). It reads without its words: the power sign,
// gold to start, ember red to stop, a turning ring while the bot starts or stops.
//   shape="round": the large button of the bot's banner; shape="bar": the full width of the sidebar
defineProps<{ kind: 'start' | 'stop' | 'wait', label: string, shape?: 'round' | 'bar' }>()
defineEmits<{ press: [] }>()
</script>

<template>
  <button type="button" class="power" :class="[`power--${shape ?? 'round'}`, `power--${kind}`]"
    :disabled="kind === 'wait'" :aria-busy="kind === 'wait' || undefined" @click="$emit('press')">
    <span class="power__disc" aria-hidden="true">
      <svg viewBox="0 0 24 24" class="power__glyph">
        <path d="M7.05 6.6a7.5 7.5 0 1 0 9.9 0" />
        <path d="M12 3.2v8.3" />
      </svg>
      <svg v-if="kind === 'wait'" viewBox="0 0 48 48" class="power__spin"><circle cx="24" cy="24" r="22" /></svg>
    </span>
    <span class="power__label">{{ label }}</span>
  </button>
</template>

<style scoped>
.power {
  --hue: #e1ad69;
  --glow: rgba(225, 173, 105, .34);
  display: inline-grid;
  justify-items: center;
  gap: 9px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--hue);
  font: 700 .72rem/1 var(--admin-display);
  letter-spacing: .14em;
  text-transform: uppercase;
  cursor: pointer;
}
.power--stop { --hue: #f08a64; --glow: rgba(240, 120, 80, .32); }
.power--wait { --hue: #d8b27c; --glow: rgba(216, 178, 124, .2); cursor: progress; }

/* The disc: a bronze ring around dark stone, the sign struck in the middle */
.power__disc {
  position: relative;
  display: grid;
  place-items: center;
  width: 84px;
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(circle at 50% 38%, #2c2219, #130f0c 70%) padding-box,
    conic-gradient(from 210deg, #6b4a2c, #e0b07a, #7a5532, #c9945a, #5d3f25, #6b4a2c) border-box;
  border: 3px solid transparent;
  box-shadow: 0 0 0 1px #0b0806, 0 10px 26px rgba(0, 0, 0, .55), inset 0 2px 6px rgba(0, 0, 0, .6), 0 0 34px var(--glow);
  transition: transform .18s ease, box-shadow .25s ease;
}
.power:not(:disabled):hover .power__disc { transform: translateY(-1px); box-shadow: 0 0 0 1px #0b0806, 0 12px 30px rgba(0, 0, 0, .6), inset 0 2px 6px rgba(0, 0, 0, .6), 0 0 46px var(--glow); }
.power:not(:disabled):active .power__disc { transform: translateY(1px) scale(.98); }
.power__glyph { width: 46%; fill: none; stroke: var(--hue); stroke-width: 2.3; stroke-linecap: round; filter: drop-shadow(0 0 6px var(--glow)); }
.power--wait .power__glyph { opacity: .45; }
.power__spin { position: absolute; inset: -3px; width: calc(100% + 6px); fill: none; stroke: var(--hue); stroke-width: 2; stroke-dasharray: 34 104; stroke-linecap: round; animation: power-spin 1.1s linear infinite; }
@keyframes power-spin { to { transform: rotate(1turn); } }
.power:focus-visible { outline: none; }
.power:focus-visible .power__disc { outline: 2px solid #e2a76e; outline-offset: 4px; }

/* The bar: the same sign, the words beside it, the whole width of the sidebar */
.power--bar {
  grid-template-columns: auto 1fr;
  justify-items: start;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 5px 12px 5px 6px;
  border: 1px solid color-mix(in srgb, var(--hue) 45%, #3a2a1c);
  border-radius: 4px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--hue) 14%, #1d1611), #120e0b);
  box-shadow: inset 0 1px #f3d5a61a, 0 0 18px color-mix(in srgb, var(--glow) 50%, transparent);
  font-size: .66rem;
}
.power--bar .power__disc { width: 28px; border-width: 2px; box-shadow: inset 0 1px 3px rgba(0, 0, 0, .6); }
.power--bar .power__glyph { width: 58%; stroke-width: 2.6; }
.power--bar:not(:disabled):hover { background: linear-gradient(180deg, color-mix(in srgb, var(--hue) 22%, #1d1611), #120e0b); }
.power--bar:not(:disabled):hover .power__disc { transform: none; }

@media (prefers-reduced-motion: reduce) { .power__spin { animation-duration: 3s; } }
</style>
