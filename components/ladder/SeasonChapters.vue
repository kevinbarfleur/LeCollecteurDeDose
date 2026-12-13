<script setup lang="ts">
// The seasons as chapters, under the title of the Panthéon and of the Coffre (sprint-001): the
// numeral, the game, and whether it is the current season or an archive.
import type { SeasonInfo } from '~/types/ladder'

const props = defineProps<{ seasons: SeasonInfo[], modelValue: number | undefined }>()
const emit = defineEmits<{ 'update:modelValue': [number] }>()
const { t, locale } = useI18n()

const romans = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const monthYear = (date: string) => new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(date))
const period = (season: SeasonInfo) => [season.startedOn, season.endedOn].filter(Boolean).map(date => monthYear(date!)).join(' – ')
const on = (season: SeasonInfo) => season.number === props.modelValue
</script>

<template>
  <nav class="chapters" :aria-label="t('ladder.seasons.label')">
    <template v-for="(season, index) in seasons" :key="season.number">
      <span v-if="index" class="chapters__gem" aria-hidden="true">◆</span>
      <button type="button" class="chapter" :class="{ 'is-on': on(season) }" :aria-pressed="on(season)" @click="emit('update:modelValue', season.number)">
        <span class="chapter__numeral">{{ romans[season.number] ?? season.number }}</span>
        <span class="chapter__text">
          <b>{{ season.name }}</b>
          <small>{{ season.archived ? t('ladder.seasons.archive', { period: period(season) }) : t('ladder.seasons.current') }}</small>
        </span>
      </button>
    </template>
  </nav>
</template>

<style scoped>
.chapters { display: flex; width: max-content; max-width: 100%; align-items: center; margin: 1.5rem auto 2.6rem; padding: .35rem;
  background: linear-gradient(180deg, #1d1713, #0f0c0a); border: 1px solid rgba(201, 146, 90, .45);
  clip-path: polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%); box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
.chapter { display: flex; gap: .75rem; align-items: center; padding: .45rem 1.6rem; color: inherit; text-align: left; background: none; border: 0; cursor: pointer; }
.chapter__numeral { color: #6d5d4b; font: 700 1.5rem/1 "Cinzel", serif; transition: color .2s, text-shadow .2s; }
.chapter__text b { display: block; color: #8d8170; font: 700 .82rem "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; transition: color .2s; }
.chapter__text small { color: #6d6458; font: italic .92rem "Crimson Text", serif; }
.chapter.is-on .chapter__numeral { color: #f0cf9a; text-shadow: 0 0 14px rgba(240, 150, 70, .55); }
.chapter.is-on .chapter__text b { color: var(--text-strong); }
.chapter.is-on .chapter__text small { color: #d39a5f; }
.chapter:not(.is-on):hover .chapter__text b { color: #c8b9a2; }
.chapter:focus-visible { outline: 1px solid #f0b06a; outline-offset: -4px; }
.chapters__gem { color: #7a5a3a; font-size: .6rem; }
@media (max-width: 720px) {
  .chapter { padding: .4rem .7rem; }
  .chapter__text small { display: none; }
}
</style>
