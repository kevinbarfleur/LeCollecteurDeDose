<script setup lang="ts">
// A small button of iron for the quiet actions of a row: move it up or down, take it away, add or take one.
defineProps<{ icon: 'up' | 'down' | 'remove' | 'plus' | 'minus', label: string, disabled?: boolean }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button type="button" class="admin-stud" :class="{ 'admin-stud--remove': icon === 'remove' || icon === 'minus' }" :disabled="disabled"
    :aria-label="label" :title="label" @click="$emit('click')">
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path v-if="icon === 'up'" d="M3 7.5 6 4.5 9 7.5" />
      <path v-else-if="icon === 'down'" d="M3 4.5 6 7.5 9 4.5" />
      <path v-else-if="icon === 'plus'" d="M2.5 6h7M6 2.5v7" />
      <path v-else-if="icon === 'minus'" d="M2.5 6h7" />
      <path v-else d="M3.5 3.5 8.5 8.5M8.5 3.5 3.5 8.5" />
    </svg>
  </button>
</template>

<style scoped>
.admin-stud {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid rgba(122, 94, 62, .55);
  border-radius: 3px;
  background: var(--mat-face);
  box-shadow: inset 0 1px 0 var(--mat-edge-light), inset 0 -1px 0 var(--mat-edge-dark), 0 1px 2px #000a;
  color: var(--mat-text);
  cursor: pointer;
  transition: color .2s ease, border-color .2s ease, background .2s ease;
}
.admin-stud:hover:not(:disabled) { color: var(--mat-text-hover); border-color: var(--mat-rim-hover); background: var(--mat-face-hover); }
.admin-stud--remove:hover:not(:disabled) { color: #f6d2c8; border-color: var(--mat-danger-rim); background: var(--mat-danger-face); }
.admin-stud:disabled { opacity: .3; cursor: default; }
.admin-stud svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
</style>
