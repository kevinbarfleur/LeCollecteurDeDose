<script setup lang="ts">
interface Props {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  maxWidth?: string;
  centered?: boolean;
  attached?: boolean;
}

withDefaults(defineProps<Props>(), {
  padding: 'md',
  maxWidth: undefined,
  centered: false,
  attached: false,
});
</script>

<template>
  <div
    class="runic-box"
    :class="[
      `runic-box--padding-${padding}`,
      { 'runic-box--centered': centered },
      { 'runic-box--attached': attached }
    ]"
    :style="maxWidth ? { maxWidth } : {}"
  >
    <div class="runic-box__corner runic-box__corner--tl"></div>
    <div class="runic-box__corner runic-box__corner--tr"></div>
    <div class="runic-box__corner runic-box__corner--bl"></div>
    <div class="runic-box__corner runic-box__corner--br"></div>
    
    <div class="runic-box__content">
      <slot />
    </div>
  </div>
</template>

<style scoped>
/* Panneau : une dalle de la matière choisie, filet clair en haut,
   coins runiques en L (signature du Collecteur) */
.runic-box {
  position: relative;
  isolation: isolate;
  width: 100%;
  background: var(--mat-panel-face);
  border: 1px solid var(--mat-panel-border);
  border-radius: calc(var(--mat-radius) + 2px);
  box-shadow:
    inset 0 1px 0 var(--mat-panel-edge),
    inset 0 0 40px rgba(0, 0, 0, 0.35),
    0 14px 34px -18px rgba(0, 0, 0, 0.9);
}

.runic-box::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--mat-panel-texture) 0 0 / 360px;
  mix-blend-mode: overlay;
  opacity: var(--mat-panel-texture-opacity);
  pointer-events: none;
}

.runic-box--attached {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}

.runic-box--centered {
  margin-left: auto;
  margin-right: auto;
}

.runic-box--padding-none { padding: 0; }
.runic-box--padding-sm { padding: 0.75rem; }
.runic-box--padding-md { padding: 1rem; }
.runic-box--padding-lg { padding: 1.5rem; }

@media (min-width: 640px) {
  .runic-box--padding-md { padding: 1.25rem 1.5rem; }
  .runic-box--padding-lg { padding: 2rem; }
}

.runic-box__corner {
  position: absolute;
  width: 14px;
  height: 14px;
  border-color: var(--mat-corner);
  border-style: solid;
  border-width: 0;
  pointer-events: none;
  opacity: 0.75;
}

.runic-box__corner--tl { top: 7px; left: 7px; border-top-width: 1px; border-left-width: 1px; }
.runic-box__corner--tr { top: 7px; right: 7px; border-top-width: 1px; border-right-width: 1px; }
.runic-box__corner--bl { bottom: 7px; left: 7px; border-bottom-width: 1px; border-left-width: 1px; }
.runic-box__corner--br { bottom: 7px; right: 7px; border-bottom-width: 1px; border-right-width: 1px; }

.runic-box__content {
  position: relative;
}
</style>
