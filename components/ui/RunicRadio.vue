<script setup lang="ts">
interface Option {
  value: string;
  label: string;
  color?: string; // t0 | t1 | t2 | t3 | vaal | default : teinte de l'option
}

interface Props {
  options?: Option[];
  modelValue: string | boolean;
  size?: "sm" | "md" | "lg";
  toggle?: boolean; // interrupteur marche / arrêt
  toggleColor?: string; // teinte quand l'interrupteur est allumé
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  size: "md",
  toggle: false,
  toggleColor: "default",
  disabled: false,
});

const emit = defineEmits<{
  "update:modelValue": [value: string | boolean];
}>();

const trackRef = ref<HTMLElement | null>(null);
const indicator = ref({ left: 0, width: 0, ready: false });

const options = computed(() => props.options || []);
const selectedIndex = computed(() => options.value.findIndex((o) => o.value === props.modelValue));
const selectedColor = computed(() => options.value[selectedIndex.value]?.color || "default");

function measure() {
  const track = trackRef.value;
  if (!track || props.toggle) return;
  const buttons = track.querySelectorAll<HTMLElement>(".runic-radio__option");
  const btn = buttons[selectedIndex.value];
  if (!btn) {
    indicator.value = { left: 0, width: 0, ready: false };
    return;
  }
  indicator.value = { left: btn.offsetLeft, width: btn.offsetWidth, ready: true };
}

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  nextTick(measure);
  if (typeof ResizeObserver !== "undefined" && trackRef.value) {
    resizeObserver = new ResizeObserver(() => measure());
    resizeObserver.observe(trackRef.value);
  }
  // Les polices chargées après coup changent la largeur des libellés
  document.fonts?.ready.then(() => measure());
});

onBeforeUnmount(() => resizeObserver?.disconnect());

watch([selectedIndex, options], () => nextTick(measure), { deep: true });

function select(value: string) {
  if (props.disabled) return;
  emit("update:modelValue", value);
}

function toggleSwitch() {
  if (props.disabled) return;
  emit("update:modelValue", !props.modelValue);
}

// Flèches, Début et Fin déplacent la sélection, comme un groupe radio natif
function onKeydown(event: KeyboardEvent, index: number) {
  const count = options.value.length;
  let next = -1;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % count;
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + count) % count;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = count - 1;
  if (next < 0) return;
  event.preventDefault();
  select(options.value[next].value);
  nextTick(() => {
    trackRef.value?.querySelectorAll<HTMLElement>(".runic-radio__option")[next]?.focus();
  });
}
</script>

<template>
  <!-- Interrupteur -->
  <button
    v-if="toggle"
    type="button"
    class="runic-switch"
    :class="[`runic-switch--${size}`, `runic-switch--${toggleColor}`, { 'is-on': !!modelValue, 'is-disabled': disabled }]"
    role="switch"
    :aria-checked="!!modelValue"
    :disabled="disabled"
    @click="toggleSwitch"
  >
    <span class="runic-switch__track">
      <span class="runic-switch__knob" />
    </span>
  </button>

  <!-- Groupe segmenté -->
  <div
    v-else
    ref="trackRef"
    class="runic-radio"
    :class="[`runic-radio--${size}`, `runic-radio--sel-${selectedColor}`, { 'is-disabled': disabled }]"
    role="radiogroup"
    :aria-disabled="disabled || undefined"
  >
    <span
      class="runic-radio__indicator"
      :class="{ 'is-ready': indicator.ready }"
      :style="{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }"
      aria-hidden="true"
    />
    <button
      v-for="(option, index) in options"
      :key="option.value"
      type="button"
      role="radio"
      class="runic-radio__option"
      :class="[`runic-radio__option--${option.color || 'default'}`, { 'is-selected': index === selectedIndex }]"
      :aria-checked="index === selectedIndex"
      :tabindex="index === selectedIndex || (selectedIndex === -1 && index === 0) ? 0 : -1"
      :disabled="disabled"
      @click="select(option.value)"
      @keydown="onKeydown($event, index)"
    >
      <span
        v-if="option.color && option.color !== 'default'"
        class="runic-radio__gem"
        aria-hidden="true"
      />
      <span class="runic-radio__label">{{ option.label }}</span>
    </button>
  </div>
</template>

<style scoped>
/* ---------- Groupe segmenté : une rainure, une plaque qui glisse ---------- */
.runic-radio {
  --r-h: 40px;
  --r-fs: 0.75rem;
  --r-px: 1rem;

  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: stretch;
  gap: 2px;
  max-width: 100%;
  padding: 3px;
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  border-radius: calc(var(--mat-radius) + 2px);
  box-shadow: var(--mat-groove-shadow);
  overflow-x: auto;
  scrollbar-width: none;
}

.runic-radio::-webkit-scrollbar {
  display: none;
}

.runic-radio--sm {
  --r-h: 32px;
  --r-fs: 0.6875rem;
  --r-px: 0.75rem;
}

.runic-radio--lg {
  --r-h: 48px;
  --r-fs: 0.8125rem;
  --r-px: 1.25rem;
}

.runic-radio__indicator {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 0;
  z-index: 0;
  border-radius: var(--mat-radius);
  background: var(--mat-face-hover);
  box-shadow:
    inset 0 0 0 1px var(--mat-rim-hover),
    inset 0 2px 0 var(--mat-edge-light),
    inset 0 -2px 0 var(--mat-edge-dark),
    0 2px 6px rgba(0, 0, 0, 0.7);
  opacity: 0;
  transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1), width 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}

.runic-radio__indicator::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--mat-texture) 0 0 / var(--mat-texture-size);
  mix-blend-mode: var(--mat-texture-blend);
  opacity: var(--mat-texture-opacity);
}

.runic-radio__indicator.is-ready {
  opacity: 1;
}

/* La plaque prend la teinte de la rareté choisie */
.runic-radio--sel-t0 .runic-radio__indicator { box-shadow: inset 0 0 0 1px rgba(222, 180, 70, 0.75), inset 0 2px 0 var(--mat-edge-light), inset 0 -2px 0 var(--mat-edge-dark), 0 0 14px -4px rgba(222, 180, 70, 0.5); }
.runic-radio--sel-t1 .runic-radio__indicator { box-shadow: inset 0 0 0 1px rgba(168, 140, 205, 0.75), inset 0 2px 0 var(--mat-edge-light), inset 0 -2px 0 var(--mat-edge-dark), 0 0 14px -4px rgba(168, 140, 205, 0.5); }
.runic-radio--sel-t2 .runic-radio__indicator { box-shadow: inset 0 0 0 1px rgba(120, 165, 200, 0.75), inset 0 2px 0 var(--mat-edge-light), inset 0 -2px 0 var(--mat-edge-dark), 0 0 14px -4px rgba(120, 165, 200, 0.5); }
.runic-radio--sel-t3 .runic-radio__indicator { box-shadow: inset 0 0 0 1px rgba(160, 160, 165, 0.7), inset 0 2px 0 var(--mat-edge-light), inset 0 -2px 0 var(--mat-edge-dark), 0 2px 6px rgba(0, 0, 0, 0.7); }
.runic-radio--sel-vaal .runic-radio__indicator { box-shadow: inset 0 0 0 1px rgba(210, 74, 54, 0.8), inset 0 2px 0 var(--mat-edge-light), inset 0 -2px 0 var(--mat-edge-dark), 0 0 14px -4px rgba(210, 74, 54, 0.55); }

.runic-radio__option {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  flex: 1 0 auto;
  min-height: var(--r-h);
  padding: 0 var(--r-px);
  background: transparent;
  border: 0;
  border-radius: var(--mat-radius);
  font-family: "Cinzel", serif;
  font-size: var(--r-fs);
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--text-dim);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.9);
  cursor: pointer;
  transition: color 0.2s ease;
}

.runic-radio__option:hover:not(.is-selected):not(:disabled) {
  color: var(--text-strong);
}

.runic-radio__option:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: -2px;
}

.runic-radio__option.is-selected {
  color: var(--mat-text-hover);
}

.runic-radio__option--t0.is-selected { color: #f0cf72; }
.runic-radio__option--t1.is-selected { color: #c9b4e6; }
.runic-radio__option--t2.is-selected { color: #a9cbe4; }
.runic-radio__option--t3.is-selected { color: #d2d2d6; }
.runic-radio__option--vaal.is-selected { color: #ff9a85; }

.runic-radio__gem {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  transform: rotate(45deg);
  background: var(--gem, #888);
  opacity: 0.7;
  transition: opacity 0.2s ease, box-shadow 0.2s ease;
}

.runic-radio__option--t0 .runic-radio__gem { --gem: #d8a93a; }
.runic-radio__option--t1 .runic-radio__gem { --gem: #a07fd0; }
.runic-radio__option--t2 .runic-radio__gem { --gem: #6f9fc4; }
.runic-radio__option--t3 .runic-radio__gem { --gem: #9a9aa0; }
.runic-radio__option--vaal .runic-radio__gem { --gem: #d24a36; }

.runic-radio__option.is-selected .runic-radio__gem {
  opacity: 1;
  box-shadow: 0 0 8px var(--gem);
}

.runic-radio.is-disabled {
  opacity: 0.45;
  pointer-events: none;
}

/* ---------- Interrupteur : un levier dans sa rainure ---------- */
.runic-switch {
  --sw-w: 46px;
  --sw-h: 26px;
  --sw-on: var(--bronze-light);
  display: inline-flex;
  padding: 0;
  background: none;
  border: 0;
  cursor: pointer;
  border-radius: 999px;
  vertical-align: middle;
}

.runic-switch--sm {
  --sw-w: 38px;
  --sw-h: 22px;
}

.runic-switch--lg {
  --sw-w: 54px;
  --sw-h: 30px;
}

.runic-switch--t0 { --sw-on: #d8a93a; }
.runic-switch--t1 { --sw-on: #a07fd0; }
.runic-switch--t2 { --sw-on: #6f9fc4; }
.runic-switch--vaal { --sw-on: #d24a36; }

.runic-switch__track {
  position: relative;
  width: var(--sw-w);
  height: var(--sw-h);
  border-radius: 999px;
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  box-shadow: var(--mat-groove-shadow);
  transition: background 0.25s ease, border-color 0.25s ease;
}

.runic-switch.is-on .runic-switch__track {
  background: linear-gradient(180deg, color-mix(in srgb, var(--sw-on) 35%, #0a0908), color-mix(in srgb, var(--sw-on) 18%, #0a0908));
  border-color: color-mix(in srgb, var(--sw-on) 60%, transparent);
}

.runic-switch__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(var(--sw-h) - 6px);
  height: calc(var(--sw-h) - 6px);
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #8a8279, #3e3a35 55%, #1d1b19 100%);
  box-shadow: inset 0 1px 0 rgba(255, 236, 212, 0.25), 0 2px 4px rgba(0, 0, 0, 0.8);
  transition: transform 0.28s cubic-bezier(0.34, 1.4, 0.64, 1), background 0.25s ease, box-shadow 0.25s ease;
}

.runic-switch.is-on .runic-switch__knob {
  transform: translateX(calc(var(--sw-w) - var(--sw-h)));
  background: radial-gradient(circle at 35% 30%, #fff0d6, var(--sw-on) 50%, color-mix(in srgb, var(--sw-on) 50%, #000) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 2px 4px rgba(0, 0, 0, 0.8), 0 0 10px color-mix(in srgb, var(--sw-on) 70%, transparent);
}

.runic-switch:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: 3px;
}

.runic-switch.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (prefers-reduced-motion: reduce) {
  .runic-radio__indicator,
  .runic-switch__knob {
    transition: none;
  }
}
</style>
