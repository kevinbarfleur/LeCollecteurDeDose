<script setup lang="ts">
// A forged chain, hanging straight down: links seen alternately face on (an oval ring) and edge on
// (a narrow bar), iron lit from the upper left, each link shadowing the next. `length` in px.
const props = withDefaults(defineProps<{ length: number, link?: number }>(), { link: 9 })
const uid = useId()
const count = computed(() => Math.max(2, Math.round(props.length / (props.link * 0.78))))
const pitch = computed(() => props.length / count.value)
</script>

<template>
  <svg class="chain" :width="10" :height="length" :viewBox="`0 0 10 ${length}`" aria-hidden="true">
    <defs>
      <linearGradient :id="`${uid}-iron`" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#e3c08e" /><stop offset=".35" stop-color="#9c7448" /><stop offset=".75" stop-color="#4c3420" /><stop offset="1" stop-color="#2a1c10" />
      </linearGradient>
    </defs>
    <g v-for="n in count" :key="n" :transform="`translate(5 ${(n - .5) * pitch})`">
      <template v-if="n % 2">
        <ellipse rx="3.3" :ry="pitch * .62" fill="none" stroke="#050302" stroke-width="2.6" transform="translate(.4 .6)" />
        <ellipse rx="3.3" :ry="pitch * .62" fill="none" :stroke="`url(#${uid}-iron)`" stroke-width="1.7" />
        <path :d="`M-2.2 ${-pitch * .35}A3 ${pitch * .5} 0 0 1 1 ${-pitch * .58}`" fill="none" stroke="rgba(255,235,200,.55)" stroke-width=".6" />
      </template>
      <template v-else>
        <rect x="-1.3" :y="-pitch * .66" width="2.6" :height="pitch * 1.32" rx="1.3" fill="#050302" transform="translate(.4 .6)" />
        <rect x="-1.1" :y="-pitch * .64" width="2.2" :height="pitch * 1.28" rx="1.1" :fill="`url(#${uid}-iron)`" />
      </template>
    </g>
  </svg>
</template>

<style scoped>
.chain { display: block; overflow: visible; filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .7)); }
</style>
