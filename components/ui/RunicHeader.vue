<script setup lang="ts">
interface Props {
  title: string;
  subtitle?: string;
  centered?: boolean;
  attached?: boolean;
}

import { ornamentWear } from "~/utils/wear";

const props = withDefaults(defineProps<Props>(), {
  subtitle: undefined,
  centered: true,
  attached: false,
});

// Usure : écoinçons abîmés, fissures, veines qui partent des gemmes rougeoyantes
const seed = `header-${useId()}`;
const corners = computed(() => (props.attached ? (["tl", "tr"] as const) : (["tl", "tr", "bl", "br"] as const)));
const corrupted = computed(() => corners.value.filter((c) => ornamentWear(`${seed}-${c}`).gem === "lit"));
</script>

<template>
  <div
    class="runic-header-wrapper"
    :class="{ 'runic-header-wrapper--attached': attached }"
  >
    <div
      class="runic-header"
      :class="{
        'runic-header--centered': centered,
        'runic-header--attached': attached,
      }"
    >
      <RunicWear :seed="seed" :corrupted="corrupted" class="runic-header__wear" />
      <RunicOrnament
        v-for="corner in corners"
        :key="corner"
        :position="corner"
        :seed="`${seed}-${corner}`"
        class="runic-header__corner"
        :class="`runic-header__corner--${corner}`"
      />

      <div class="runic-header__content">
        <h1 class="runic-header__title">
          <span class="runic-header__rune">◆</span>
          {{ title }}
          <span class="runic-header__rune">◆</span>
        </h1>
        <RunicOrnament variant="fleuron" :seed="`${seed}-fleuron`" class="runic-header__fleuron" />
        <p v-if="subtitle" class="runic-header__subtitle">{{ subtitle }}</p>
      </div>

      <div class="runic-header__edge"></div>
    </div>
  </div>
</template>

<style scoped>
.runic-header-wrapper {
  position: relative;
}

/* L'en-tête attaché fait la même largeur que le panneau qu'il coiffe */
.runic-header-wrapper--attached {
  padding: 0;
  margin-bottom: -1px;
}





.runic-header {
  position: relative;
  isolation: isolate;
  padding: 1.5rem 1.5rem 1.25rem;
  background:
    radial-gradient(ellipse 60% 120% at 50% 0%, rgba(175, 96, 37, 0.1), transparent 70%),
    var(--mat-panel-face);
  border: 1px solid var(--mat-panel-border);
  border-bottom: none;
  border-radius: calc(var(--mat-radius) + 2px) calc(var(--mat-radius) + 2px) 0 0;
  box-shadow: inset 0 1px 0 var(--mat-panel-edge), 0 10px 26px -18px rgba(0, 0, 0, 0.9);
}

.runic-header::before {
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

.runic-header:not(.runic-header--attached) {
  border-bottom: 1px solid var(--mat-panel-border);
  border-radius: calc(var(--mat-radius) + 2px);
}

.runic-header--centered {
  text-align: center;
}

.runic-header--attached {
  border-radius: 6px 6px 0 0;
}

.runic-header__wear {
  border-radius: inherit;
}

.runic-header__corner {
  position: absolute;
  --orn-size: 50px;
  opacity: var(--orn-opacity);
  pointer-events: none;
}

.runic-header__corner--tl { top: 3.5px; left: 3.5px; }
.runic-header__corner--tr { top: 3.5px; right: 3.5px; }
.runic-header__corner--bl { bottom: 3.5px; left: 3.5px; }
.runic-header__corner--br { bottom: 3.5px; right: 3.5px; }

.runic-header__fleuron {
  --orn-width: 190px;
  margin: 0.55rem auto 0.15rem;
  opacity: var(--orn-opacity);
}

.runic-header:not(.runic-header--centered) .runic-header__fleuron {
  margin-left: 0;
}

.runic-header__content {
  position: relative;
  z-index: 1;
}

.runic-header__title {
  font-family: "Cinzel", serif;
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #e2d4ba;
  margin: 0;
  text-wrap: balance;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8), 0 0 20px rgba(175, 96, 37, 0.2),
    0 -1px 0 rgba(255, 255, 255, 0.05);
}

@media (max-width: 480px) {
  .runic-header__title {
    font-size: 1.125rem;
  }
  .runic-header__rune {
    margin: 0 0.5rem;
  }
}

.runic-header__rune {
  display: inline-block;
  font-size: 0.5rem;
  color: rgba(175, 96, 37, 0.6);
  margin: 0 0.75rem;
  vertical-align: middle;
  text-shadow: 0 0 8px rgba(175, 96, 37, 0.4);
}

.runic-header__subtitle {
  font-family: "Cormorant Garamond", serif;
  font-size: 1.125rem;
  font-style: italic;
  color: var(--text-dim);
  margin: 0.5rem 0 0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

.runic-header__edge {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    to right,
    transparent,
    rgba(60, 55, 48, 0.4) 15%,
    rgba(80, 70, 55, 0.5) 50%,
    rgba(60, 55, 48, 0.4) 85%,
    transparent
  );
}

@media (min-width: 640px) {
  .runic-header {
    padding: 1.5rem 2rem 1.25rem;
  }
  .runic-header__title {
    font-size: 1.75rem;
  }
  .runic-header__subtitle {
    font-size: 1.1875rem;
  }
  .runic-header__accent {
    width: 45px;
  }
}

@media (min-width: 768px) {
  .runic-header__title {
    font-size: 2rem;
    letter-spacing: 0.1em;
  }
  .runic-header__subtitle {
    font-size: 1.25rem;
  }
}

/* Petit écran : écoinçons resserrés pour laisser respirer le contenu */
@media (max-width: 639px) {
  .runic-header__corner {
    --orn-size: 36px;
  }
}
</style>
