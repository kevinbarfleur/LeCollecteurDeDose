<script setup lang="ts">
import AltarVaalSeal from "~/components/altar/AltarVaalSeal.vue";
import { TIER_COLORS } from "~/constants/colors";
import type { CardTier } from "~/types/card";
import type { Seal3D } from "~/utils/altar3d/seal3d";
import { registerSacrifice } from "~/utils/altar3d/sacrifice";
import { registerBrand } from "~/utils/altar3d/brand";
import { forgetSeal, signalSeal } from "~/utils/altar3d/signals";

// Drop-in replacement for AltarVaalSeal: same props, same place in the altar.
// The 2D seal stays mounted out of sight. Its SVG is the source of the 3D stone,
// and it takes over if WebGL is unavailable.
const props = defineProps<{
  foil: boolean;
  synthesised: boolean;
  synthesising?: boolean;
  tier?: CardTier;
  corrupting: boolean;
  carvedSocket?: boolean;
}>();

const root = ref<HTMLElement | null>(null);
const source = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const ready = ref(false);
const failed = ref(false);
const motion = usePreferredReducedMotion();
const onScreen = useElementVisibility(root);
// The seal stops drawing in a hidden tab: it must start again when the tab comes back.
const tab = useDocumentVisibility();
const fog = ref({ tint: "96, 194, 190", accent: "156, 231, 212" });
let seal: Seal3D | undefined;
let observer: ResizeObserver | undefined;
let platform: HTMLElement | null = null;

const state = computed(() => {
  const palette = TIER_COLORS[props.tier ?? "T3"];
  return {
    foil: props.foil,
    synthesised: props.synthesised,
    synthesising: Boolean(props.synthesising),
    corrupting: props.corrupting,
    tintBase: palette.glowRgba,
    tintLight: palette.secondary,
    fogTint: fog.value.tint,
    fogAccent: fog.value.accent,
    reduced: motion.value === "reduce",
    visible: onScreen.value && tab.value !== "hidden",
  };
});

// The vapour takes the colours of the synthesised card, as in the 2D seal.
watch([() => props.synthesised, () => props.synthesising, () => props.tier], () => {
  if (!props.synthesised && !props.synthesising) return;
  const card = root.value?.closest(".altar-platform")?.querySelector(".game-card--synthesised");
  const style = card && getComputedStyle(card);
  fog.value = {
    tint: style?.getPropertyValue("--synth-chromatic-b").trim() || "96, 194, 190",
    accent: style?.getPropertyValue("--synth-accent").trim() || "156, 231, 212",
  };
}, { flush: "post" });

watch(state, next => seal?.update(next));

function onPointer(event: PointerEvent) {
  const box = root.value?.getBoundingClientRect();
  if (!box) return;
  const x = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1));
  const y = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1));
  seal?.pointer(x, y);
}
const onLeave = () => seal?.pointer(0, 0);

onMounted(async () => {
  const svg = source.value?.querySelector<SVGSVGElement>("svg.vaal-seal__stone");
  if (!svg || !canvas.value || !root.value) return;
  try {
    const { createSeal3D } = await import("~/utils/altar3d/seal3d");
    if (!root.value) return;
    seal = await createSeal3D(canvas.value, svg);
    if (!root.value) {
      seal.dispose();
      return;
    }
    seal.update(state.value);
    observer = new ResizeObserver(([entry]) => seal?.layout(entry.contentRect.width, entry.contentRect.height));
    observer.observe(root.value);
    platform = root.value.closest(".altar-platform");
    seal.attachSlot(platform?.querySelector<HTMLElement>(".altar-card-slot") ?? null, root.value);
    platform?.addEventListener("pointermove", onPointer, { passive: true });
    platform?.addEventListener("pointerleave", onLeave, { passive: true });
    ready.value = true;
    signalSeal({ kind: "ready" });
    // The seal burns the card that lies in its socket.
    registerSacrifice(async card => Boolean(seal && motion.value !== "reduce" && await seal.sacrifice(card)));
    // The seal corrupts the card that lies in its socket, and keeps the scar.
    registerBrand({ play: async mark => Boolean(seal && await seal.brand(mark)), clear: () => seal?.clearScar() });
  } catch (error) {
    console.error("[AltarVaalSeal3D]", error);
    failed.value = true;
    // The 2D seal stands in: the page need not wait any longer.
    signalSeal({ kind: "ready" });
  }
});

onBeforeUnmount(() => {
  registerSacrifice(undefined);
  registerBrand(undefined);
  forgetSeal();
  observer?.disconnect();
  platform?.removeEventListener("pointermove", onPointer);
  platform?.removeEventListener("pointerleave", onLeave);
  seal?.dispose();
  seal = undefined;
});
</script>

<template>
  <div ref="root" class="vaal-seal-3d" aria-hidden="true">
    <div ref="source" class="vaal-seal-3d__source" :class="{ 'vaal-seal-3d__source--hidden': ready && !failed }">
      <AltarVaalSeal v-bind="failed ? props : { ...props, foil: false, synthesised: false, synthesising: false, corrupting: false }" />
    </div>
    <canvas v-show="ready && !failed" ref="canvas" class="vaal-seal-3d__canvas" />
  </div>
</template>

<style scoped>
.vaal-seal-3d {
  position: absolute;
  z-index: 0;
  inset: -1.5% -2%;
  pointer-events: none;
}

.vaal-seal-3d__source {
  position: absolute;
  inset: 0;
}

.vaal-seal-3d__source--hidden {
  visibility: hidden;
}

.vaal-seal-3d__canvas {
  position: absolute;
  display: block;
}
</style>
