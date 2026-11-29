<script setup lang="ts">
import { ornamentWear } from "~/utils/wear";

interface Props {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  maxWidth?: string;
  centered?: boolean;
  attached?: boolean;
  /** Usure du temps et de la corruption (fissures, taches, ornements abîmés) */
  wear?: boolean;
  /** Graine de l'usure : par défaut, chaque panneau a la sienne */
  seed?: string;
}

const CORNERS = ["tl", "tr", "bl", "br"] as const;

const props = withDefaults(defineProps<Props>(), {
  padding: 'md',
  maxWidth: undefined,
  centered: false,
  attached: false,
  wear: true,
  seed: undefined,
});

const autoSeed = useId();
const boxSeed = computed(() => props.seed || `box-${autoSeed}`);
const cornerSeed = (corner: string) => (props.wear ? `${boxSeed.value}-${corner}` : undefined);

// Les gemmes qui rougeoient laissent filer une veine de corruption dans le panneau
const corruptedCorners = computed(() =>
  props.wear ? CORNERS.filter((corner) => ornamentWear(`${boxSeed.value}-${corner}`).gem === "lit") : []
);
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
    <template v-if="padding !== 'none'">
      <RunicWear
        v-if="wear"
        :seed="boxSeed"
        :corrupted="corruptedCorners"
      />
      <span v-else class="runic-box__frame" aria-hidden="true"></span>
      <RunicOrnament
        v-for="corner in CORNERS"
        :key="corner"
        :position="corner"
        :seed="cornerSeed(corner)"
        class="runic-box__corner"
        :class="`runic-box__corner--${corner}`"
      />
    </template>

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
  .runic-box--padding-md { padding: 1.5rem 1.75rem; }
  .runic-box--padding-lg { padding: 2rem 2.25rem; }
}

/* Filet gravé : un creux sombre doublé d'un liseré de lumière */
.runic-box__frame {
  position: absolute;
  inset: 6px;
  border: 1px solid var(--mat-frame-groove);
  border-radius: var(--mat-radius-sm);
  box-shadow: 0 1px 0 var(--mat-frame-light), inset 0 1px 0 var(--mat-frame-light);
  pointer-events: none;
}

/* Écoinçons de rinceaux, posés sur le filet */
.runic-box__corner {
  position: absolute;
  --orn-size: 50px;
  opacity: var(--orn-opacity);
  pointer-events: none;
}

.runic-box__corner--tl { top: 3.5px; left: 3.5px; }
.runic-box__corner--tr { top: 3.5px; right: 3.5px; }
.runic-box__corner--bl { bottom: 3.5px; left: 3.5px; }
.runic-box__corner--br { bottom: 3.5px; right: 3.5px; }

/* Panneau compact : écoinçons plus petits */
.runic-box--padding-sm .runic-box__corner {
  --orn-size: 42px;
}

.runic-box__content {
  position: relative;
}

/* Petit écran : écoinçons resserrés pour laisser respirer le contenu */
@media (max-width: 639px) {
  .runic-box__corner {
    --orn-size: 36px;
  }
}
</style>
