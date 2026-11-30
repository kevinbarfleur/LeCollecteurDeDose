<script setup lang="ts">
import type { CardTier } from "~/types/card";

defineProps<{ tier?: CardTier }>();
</script>

<template>
  <div class="vaal-glitch-overlay vaal-glitch-overlay--active"
    :class="tier && 'vaal-glitch-overlay--' + tier.toLowerCase()" aria-hidden="true">
    <div class="vaal-glitch-overlay__red" />
    <div class="vaal-glitch-overlay__cyan" />
    <div class="vaal-glitch-overlay__scanlines" />
    <div class="vaal-glitch-overlay__slices" />
    <div class="vaal-glitch-overlay__noise" />
  </div>
</template>
