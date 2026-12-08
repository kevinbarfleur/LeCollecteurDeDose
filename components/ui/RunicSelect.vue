<script setup lang="ts">
const { t } = useI18n();

interface Option {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  count?: number;
  standardCount?: number;
  foilCount?: number;
  synthesisedCount?: number;
}

interface Props {
  options: Option[];
  modelValue: string | string[];
  placeholder?: string;
  size?: "sm" | "md" | "lg";
  label?: string;
  ariaLabel?: string;
  maxVisibleItems?: number;
  searchable?: boolean;
  multiple?: boolean;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: undefined,
  size: "md",
  maxVisibleItems: 8,
  searchable: false,
  multiple: false,
  disabled: false,
});

const emit = defineEmits<{
  "update:modelValue": [value: string | string[]];
}>();

const uid = useId();
const listboxId = `runic-select-${uid}`;

const isOpen = ref(false);
const rootRef = ref<HTMLElement | null>(null);
// Le menu doit appartenir à la boîte de dialogue quand celle-ci est au premier plan.
const insideDialog = computed(() => Boolean(rootRef.value?.closest("dialog")));
const triggerRef = ref<HTMLButtonElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const listRef = ref<HTMLElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const searchQuery = ref("");
const activeIndex = ref(-1);
const panelStyle = ref<Record<string, string>>({});
const openAbove = ref(false);

const displayPlaceholder = computed(() => props.placeholder ?? t("common.select"));

const selectedValues = computed<string[]>(() => {
  if (props.multiple) return Array.isArray(props.modelValue) ? props.modelValue : [];
  return props.modelValue ? [props.modelValue as string] : [];
});

const isSelected = (value: string) => selectedValues.value.includes(value);

const displayText = computed(() => {
  if (selectedValues.value.length === 0) return displayPlaceholder.value;
  if (props.multiple && selectedValues.value.length > 1) {
    return t("common.selected", { count: selectedValues.value.length });
  }
  const opt = props.options.find((o) => o.value === selectedValues.value[0]);
  return opt?.label || displayPlaceholder.value;
});

const hasValue = computed(() => selectedValues.value.length > 0);

// Options filtrées par la recherche ; en multiple, les choix faits remontent en tête
const visibleOptions = computed(() => {
  let opts = [...props.options];
  const query = searchQuery.value.trim().toLowerCase();
  if (props.searchable && query) {
    opts = opts.filter(
      (o) => o.label.toLowerCase().includes(query) || o.value.toLowerCase().includes(query)
    );
  }
  if (props.multiple) {
    opts.sort((a, b) => Number(isSelected(b.value)) - Number(isSelected(a.value)));
  }
  return opts;
});

const optionId = (index: number) => `${listboxId}-opt-${index}`;
const activeDescendant = computed(() =>
  isOpen.value && activeIndex.value >= 0 && !visibleOptions.value[activeIndex.value]?.disabled
    ? optionId(activeIndex.value) : undefined
);
const selectableIndexes = computed(() => visibleOptions.value.flatMap((option, index) =>
  option.disabled ? [] : [index]
));

const ROW = { sm: 36, md: 42, lg: 48 } as const;
const listMaxHeight = computed(() => props.maxVisibleItems * ROW[props.size] + 8);

function positionPanel() {
  const trigger = triggerRef.value;
  if (!trigger) return;
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(Math.max(rect.width, 260), vw - 16);
  let left = rect.left;
  if (left + width > vw - 8) left = vw - width - 8;
  if (left < 8) left = 8;
  const estimated = listMaxHeight.value + (props.searchable ? 56 : 0) + (props.multiple ? 44 : 0);
  const spaceBelow = vh - rect.bottom;
  openAbove.value = spaceBelow < Math.min(estimated, 320) && rect.top > spaceBelow;
  panelStyle.value = openAbove.value
    ? { left: `${left}px`, bottom: `${vh - rect.top + 6}px`, width: `${width}px`, maxHeight: `${rect.top - 16}px` }
    : { left: `${left}px`, top: `${rect.bottom + 6}px`, width: `${width}px`, maxHeight: `${spaceBelow - 16}px` };
}

function scrollActiveIntoView() {
  nextTick(() => {
    const el = listRef.value?.querySelector<HTMLElement>(`#${CSS.escape(optionId(activeIndex.value))}`);
    el?.scrollIntoView({ block: "nearest" });
  });
}

function open() {
  if (props.disabled || isOpen.value) return;
  searchQuery.value = "";
  positionPanel();
  isOpen.value = true;
  const firstSelected = selectableIndexes.value.find(index => isSelected(visibleOptions.value[index].value));
  activeIndex.value = firstSelected ?? selectableIndexes.value[0] ?? -1;
  nextTick(() => {
    if (props.searchable) searchInputRef.value?.focus();
    scrollActiveIntoView();
  });
}

function close(returnFocus = true) {
  if (!isOpen.value) return;
  isOpen.value = false;
  activeIndex.value = -1;
  if (returnFocus) nextTick(() => triggerRef.value?.focus());
}

function toggle() {
  isOpen.value ? close() : open();
}

function choose(option: Option) {
  if (props.disabled || option.disabled) return;
  const { value } = option;
  if (props.multiple) {
    const next = isSelected(value)
      ? selectedValues.value.filter((v) => v !== value)
      : [...selectedValues.value, value];
    emit("update:modelValue", next);
  } else {
    emit("update:modelValue", value);
    close();
  }
}

function clearAll() {
  emit("update:modelValue", props.multiple ? [] : "");
  triggerRef.value?.focus();
}

function moveActive(delta: number) {
  const indexes = selectableIndexes.value;
  if (!indexes.length) return;
  const current = indexes.indexOf(activeIndex.value);
  const next = current === -1 ? (delta > 0 ? 0 : indexes.length - 1) : current + delta;
  activeIndex.value = indexes[(next + indexes.length) % indexes.length];
  scrollActiveIntoView();
}

let typeahead = "";
let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

function onKeydown(event: KeyboardEvent) {
  const key = event.key;
  if (!isOpen.value) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
      event.preventDefault();
      open();
    }
    return;
  }
  switch (key) {
    case "ArrowDown":
      event.preventDefault();
      moveActive(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      moveActive(-1);
      break;
    case "Home":
      event.preventDefault();
      activeIndex.value = selectableIndexes.value[0] ?? -1;
      scrollActiveIntoView();
      break;
    case "End":
      event.preventDefault();
      activeIndex.value = selectableIndexes.value.at(-1) ?? -1;
      scrollActiveIntoView();
      break;
    case "Enter": {
      event.preventDefault();
      const opt = visibleOptions.value[activeIndex.value];
      if (opt) choose(opt);
      break;
    }
    case " ":
      if (!props.searchable) {
        event.preventDefault();
        const opt = visibleOptions.value[activeIndex.value];
        if (opt) choose(opt);
      }
      break;
    case "Escape":
      event.preventDefault();
      event.stopPropagation();
      close();
      break;
    case "Tab":
      close(false);
      break;
    default:
      // Saisie rapide : sans champ de recherche, taper des lettres saute à l'option
      if (!props.searchable && key.length === 1 && /\S/.test(key)) {
        typeahead += key.toLowerCase();
        clearTimeout(typeaheadTimer);
        typeaheadTimer = setTimeout(() => (typeahead = ""), 600);
        const index = selectableIndexes.value.find(i => visibleOptions.value[i].label.toLowerCase().startsWith(typeahead));
        if (index !== undefined) {
          activeIndex.value = index;
          scrollActiveIntoView();
        }
      }
  }
}

watch(() => props.disabled, disabled => {
  if (disabled) close(false);
});

watch(searchQuery, () => {
  activeIndex.value = selectableIndexes.value[0] ?? -1;
});

function onPointerDownOutside(event: PointerEvent) {
  const target = event.target as Node;
  if (rootRef.value?.contains(target) || panelRef.value?.contains(target)) return;
  close(false);
}

function onViewportChange() {
  if (isOpen.value) positionPanel();
}

// Les écouteurs globaux n'existent que pendant l'ouverture
watch(isOpen, (value) => {
  if (!import.meta.client) return;
  if (value) {
    document.addEventListener("pointerdown", onPointerDownOutside, true);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
  } else {
    document.removeEventListener("pointerdown", onPointerDownOutside, true);
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
  }
});

onBeforeUnmount(() => {
  if (!import.meta.client) return;
  document.removeEventListener("pointerdown", onPointerDownOutside, true);
  window.removeEventListener("scroll", onViewportChange, true);
  window.removeEventListener("resize", onViewportChange);
  clearTimeout(typeaheadTimer);
});
</script>

<template>
  <div
    ref="rootRef"
    class="runic-select"
    :class="[
      `runic-select--${size}`,
      {
        'runic-select--open': isOpen,
        'runic-select--multiple': multiple,
        'runic-select--has-value': hasValue,
      },
    ]"
  >
    <label v-if="label" class="runic-select__label" :for="`${listboxId}-trigger`">{{ label }}</label>

    <div class="runic-select__control">
      <button
        :id="`${listboxId}-trigger`"
        ref="triggerRef"
        type="button"
        class="runic-select__trigger"
        role="combobox"
        :aria-label="ariaLabel"
        :disabled="disabled"
        aria-haspopup="listbox"
        :aria-expanded="isOpen"
        :aria-controls="listboxId"
        :aria-activedescendant="searchable ? undefined : activeDescendant"
        @click="toggle"
        @keydown="onKeydown"
      >
        <span class="runic-select__value" :class="{ 'runic-select__value--placeholder': !hasValue }">
          {{ displayText }}
        </span>
        <span v-if="multiple && selectedValues.length > 0" class="runic-select__badge">
          {{ selectedValues.length }}
        </span>
        <svg class="runic-select__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M7 10l5 5 5-5" />
        </svg>
      </button>
      <button
        v-if="multiple && selectedValues.length > 0"
        type="button"
        class="runic-select__clear"
        :disabled="disabled"
        :aria-label="t('common.clearAll')"
        @click.stop="clearAll"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" d="M7 7l10 10M17 7L7 17" />
        </svg>
      </button>
    </div>

    <Teleport to="body" :disabled="insideDialog">
      <Transition :name="openAbove ? 'runic-drop-up' : 'runic-drop'">
        <div
          v-if="isOpen"
          ref="panelRef"
          class="runic-select-panel"
          :class="`runic-select-panel--${size}`"
          :style="panelStyle"
        >
          <i class="runic-select-panel__corner runic-select-panel__corner--tl" aria-hidden="true"></i>
          <i class="runic-select-panel__corner runic-select-panel__corner--br" aria-hidden="true"></i>

          <div v-if="searchable" class="runic-select-panel__search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path stroke-linecap="round" d="M20 20l-4.2-4.2" />
            </svg>
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              role="searchbox"
              :aria-controls="listboxId"
              :aria-activedescendant="activeDescendant"
              :placeholder="t('common.search')"
              autocomplete="off"
              @keydown="onKeydown"
            />
          </div>

          <ul
            :id="listboxId"
            ref="listRef"
            class="runic-select-panel__list"
            role="listbox"
            :aria-multiselectable="multiple || undefined"
            :style="{ maxHeight: `${listMaxHeight}px` }"
          >
            <li v-if="visibleOptions.length === 0" class="runic-select-panel__empty">
              {{ t('common.noResults') }}
            </li>
            <li
              v-for="(option, index) in visibleOptions"
              :id="optionId(index)"
              :key="option.value"
              class="runic-select-panel__option"
              :class="{
                'is-selected': isSelected(option.value),
                'is-active': index === activeIndex,
              }"
              role="option"
              :aria-selected="isSelected(option.value)"
              :aria-disabled="option.disabled || undefined"
              @pointermove="!option.disabled && (activeIndex = index)"
              @click="choose(option)"
            >
              <span v-if="multiple" class="runic-select-panel__check" aria-hidden="true">
                <svg v-if="isSelected(option.value)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span v-else class="runic-select-panel__mark" aria-hidden="true">◆</span>

              <span class="runic-select-panel__text">
                <span class="runic-select-panel__label">{{ option.label }}</span>
                <span v-if="option.description" class="runic-select-panel__desc">{{ option.description }}</span>
              </span>

              <span
                v-if="option.standardCount || option.foilCount || option.synthesisedCount"
                class="runic-select-panel__tags"
              >
                <span v-if="option.standardCount" class="runic-select-panel__tag" :title="t('cards.kinds.standard')">{{ option.standardCount }}</span>
                <span v-if="option.foilCount" class="runic-select-panel__tag runic-select-panel__tag--foil" :title="t('cards.kinds.foil')">✦ {{ option.foilCount }}</span>
                <span v-if="option.synthesisedCount" class="runic-select-panel__tag runic-select-panel__tag--synth" :title="t('cards.kinds.synth')">◈ {{ option.synthesisedCount }}</span>
              </span>
              <span v-else-if="option.count !== undefined && option.count > 1" class="runic-select-panel__count">
                ×{{ option.count }}
              </span>
            </li>
          </ul>

          <div v-if="multiple && selectedValues.length > 0" class="runic-select-panel__footer">
            <span>{{ t('common.selected', { count: selectedValues.length }) }}</span>
            <button type="button" @click="clearAll">{{ t('common.clearAll') }}</button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.runic-select {
  --s-h: 44px;
  --s-fs: 1rem;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
}

.runic-select--sm {
  --s-h: 36px;
  --s-fs: 0.9375rem;
}

.runic-select--lg {
  --s-h: 52px;
  --s-fs: 1.0625rem;
}

.runic-select__label {
  font-family: "Cinzel", serif;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.runic-select__control {
  position: relative;
}

/* Le déclencheur est la même rainure que les champs de saisie */
.runic-select__trigger {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  height: var(--s-h);
  padding: 0 0.75rem 0 0.9rem;
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  border-radius: var(--mat-radius);
  box-shadow: var(--mat-groove-shadow);
  color: var(--text-strong);
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: var(--s-fs);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.25s ease;
}

.runic-select__trigger::before {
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

.runic-select__trigger:hover {
  border-color: rgba(140, 108, 72, 0.6);
}

.runic-select__trigger:focus-visible,
.runic-select--open .runic-select__trigger {
  outline: none;
  border-color: var(--bronze-light);
  box-shadow: var(--mat-groove-shadow), 0 0 0 3px rgba(201, 122, 58, 0.14), 0 0 18px -6px var(--ember);
}

.runic-select__value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.runic-select__value--placeholder {
  color: var(--text-dim);
}

.runic-select__badge {
  display: grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 11px;
  font-family: "Cinzel", serif;
  font-size: 0.75rem;
  font-weight: 700;
  color: #1a1209;
  background: linear-gradient(180deg, var(--bronze-glow), var(--bronze));
}

.runic-select--multiple.runic-select--has-value .runic-select__trigger {
  padding-right: 4.25rem;
}

.runic-select--multiple.runic-select--has-value .runic-select__chevron {
  position: absolute;
  right: 0.75rem;
}

.runic-select--multiple.runic-select--has-value .runic-select__badge {
  margin-right: 0.25rem;
}

.runic-select__chevron {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--text-mute);
  transition: transform 0.25s ease, color 0.2s ease;
}

.runic-select--open .runic-select__chevron {
  transform: rotate(180deg);
  color: var(--bronze-glow);
}

.runic-select__clear {
  position: absolute;
  top: 50%;
  right: 2.15rem;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--text-mute);
  cursor: pointer;
}

.runic-select__clear svg {
  width: 13px;
  height: 13px;
}

.runic-select__clear:hover {
  color: var(--text-strong);
  background: rgba(255, 236, 212, 0.07);
}
</style>

<style>
/* Panneau téléporté : styles globaux, préfixés */
.runic-select-panel {
  position: fixed;
  z-index: var(--z-dropdown, 1000);
  isolation: isolate;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--mat-panel-face);
  border: 1px solid var(--mat-panel-border);
  border-radius: var(--mat-radius);
  box-shadow:
    inset 0 1px 0 var(--mat-panel-edge),
    0 18px 40px -10px rgba(0, 0, 0, 0.9),
    0 0 0 1px rgba(0, 0, 0, 0.6);
}

.runic-select-panel::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 320px;
  mix-blend-mode: overlay;
  opacity: var(--mat-panel-texture-opacity);
  pointer-events: none;
}

.runic-select-panel__corner {
  position: absolute;
  width: 12px;
  height: 12px;
  border-color: var(--mat-corner);
  border-style: solid;
  border-width: 0;
  pointer-events: none;
}

.runic-select-panel__corner--tl {
  top: 5px;
  left: 5px;
  border-top-width: 1px;
  border-left-width: 1px;
}

.runic-select-panel__corner--br {
  right: 5px;
  bottom: 5px;
  border-right-width: 1px;
  border-bottom-width: 1px;
}

.runic-select-panel__search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 8px 8px 4px;
  padding: 0 0.7rem;
  height: 38px;
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  border-radius: var(--mat-radius-sm);
  box-shadow: var(--mat-groove-shadow);
}

.runic-select-panel__search svg {
  width: 16px;
  height: 16px;
  color: var(--text-mute);
  flex-shrink: 0;
}

.runic-select-panel__search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  border: 0;
  outline: none;
  color: var(--text-strong);
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
}

.runic-select-panel__search input::placeholder {
  color: var(--text-mute);
  font-style: italic;
}

.runic-select-panel__list {
  margin: 0;
  padding: 4px;
  list-style: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(120, 100, 76, 0.5) transparent;
}

.runic-select-panel__option {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-height: 42px;
  padding: 0.35rem 0.7rem;
  border-radius: var(--mat-radius-sm);
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1rem;
  line-height: 1.25;
  color: var(--text-body);
  cursor: pointer;
  user-select: none;
  transition: background 0.12s ease, color 0.12s ease;
}

.runic-select-panel--sm .runic-select-panel__option {
  min-height: 36px;
  font-size: 0.9375rem;
}

.runic-select-panel--lg .runic-select-panel__option {
  min-height: 48px;
}

.runic-select-panel__option.is-active {
  background: linear-gradient(90deg, rgba(175, 96, 37, 0.18), rgba(175, 96, 37, 0.04));
  color: var(--text-strong);
}

.runic-select-panel__option.is-selected {
  color: var(--bronze-glow);
}

.runic-select-panel__option[aria-disabled="true"] {
  background: transparent;
  color: var(--text-dim);
  cursor: default;
}

.runic-select-panel__mark {
  width: 10px;
  font-size: 0.55rem;
  color: var(--bronze-light);
  opacity: 0;
  text-align: center;
  flex-shrink: 0;
}

.runic-select-panel__option.is-selected .runic-select-panel__mark {
  opacity: 1;
  text-shadow: 0 0 8px var(--ember);
}

.runic-select-panel__check {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  border-radius: 3px;
  background: var(--mat-groove);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.9), inset 0 0 0 1px rgba(120, 100, 76, 0.5);
  color: #1a1209;
}

.runic-select-panel__option.is-selected .runic-select-panel__check {
  background: linear-gradient(180deg, var(--bronze-glow), var(--bronze));
  box-shadow: 0 0 10px -2px var(--ember);
}

.runic-select-panel__check svg {
  width: 13px;
  height: 13px;
}

.runic-select-panel__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.runic-select-panel__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.runic-select-panel__desc {
  font-size: 0.8125rem;
  font-style: italic;
  color: var(--text-mute);
}

.runic-select-panel__tags {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.runic-select-panel__tag,
.runic-select-panel__count {
  padding: 1px 6px;
  border-radius: 3px;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  color: var(--text-dim);
  background: rgba(0, 0, 0, 0.45);
  box-shadow: inset 0 0 0 1px rgba(120, 100, 76, 0.35);
  font-variant-numeric: tabular-nums;
}

.runic-select-panel__tag--foil {
  color: #e9c66a;
  box-shadow: inset 0 0 0 1px rgba(233, 198, 106, 0.4);
}

.runic-select-panel__tag--synth {
  color: #5fe0d6;
  box-shadow: inset 0 0 0 1px rgba(95, 224, 214, 0.4);
}

.runic-select-panel__empty {
  padding: 1rem 0.75rem;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-style: italic;
  color: var(--text-mute);
  text-align: center;
}

.runic-select-panel__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.55rem 0.8rem;
  border-top: 1px solid rgba(74, 62, 48, 0.5);
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.875rem;
  color: var(--text-dim);
}

.runic-select-panel__footer button {
  padding: 0.2rem 0.4rem;
  background: none;
  border: 0;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--bronze-light);
  cursor: pointer;
}

.runic-select-panel__footer button:hover {
  color: var(--bronze-glow);
}

.runic-drop-enter-active,
.runic-drop-leave-active,
.runic-drop-up-enter-active,
.runic-drop-up-leave-active {
  transition: opacity 0.16s ease, transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.runic-drop-enter-from,
.runic-drop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.runic-drop-up-enter-from,
.runic-drop-up-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (prefers-reduced-motion: reduce) {
  .runic-drop-enter-active,
  .runic-drop-leave-active,
  .runic-drop-up-enter-active,
  .runic-drop-up-leave-active {
    transition: opacity 0.1s linear;
    transform: none;
  }
}
</style>
