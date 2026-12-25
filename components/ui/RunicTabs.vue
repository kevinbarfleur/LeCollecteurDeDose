<script setup lang="ts">
/**
 * Onglets de coffre : posés sur le bord haut d'un RunicBox attaché.
 * L'onglet actif se fond dans le panneau, les autres restent en retrait.
 */
interface Tab {
  value: string;
  label: string;
  count?: number | string;
  color?: string; // event | t0 | t1 | t2 | t3 | foil | synth | default
}

const props = defineProps<{
  tabs: Tab[];
  modelValue: string;
  label?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const listRef = ref<HTMLElement | null>(null);

function select(value: string) {
  emit("update:modelValue", value);
}

function onKeydown(event: KeyboardEvent, index: number) {
  const count = props.tabs.length;
  let next = -1;
  if (event.key === "ArrowRight") next = (index + 1) % count;
  else if (event.key === "ArrowLeft") next = (index - 1 + count) % count;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = count - 1;
  if (next < 0) return;
  event.preventDefault();
  select(props.tabs[next].value);
  nextTick(() => listRef.value?.querySelectorAll<HTMLElement>(".runic-tabs__tab")[next]?.focus());
}
</script>

<template>
  <div ref="listRef" class="runic-tabs" role="tablist" :aria-label="label">
    <button
      v-for="(tab, index) in tabs"
      :key="tab.value"
      type="button"
      role="tab"
      class="runic-tabs__tab"
      :class="[`runic-tabs__tab--${tab.color || 'default'}`, { 'is-active': tab.value === modelValue }]"
      :aria-selected="tab.value === modelValue"
      :tabindex="tab.value === modelValue ? 0 : -1"
      @click="select(tab.value)"
      @keydown="onKeydown($event, index)"
    >
      <span v-if="tab.color && tab.color !== 'default'" class="runic-tabs__gem" aria-hidden="true" />
      <span class="runic-tabs__label">{{ tab.label }}</span>
      <span v-if="tab.count !== undefined" class="runic-tabs__count">{{ tab.count }}</span>
    </button>
  </div>
</template>

<style scoped>
.runic-tabs {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 0 0.75rem;
  margin-bottom: -1px;
  overflow-x: auto;
  scrollbar-width: none;
  position: relative;
  z-index: 1;
}

.runic-tabs::-webkit-scrollbar {
  display: none;
}

.runic-tabs__tab {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  flex-shrink: 0;
  min-height: 42px;
  padding: 0 1.1rem;
  background: linear-gradient(180deg, rgba(20, 18, 16, 0.92), rgba(10, 9, 8, 0.96));
  border: 1px solid var(--mat-panel-border);
  border-bottom-color: transparent;
  border-radius: calc(var(--mat-radius) + 2px) calc(var(--mat-radius) + 2px) 0 0;
  font-family: "Cinzel", serif;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-mute);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.9);
  cursor: pointer;
  transform: translateY(4px);
  transition: color 0.2s ease, transform 0.2s ease, background 0.2s ease;
}

.runic-tabs__tab:hover:not(.is-active) {
  color: var(--text-strong);
  transform: translateY(2px);
}

.runic-tabs__tab:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: -2px;
}

/* L'onglet actif a la même face que le panneau et efface la bordure du dessous */
.runic-tabs__tab.is-active {
  min-height: 48px;
  transform: none;
  color: var(--text-strong);
  background:
    radial-gradient(ellipse 80% 140% at 50% 0%, rgba(175, 96, 37, 0.16), transparent 70%),
    var(--mat-panel-face);
  border-bottom-color: transparent;
  box-shadow: inset 0 1px 0 var(--mat-panel-edge), inset 0 2px 0 rgba(201, 122, 58, 0.55);
}

.runic-tabs__tab.is-active::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--mat-panel-face);
}

.runic-tabs__gem {
  width: 7px;
  height: 7px;
  transform: rotate(45deg);
  background: var(--gem, #999);
  opacity: 0.65;
}

.runic-tabs__tab.is-active .runic-tabs__gem {
  opacity: 1;
  box-shadow: 0 0 8px var(--gem);
}

/* The events: half gold, half blood */
.runic-tabs__tab--event { --gem: #ffb54a; color: #d9b27a; }
.runic-tabs__tab--event .runic-tabs__gem { background: linear-gradient(135deg, #ffd98a 49%, #d2301c 51%); opacity: 1; }
.runic-tabs__tab--event.is-active { color: #ffd894; }
.runic-tabs__tab--t0 { --gem: #d8a93a; }
.runic-tabs__tab--t1 { --gem: #a07fd0; }
.runic-tabs__tab--t2 { --gem: #6f9fc4; }
.runic-tabs__tab--t3 { --gem: #9a9aa0; }
.runic-tabs__tab--foil { --gem: #e9c66a; }
.runic-tabs__tab--synth { --gem: #4fd8d0; }

.runic-tabs__tab--t0.is-active { color: #f0cf72; }
.runic-tabs__tab--t1.is-active { color: #c9b4e6; }
.runic-tabs__tab--t2.is-active { color: #a9cbe4; }
.runic-tabs__tab--t3.is-active { color: #d2d2d6; }

.runic-tabs__count {
  min-width: 22px;
  padding: 1px 6px;
  border-radius: 10px;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  color: var(--text-dim);
  background: rgba(0, 0, 0, 0.45);
  box-shadow: inset 0 0 0 1px rgba(120, 100, 76, 0.3);
  font-variant-numeric: tabular-nums;
}

.runic-tabs__tab.is-active .runic-tabs__count {
  color: var(--text-strong);
}
</style>
