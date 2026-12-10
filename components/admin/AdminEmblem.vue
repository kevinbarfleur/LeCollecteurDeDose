<script setup lang="ts">
// An emblem of the administration (utils/adminEmblems.ts), struck like the ascendancies'.
import StruckEmblem from '~/components/ui/StruckEmblem.vue'
import { adminEmblems, type AdminEmblemId } from '~/utils/adminEmblems'

const props = withDefaults(defineProps<{ id: AdminEmblemId, size?: number, dim?: boolean, hue?: string }>(), { size: 32, dim: false, hue: undefined })
const emblem = computed(() => adminEmblems[props.id])
</script>

<template>
  <StruckEmblem :layers="emblem.layers" :hue="hue ?? emblem.hue" :size="size" :dim="dim" />
</template>
