<script setup lang="ts">
// A number carved in the same groove as RunicInput: the figure in Cinzel, its unit in small capitals,
// two engraved notches to step it down or up. Arrow keys step too; an empty field means no value.
import type { InputHTMLAttributes } from 'vue'

const props = withDefaults(defineProps<{
  modelValue: number | null
  min?: number
  max?: number
  step?: number
  unit?: string
  size?: 'sm' | 'md'
  disabled?: boolean
  /** Shown faintly when the value differs from it (the default of a setting). */
  reference?: number | null
  inputAttrs?: InputHTMLAttributes
}>(), { step: 1, size: 'md', disabled: false, reference: null })
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()
const { t } = useI18n()

const decimals = computed(() => (String(props.step).split('.')[1] ?? '').length)
const clamp = (value: number) => Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, value))
const round = (value: number) => +value.toFixed(decimals.value)

function read(event: Event) {
  const raw = (event.target as HTMLInputElement).value.replace(',', '.').trim()
  if (raw === '') return emit('update:modelValue', null)
  const value = Number(raw)
  if (Number.isFinite(value)) emit('update:modelValue', value)
}
function nudge(direction: 1 | -1) {
  if (props.disabled) return
  const base = props.modelValue ?? props.reference ?? props.min ?? 0
  emit('update:modelValue', clamp(round(base + direction * props.step)))
}
const atMin = computed(() => props.min != null && props.modelValue != null && props.modelValue <= props.min)
const atMax = computed(() => props.max != null && props.modelValue != null && props.modelValue >= props.max)
const changed = computed(() => props.reference != null && props.modelValue != null && props.modelValue !== props.reference)
</script>

<template>
  <div class="admin-number" :class="[`admin-number--${size}`, { 'is-disabled': disabled, 'is-changed': changed }]">
    <button type="button" class="admin-number__notch" :disabled="disabled || atMin" tabindex="-1"
      :aria-label="t('seasonAdmin.number.less')" @click="nudge(-1)">
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7" /></svg>
    </button>
    <input class="admin-number__field" type="text" inputmode="decimal" autocomplete="off" role="spinbutton"
      :aria-valuenow="modelValue ?? undefined" :aria-valuemin="min" :aria-valuemax="max" v-bind="inputAttrs"
      :value="modelValue ?? ''" :disabled="disabled" @input="read"
      @keydown.up.prevent="nudge(1)" @keydown.down.prevent="nudge(-1)" />
    <span v-if="unit" class="admin-number__unit" aria-hidden="true">{{ unit }}</span>
    <button type="button" class="admin-number__notch" :disabled="disabled || atMax" tabindex="-1"
      :aria-label="t('seasonAdmin.number.more')" @click="nudge(1)">
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7M6 2.5v7" /></svg>
    </button>
  </div>
</template>

<style scoped>
.admin-number {
  --n-h: 42px;
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: .3rem;
  height: var(--n-h);
  min-width: 0;
  padding: 0 4px;
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  border-radius: var(--mat-radius);
  box-shadow: var(--mat-groove-shadow);
  transition: border-color .2s ease, box-shadow .25s ease;
}
.admin-number::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--mat-texture) 0 0 / var(--mat-texture-size);
  mix-blend-mode: var(--mat-texture-blend);
  opacity: var(--mat-groove-texture-opacity);
  pointer-events: none;
}
.admin-number--sm { --n-h: 36px; }
.admin-number:hover { border-color: rgba(140, 108, 72, .6); }
.admin-number:focus-within {
  border-color: var(--bronze-light);
  box-shadow: var(--mat-groove-shadow), 0 0 0 3px rgba(201, 122, 58, .14), 0 0 18px -6px var(--ember);
}
.admin-number.is-changed { border-color: rgba(214, 160, 92, .75); }
.admin-number.is-disabled { opacity: .55; }

.admin-number__field {
  flex: 1 1 auto;
  width: 100%;
  min-width: 2ch;
  height: 100%;
  padding: 0;
  background: transparent;
  border: 0;
  outline: none;
  color: var(--text-strong);
  font: 700 1rem/1 "Cinzel", Georgia, serif;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.admin-number--sm .admin-number__field { font-size: .92rem; }
.admin-number.is-changed .admin-number__field { color: #ffd9a6; }
.admin-number__unit {
  flex: none;
  padding-inline: 1px 2px;
  color: var(--text-mute);
  font: 700 .56rem/1 "Cinzel", Georgia, serif;
  letter-spacing: .14em;
  text-transform: uppercase;
}

/* The notches: two studs of iron set in the groove. */
.admin-number__notch {
  display: grid;
  place-items: center;
  flex: none;
  width: 26px;
  height: calc(var(--n-h) - 12px);
  padding: 0;
  border: 1px solid rgba(122, 94, 62, .55);
  border-radius: 3px;
  background: var(--mat-face);
  box-shadow: inset 0 1px 0 var(--mat-edge-light), inset 0 -1px 0 var(--mat-edge-dark), 0 1px 2px #000a;
  color: var(--mat-text);
  cursor: pointer;
  transition: color .2s ease, border-color .2s ease, background .2s ease;
}
.admin-number__notch:hover:not(:disabled) { color: var(--mat-text-hover); border-color: var(--mat-rim-hover); background: var(--mat-face-hover); }
.admin-number__notch:disabled { opacity: .35; cursor: default; }
.admin-number__notch svg { width: 11px; height: 11px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
</style>
