<script setup lang="ts">
import type { InputHTMLAttributes } from "vue";
interface Props {
  modelValue: string;
  placeholder?: string;
  icon?: "search" | "filter" | "none";
  size?: "sm" | "md" | "lg";
  clearable?: boolean;
  inputAttrs?: InputHTMLAttributes;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: "",
  icon: "none",
  size: "md",
  clearable: true,
});

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const { t } = useI18n();
const inputRef = ref<HTMLInputElement | null>(null);

const updateValue = (event: Event) => {
  const target = event.target as HTMLInputElement;
  emit("update:modelValue", target.value);
};

const clearValue = () => {
  emit("update:modelValue", "");
  inputRef.value?.focus();
};

const onKeydown = (event: KeyboardEvent) => {
  // Échap vide le champ, comme un champ de recherche natif
  if (event.key === "Escape" && props.clearable && props.modelValue) {
    event.stopPropagation();
    clearValue();
  }
};

const showClear = computed(() => props.clearable && props.modelValue.length > 0);

const focus = () => {
  inputRef.value?.focus();
};

defineExpose({ focus });
</script>

<template>
  <div
    class="runic-input"
    :class="[
      `runic-input--${size}`,
      {
        'runic-input--has-icon': icon !== 'none',
        'runic-input--filled': modelValue.length > 0,
      },
    ]"
  >
    <svg
      v-if="icon === 'search'"
      class="runic-input__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path stroke-linecap="round" d="M20 20l-4.2-4.2" />
    </svg>
    <svg
      v-else-if="icon === 'filter'"
      class="runic-input__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      aria-hidden="true"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M4 5h16l-6 7.5V19l-4 1.5v-8L4 5z"
      />
    </svg>

    <input
      ref="inputRef"
      type="text"
      v-bind="inputAttrs"
      class="runic-input__field"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="inputAttrs?.['aria-label'] ?? (inputAttrs?.id ? undefined : placeholder || undefined)"
      autocomplete="off"
      spellcheck="false"
      @input="updateValue"
      @keydown="onKeydown"
    />

    <button
      v-if="showClear && !inputAttrs?.disabled"
      type="button"
      class="runic-input__clear"
      :aria-label="t('common.clear')"
      @click="clearValue"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path stroke-linecap="round" d="M7 7l10 10M17 7L7 17" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
/* Rainure creusée dans la matière : le texte est posé au fond */
.runic-input {
  --i-h: 44px;
  --i-fs: 1rem;

  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  height: var(--i-h);
  padding: 0 0.5rem 0 0.85rem;
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  border-radius: var(--mat-radius);
  box-shadow: var(--mat-groove-shadow);
  transition: border-color 0.2s ease, box-shadow 0.25s ease;
}

.runic-input::before {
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

.runic-input:hover {
  border-color: rgba(140, 108, 72, 0.6);
}

.runic-input:focus-within {
  border-color: var(--bronze-light);
  box-shadow:
    var(--mat-groove-shadow),
    0 0 0 3px rgba(201, 122, 58, 0.14),
    0 0 18px -6px var(--ember);
}

.runic-input--sm {
  --i-h: 36px;
  --i-fs: 0.9375rem;
}

.runic-input--lg {
  --i-h: 52px;
  --i-fs: 1.0625rem;
}

.runic-input__icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--text-mute);
  transition: color 0.2s ease;
}

.runic-input:focus-within .runic-input__icon,
.runic-input--filled .runic-input__icon {
  color: var(--bronze-light);
}

.runic-input__field {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  background: transparent;
  border: 0;
  outline: none;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: var(--i-fs);
  color: var(--text-strong);
}

.runic-input__field::placeholder {
  color: var(--text-mute);
  font-style: italic;
  opacity: 1;
}

.runic-input__clear {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: 50%;
  color: var(--text-mute);
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

.runic-input__clear svg {
  width: 14px;
  height: 14px;
}

.runic-input__clear:hover {
  color: var(--text-strong);
  background: rgba(255, 236, 212, 0.06);
}

.runic-input__clear:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: 1px;
}
</style>
