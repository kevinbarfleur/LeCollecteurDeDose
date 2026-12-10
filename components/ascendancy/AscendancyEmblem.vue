<script setup lang="ts">
// The emblem of an ascendancy (utils/ascendancyEmblems.ts), struck in gold over an enamel of its
// colour, its gems burning (components/ui/StruckEmblem.vue). Drawn small (under 48 px) it drops its
// fine details and thickens. `fluid` fills its box (then `size` only says how much detail it keeps).
import type { AscendancyId } from '~/types/ascendancy'
import { ascendancyById } from '~/utils/ascendancies'
import { emblems } from '~/utils/ascendancyEmblems'
import StruckEmblem from '~/components/ui/StruckEmblem.vue'

const props = withDefaults(defineProps<{ id: AscendancyId | null, size?: number, hidden?: boolean, dim?: boolean, fluid?: boolean }>(), { size: 64, hidden: false, dim: false, fluid: false })

const hue = computed(() => props.id && !props.hidden ? ascendancyById[props.id].hue : '#8f7a62')
const layers = computed(() => props.id && !props.hidden ? emblems[props.id] : emblems.sealed)
</script>

<template>
  <StruckEmblem :layers="layers" :hue="hue" :size="size" :dim="dim" :fluid="fluid" />
</template>
