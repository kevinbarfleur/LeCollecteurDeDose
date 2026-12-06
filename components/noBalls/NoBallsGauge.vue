<script setup lang="ts">
// The bar of the gauge: filled up to the points, a tick at each level, a diamond on the value.
const props = withDefaults(defineProps<{ points: number, thresholds: number[], scale?: boolean, paused?: boolean }>(), {
  scale: false, paused: false,
})
const at = (value: number) => `${Math.min(100, Math.max(0, value))}%`
const marks = computed(() => [0, ...props.thresholds, 100])
</script>

<template>
  <div class="nb-gauge" :class="{ 'nb-gauge--paused': paused, 'nb-gauge--scale': scale }" aria-hidden="true">
    <div class="nb-gauge__track">
      <span class="nb-gauge__fill" :style="{ width: at(points) }" />
      <span v-for="threshold in thresholds" :key="threshold" class="nb-gauge__tick" :style="{ left: at(threshold) }" />
      <span class="nb-gauge__marker" :style="{ left: at(points) }" />
    </div>
    <div v-if="scale" class="nb-gauge__scale">
      <span v-for="mark in marks" :key="mark" :style="{ left: at(mark) }">{{ mark }}</span>
    </div>
  </div>
</template>

<style scoped>
.nb-gauge { position: relative; padding: 5px 0; }
.nb-gauge--scale { padding-bottom: 20px; }
.nb-gauge__track { position: relative; height: 4px; border-radius: 2px; background: #2a201a; box-shadow: inset 0 0 0 1px #3a2b21; }
.nb-gauge__fill {
  position: absolute; inset: 0 auto 0 0; border-radius: 2px;
  background: linear-gradient(90deg, #6b2a1d, #b0563a 60%, #d9926a);
  transition: width .6s ease;
}
.nb-gauge__tick { position: absolute; top: -3px; width: 1px; height: 10px; background: #8a7056; transform: translateX(-.5px); }
.nb-gauge__marker {
  position: absolute; top: 50%; width: 9px; height: 9px; background: #e9b38c; border: 1px solid #5b2c1c;
  transform: translate(-50%, -50%) rotate(45deg); box-shadow: 0 0 6px rgba(233, 140, 90, .55);
  transition: left .6s ease;
}
.nb-gauge--paused .nb-gauge__fill { filter: grayscale(.75) brightness(.8); }
.nb-gauge--paused .nb-gauge__marker { background: #b5a796; box-shadow: none; }
.nb-gauge__scale { position: absolute; left: 0; right: 0; bottom: 0; height: 14px; }
.nb-gauge__scale span {
  position: absolute; transform: translateX(-50%); color: #b8a68e; font: 500 .72rem/1 ui-monospace, monospace;
}
.nb-gauge__scale span:first-child { transform: none; }
.nb-gauge__scale span:last-child { transform: translateX(-100%); }
@media (prefers-reduced-motion: reduce) { .nb-gauge__fill, .nb-gauge__marker { transition: none; } }
</style>
