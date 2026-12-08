<script setup lang="ts">
// The Guide, in place of « À propos »: a wiki with its sections and pages on the left, the article in
// the middle, its plan on the right (design/navigation.design, frame 08). The Cave (Twitch, both
// YouTube channels) and the original booklet stay at hand in the sidebar. The articles are written
// in the dictionary, block by block (utils/guide.ts). No odds, ever: the rates are secret.
import { guideBlocks, guidePageOf, guideRuns, guideSections, guideSlug } from '~/utils/guide'
import { ascendancies } from '~/utils/ascendancies'
import { seasonCards } from '~/utils/staticCardCatalog'
import { sanitizeCardForCatalogue } from '~/utils/dataTransform'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import GameCard from '~/components/card/GameCard.vue'
import AltarArt from '~/components/nav/art/AltarArt.vue'
import TempleArt from '~/components/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/nav/art/LabyrinthArt.vue'

definePageMeta({
  validate: route => {
    const slug = route.params.page
    if (!slug) return true
    if (typeof slug !== 'string') return false
    const { cardSets, setsLiveAltar } = useRuntimeConfig().public
    const page = guidePageOf(slug)
    return guideSlug(page) === slug && guideSections.some(section =>
      (!section.liveAltar || (cardSets && setsLiveAltar)) && section.pages.includes(page))
  },
})

const { t, tm } = useI18n()
const route = useRoute()
const { cardSets, setsLiveAltar } = useRuntimeConfig().public

const sections = guideSections.filter(section => !section.liveAltar || (cardSets && setsLiveAltar))
const pages = sections.flatMap(section => section.pages.map(page => ({ page, section: section.id })))
const current = computed(() => {
  const slug = route.params.page
  const page = typeof slug === 'string' && slug ? guidePageOf(slug) : pages[0]!.page
  return pages.find(entry => entry.page === page) ?? pages[0]!
})
const index = computed(() => pages.indexOf(current.value))
const previous = computed(() => pages[index.value - 1])
const next = computed(() => pages[index.value + 1])
const pathOf = (page: string) => page === pages[0]!.page ? '/guide' : `/guide/${guideSlug(page)}`
const titleOf = (page: string) => t(`guide.pages.${page}.title`)

const blocksOf = (page: string) => guideBlocks(page, tm(`guide.pages.${page}`) as Record<string, unknown>)
const blocks = computed(() => blocksOf(current.value.page))
const headings = computed(() => blocks.value.filter(block => block.kind === 'h'))
const hasLede = computed(() => Object.hasOwn(tm(`guide.pages.${current.value.page}`) as object, 'lede'))
const runs = (key: string) => guideRuns(t(key))

useHead(() => ({ title: t('meta.guide.title', { page: titleOf(current.value.page) }) }))

// The sidebar: the section of the page is open; the others open on a click.
const openSections = ref(new Set([current.value.section]))
watch(() => current.value.section, section => { openSections.value = new Set([...openSections.value, section]) })
function toggleSection(id: string) {
  const open = new Set(openSections.value)
  if (open.has(id)) open.delete(id)
  else open.add(id)
  openSections.value = open
}
// Under 900 px the sidebar folds into « Sommaire »; a page change folds it back.
const navOpen = ref(false)
watch(() => route.fullPath, () => { navOpen.value = false })

// The search: every word of every page, accents ignored.
const query = ref('')
const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const pageText = (page: string) => [titleOf(page), ...blocksOf(page).flatMap(block =>
  block.kind === 'list' || block.kind === 'steps' ? block.items.map(item => t(item))
    : block.kind === 'widget' ? [] : [t(block.key)])].join(' ')
const results = computed(() => {
  const needle = fold(query.value.trim())
  if (!needle) return null
  return pages.filter(entry => fold(pageText(entry.page)).includes(needle))
})

// « Sur cette page »: the heading being read is lit.
const reading = ref<string | null>(null)
const article = ref<HTMLElement | null>(null)
watch([article, () => current.value.page], ([element], _, onCleanup) => {
  reading.value = headings.value[0]?.id ?? null
  if (!element || import.meta.server) return
  const observer = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
    if (visible[0]) reading.value = visible[0].target.id
  }, { rootMargin: '-120px 0px -60% 0px' })
  void nextTick(() => element.querySelectorAll('h2[id]').forEach(heading => observer.observe(heading)))
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

// The widgets
const seasonStats = cardSets ? useFetch('/api/sets/stats') : null
const tierCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const card of seasonCards) counts[card.tier] = (counts[card.tier] || 0) + 1
  return ['T0', 'T1', 'T2', 'T3'].map(tier => ({
    tier,
    key: tier.toLowerCase(),
    count: seasonStats?.data.value?.[tier as 'T0' | 'T1' | 'T2' | 'T3'] ?? counts[tier] ?? 0,
  }))
})
const outcomes = {
  outcomesStandard: ['nothing', 'foil', 'destroyed', 'transform', 'duplicate'],
  outcomesFoil: ['lose_foil', 'destroyed', 'synthesised'],
} as Record<string, string[]>
const verdicts = ['still', 'rise', 'fall', 'burn', 'change', 'double']
// The sigil of each verdict of the Temple: the outcome it gives every card.
const verdictSigil: Record<string, string> = { still: 'nothing', rise: 'foil', fall: 'lose_foil', burn: 'destroyed', change: 'transform', double: 'duplicate' }
// Cards already shown to everyone on the home page: no spoiler of the Registre.
const official = (name: string) => seasonCards.find(card => card.name === name && card.setId === 'poe2' && !card.isLimited)
const headhunter = official('Headhunter')
const prism = official('Prism Guardian')
const finishes = headhunter ? [
  { key: 'standard', card: { ...headhunter, foil: false } },
  { key: 'foil', card: { ...headhunter, foil: true } },
  { key: 'synthesised', card: { ...headhunter, synthesised: true } },
] : []
const missingExample = (() => {
  const card = seasonCards.find(entry => entry.setId === 'poe2' && entry.tier === 'T1')
  return card ? sanitizeCardForCatalogue(card, false) : null
})()
const arts: Record<string, string> = { altarArt: 'altar', templeArt: 'temple', labyrinthArt: 'labyrinth' }
const commands = computed(() => Object.keys(tm('guide.commands.list') as object))
const RULES_PDF = '/documents/TCG Collector Rules.pdf'
</script>

<template>
  <NuxtLayout>
    <div class="guide">
      <!-- The sidebar: search, sections and pages, the Cave -->
      <aside class="guide__side" :aria-label="t('guide.ui.label')">
        <button type="button" class="guide__fold" :aria-expanded="navOpen" aria-controls="guide-nav" @click="navOpen = !navOpen">
          <span>{{ t('guide.ui.toggle') }}</span>
          <small>{{ t(`guide.sections.${current.section}`) }} · {{ titleOf(current.page) }}</small>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
        </button>

        <div id="guide-nav" class="guide__nav" :class="{ 'is-open': navOpen }">
          <label class="guide__search">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg>
            <input v-model="query" type="search" :placeholder="t('guide.ui.search')" :aria-label="t('guide.ui.searchLabel')">
          </label>

          <div v-if="results" class="guide__results" aria-live="polite">
            <p class="guide__results-count">{{ results.length ? t('guide.ui.results', { count: results.length }, results.length) : t('guide.ui.noResult') }}</p>
            <NuxtLink v-for="entry in results" :key="entry.page" :to="pathOf(entry.page)" class="guide__page" :class="{ 'is-current': entry.page === current.page }">
              <small>{{ t(`guide.sections.${entry.section}`) }}</small>{{ titleOf(entry.page) }}
            </NuxtLink>
          </div>

          <nav v-else class="guide__tree" :aria-label="t('guide.ui.label')">
            <div v-for="section in sections" :key="section.id" class="guide__group" :class="{ 'is-open': openSections.has(section.id) }">
              <button type="button" class="guide__group-title" :aria-expanded="openSections.has(section.id)" @click="toggleSection(section.id)">
                <svg class="guide__caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg>
                {{ t(`guide.sections.${section.id}`) }}
              </button>
              <div v-if="openSections.has(section.id)" class="guide__pages">
                <NuxtLink v-for="page in section.pages" :key="page" :to="pathOf(page)" class="guide__page"
                  :class="{ 'is-current': page === current.page }" :aria-current="page === current.page ? 'page' : undefined">
                  {{ titleOf(page) }}
                </NuxtLink>
              </div>
            </div>
          </nav>

          <div class="guide__cave">
            <p class="guide__cave-title">{{ t('guide.cave.title') }}</p>
            <a href="https://www.twitch.tv/les_doseurs" target="_blank" rel="noopener noreferrer" class="guide__social guide__social--twitch">
              <span>{{ t('guide.cave.twitch') }}</span><small>{{ t('guide.cave.twitchKind') }} ↗</small>
            </a>
            <a href="https://www.youtube.com/@LesDoseurs" target="_blank" rel="noopener noreferrer" class="guide__social guide__social--youtube">
              <span>{{ t('guide.cave.youtube') }}</span><small>{{ t('guide.cave.youtubeKind') }} ↗</small>
            </a>
            <a href="https://www.youtube.com/@LesDoseursPOE" target="_blank" rel="noopener noreferrer" class="guide__social guide__social--youtube">
              <span>{{ t('guide.cave.youtubePoe') }}</span><small>{{ t('guide.cave.youtubeKind') }} ↗</small>
            </a>
            <a :href="RULES_PDF" target="_blank" rel="noopener" class="guide__social guide__social--pdf">
              <span>{{ t('guide.cave.booklet') }}</span><small>{{ t('guide.cave.pdfKind') }} ↓</small>
            </a>
          </div>
        </div>
      </aside>

      <!-- The article -->
      <article ref="article" :key="current.page" class="guide__article">
        <nav class="guide__crumbs" :aria-label="t('guide.ui.crumbs')">
          <NuxtLink to="/guide">{{ t('guide.ui.home') }}</NuxtLink>
          <span aria-hidden="true">›</span>{{ t(`guide.sections.${current.section}`) }}
          <span aria-hidden="true">›</span>{{ titleOf(current.page) }}
        </nav>
        <h1 class="guide__title">{{ titleOf(current.page) }}</h1>
        <p v-if="hasLede" class="guide__lede">{{ t(`guide.pages.${current.page}.lede`) }}</p>

        <template v-for="block in blocks" :key="block.key">
          <h2 v-if="block.kind === 'h'" :id="block.id" class="guide__h2">{{ t(block.key) }}</h2>

          <p v-else-if="block.kind === 'p'" class="guide__p">
            <template v-for="(run, n) in runs(block.key)" :key="n"><b v-if="run.bold">{{ run.text }}</b><template v-else>{{ run.text }}</template></template>
          </p>

          <ul v-else-if="block.kind === 'list'" class="guide__list">
            <li v-for="item in block.items" :key="item">
              <template v-for="(run, n) in runs(item)" :key="n"><b v-if="run.bold">{{ run.text }}</b><template v-else>{{ run.text }}</template></template>
            </li>
          </ul>

          <ol v-else-if="block.kind === 'steps'" class="guide__steps">
            <li v-for="item in block.items" :key="item">
              <template v-for="(run, n) in runs(item)" :key="n"><b v-if="run.bold">{{ run.text }}</b><template v-else>{{ run.text }}</template></template>
            </li>
          </ol>

          <p v-else-if="block.kind === 'note'" class="guide__note">
            <span class="guide__note-gem" aria-hidden="true" />
            <span><template v-for="(run, n) in runs(block.key)" :key="n"><b v-if="run.bold">{{ run.text }}</b><template v-else>{{ run.text }}</template></template></span>
          </p>

          <p v-else-if="block.kind === 'link'" class="guide__action">
            <RunicButton :to="block.to" variant="secondary" size="sm" rune-left="✧" rune-right="✧">{{ t(block.key) }}</RunicButton>
          </p>

          <p v-else-if="block.kind === 'goto'" class="guide__goto">
            <NuxtLink :to="pathOf(block.page)">{{ t(block.key) }} <span aria-hidden="true">→</span></NuxtLink>
          </p>

          <!-- The widgets -->
          <section v-else-if="block.id === 'hero'" class="guide-hero">
            <div class="guide-hero__niche" aria-hidden="true">
              <RunicWear seed="codex-niche" :frame="false" :intensity="0.6" />
              <span class="guide-hero__glow" />
              <img src="/images/logo.png" alt="" class="guide-hero__bear">
            </div>
            <div class="guide-hero__text">
              <p class="guide-hero__kicker">{{ t('guide.hero.kicker') }}</p>
              <p class="guide-hero__title">{{ t('guide.hero.title') }} <em>{{ t('guide.hero.tagline') }}</em></p>
              <RunicOrnament variant="fleuron" seed="codex-hero" class="guide-hero__fleuron" />
              <p class="guide-hero__lead">{{ t('guide.hero.lead') }}</p>
              <p class="guide-hero__glory">{{ t('guide.hero.glory') }}</p>
              <div class="guide-hero__cta">
                <RunicButton :href="RULES_PDF" variant="primary" icon="document" size="sm">{{ t('guide.hero.booklet') }}</RunicButton>
                <RunicButton href="https://www.twitch.tv/les_doseurs" variant="twitch" icon="twitch" size="sm">{{ t('guide.hero.twitch') }}</RunicButton>
              </div>
            </div>
          </section>

          <figure v-else-if="block.id === 'quote'" class="guide-quote">
            <LabyrinthKeystone class="guide-quote__seal" />
            <blockquote>« {{ t('guide.quote.text') }} »</blockquote>
            <figcaption>{{ t('guide.quote.author') }}</figcaption>
            <p>{{ t('guide.quote.farewell') }}</p>
          </figure>

          <ul v-else-if="block.id === 'tiers'" class="guide-tiers" role="list">
            <li v-for="row in tierCounts" :key="row.tier" class="guide-tiers__row" :class="`guide-tiers__row--${row.key}`">
              <span class="guide-tiers__back" aria-hidden="true"><img src="/images/orb.png" alt=""></span>
              <b>{{ row.tier }}</b>
              <span class="guide-tiers__name">{{ t(`guide.tiers.${row.key}`) }}</span>
              <span class="guide-tiers__count">{{ t('guide.tiers.count', { count: row.count }) }}</span>
            </li>
          </ul>

          <table v-else-if="outcomes[block.id]" class="guide__table">
            <thead><tr><th>{{ t('guide.outcomes.outcome') }}</th><th>{{ t('guide.outcomes.effect') }}</th></tr></thead>
            <tbody>
              <tr v-for="outcome in outcomes[block.id]" :key="outcome">
                <td><span class="guide__issue"><OutcomeSigil :outcome="outcome" :size="30" /><b>{{ t(`vaalOutcomes.${outcome}.label`) }}</b></span></td>
                <td>{{ t(`guide.outcomes.${outcome}`) }}</td>
              </tr>
            </tbody>
          </table>

          <table v-else-if="block.id === 'verdicts'" class="guide__table">
            <thead><tr><th>{{ t('guide.verdicts.verdict') }}</th><th>{{ t('guide.verdicts.effect') }}</th></tr></thead>
            <tbody>
              <tr v-for="verdict in verdicts" :key="verdict">
                <td><span class="guide__issue"><OutcomeSigil :outcome="verdictSigil[verdict]!" :size="30" /><b>{{ t(`temple.movements.${verdict}.label`) }}</b></span></td>
                <td>{{ t(`temple.movements.${verdict}.effect`) }}</td>
              </tr>
            </tbody>
          </table>

          <table v-else-if="block.id === 'commands'" class="guide__table guide__table--commands">
            <thead><tr><th>{{ t('guide.commands.command') }}</th><th>{{ t('guide.commands.effect') }}</th></tr></thead>
            <tbody>
              <tr v-for="command in commands" :key="command">
                <td><code>{{ t(`guide.commands.list.${command}.name`) }}</code></td>
                <td>{{ t(`guide.commands.list.${command}.effect`) }}</td>
              </tr>
            </tbody>
          </table>

          <figure v-else-if="arts[block.id]" class="guide-figure">
            <span class="guide-figure__arch">
              <AltarArt v-if="arts[block.id] === 'altar'" />
              <TempleArt v-else-if="arts[block.id] === 'temple'" />
              <LabyrinthArt v-else />
              <svg class="guide-figure__frame" viewBox="0 0 230 300" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 300V113C2 52 52 2 115 2s113 50 113 111v187" />
                <path class="guide-figure__inner" d="M10 300V115C10 58 57 10 115 10s105 48 105 105v185" />
              </svg>
            </span>
          </figure>

          <div v-else-if="block.id === 'finishes'" class="guide-cards">
            <figure v-for="finish in finishes" :key="finish.key" class="guide-cards__item">
              <GameCard :card="finish.card" :owned="true" :show-flavour="false" preview-only />
              <figcaption>{{ t(`guide.figures.${finish.key}`) }}</figcaption>
            </figure>
          </div>

          <div v-else-if="block.id === 'vault'" class="guide-cards">
            <figure v-if="prism" class="guide-cards__item">
              <GameCard :card="prism" :owned="true" :show-flavour="false" preview-only />
              <figcaption>{{ t('guide.figures.owned') }}</figcaption>
            </figure>
            <figure v-if="missingExample" class="guide-cards__item">
              <MissingCardSlot :card="missingExample" />
              <figcaption>{{ t('guide.figures.missing') }}</figcaption>
            </figure>
          </div>

          <section v-else-if="block.id === 'hints'" class="guide-doors" :aria-label="t('guide.hints.title')">
            <div v-for="(ascendancy, n) in ascendancies" :key="ascendancy.id" class="guide-doors__door" :style="{ '--hue': ascendancy.hue }">
              <span class="guide-doors__arch" aria-hidden="true">
                <span class="guide-doors__leaves" />
                <span class="guide-doors__medallion"><AscendancyEmblem :id="ascendancy.id" :size="96" fluid /></span>
              </span>
              <b>{{ t('guide.hints.door', { number: n + 1 }) }}</b>
              <p>« {{ t(ascendancy.hintKey) }} »</p>
            </div>
          </section>
        </template>

        <nav class="guide__pager">
          <NuxtLink v-if="previous" :to="pathOf(previous.page)" class="guide__pager-link">
            <small>← {{ t('guide.ui.previous') }}</small>{{ titleOf(previous.page) }}
          </NuxtLink>
          <span v-else />
          <NuxtLink v-if="next" :to="pathOf(next.page)" class="guide__pager-link guide__pager-link--next">
            <small>{{ t('guide.ui.next') }} →</small>{{ titleOf(next.page) }}
          </NuxtLink>
        </nav>
      </article>

      <!-- The plan of the page -->
      <aside v-if="headings.length" class="guide__toc" :aria-label="t('guide.ui.toc')">
        <p class="guide__toc-title">{{ t('guide.ui.toc') }}</p>
        <a v-for="heading in headings" :key="heading.id" :href="`#${heading.id}`" :class="{ 'is-current': reading === heading.id }">{{ t(heading.key) }}</a>
      </aside>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.guide {
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr) 190px;
  gap: 40px;
  width: min(1320px, 100% - 48px);
  margin: 0 auto 60px;
  padding-top: 24px;
  font-family: "Crimson Text", Georgia, serif;
}

/* The sidebar */
.guide__side { position: sticky; top: calc(var(--vault-sticky-top, 100px) + 12px); align-self: start; max-height: calc(100vh - var(--vault-sticky-top, 100px) - 24px); overflow-y: auto; scrollbar-width: thin; }
.guide__fold { display: none; }
.guide__nav { display: grid; gap: 4px; padding: 14px; border: 1px solid rgba(120, 90, 60, 0.3); border-radius: 4px; background: linear-gradient(180deg, rgba(26, 22, 19, 0.92), rgba(12, 10, 9, 0.92)); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35); }
.guide__search { display: flex; align-items: center; gap: 8px; height: 38px; margin-bottom: 10px; padding: 0 12px; border: 1px solid rgba(70, 60, 50, 0.6); border-radius: 3px; background: #0b0a09; color: #7d7263; }
.guide__search:focus-within { border-color: rgba(201, 122, 58, 0.7); }
.guide__search svg { flex: none; width: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; }
.guide__search input { flex: 1; min-width: 0; border: 0; background: none; color: #e6dccb; font: 1.02rem "Crimson Text", serif; outline: none; }
.guide__search input::placeholder { color: #7d7263; font-style: italic; }
.guide__tree { display: grid; gap: 2px; }
.guide__group-title { display: flex; align-items: center; gap: 8px; width: 100%; margin: 0; padding: 7px 6px; border: 0; background: none; color: #cdbfa8; font: 700 0.8rem "Cinzel", serif; letter-spacing: 0.08em; text-align: left; text-transform: uppercase; cursor: pointer; }
.guide__group-title:hover, .guide__group-title:focus-visible { color: #f0cf9a; outline: none; }
.guide__group.is-open .guide__group-title { color: #f0cf9a; }
.guide__caret { flex: none; width: 10px; height: 10px; fill: none; stroke: #8f7a62; stroke-width: 1.6; transition: transform 0.2s ease; }
.guide__group.is-open .guide__caret { transform: rotate(90deg); }
.guide__pages { display: grid; padding-bottom: 6px; }
.guide__page { display: block; margin-left: 15px; padding: 5px 10px; border-left: 1px solid rgba(120, 90, 60, 0.3); color: #a99a84; font-size: 1.02rem; text-decoration: none; transition: color 0.15s ease; }
.guide__page:hover, .guide__page:focus-visible { color: #f1e2cc; outline: none; }
.guide__page.is-current { border-left: 2px solid #c97a3a; background: rgba(201, 122, 58, 0.1); color: #f6e8d2; }
.guide__page small { display: block; color: #8f7a62; font: 600 0.62rem "Cinzel", serif; letter-spacing: 0.12em; text-transform: uppercase; }
.guide__results { display: grid; gap: 4px; }
.guide__results .guide__page { margin-left: 0; }
.guide__results-count { margin: 0 0 4px 4px; color: #8f8270; font-style: italic; }
.guide__cave { display: grid; gap: 6px; margin-top: 14px; padding-top: 14px; border-top: 1px solid rgba(120, 90, 60, 0.25); }
.guide__cave-title { margin: 0 0 2px 6px; color: #c97a3a; font: 700 0.7rem "Cinzel", serif; letter-spacing: 0.2em; text-transform: uppercase; }
.guide__social { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 8px 10px; border: 1px solid rgba(120, 90, 60, 0.25); border-radius: 3px; color: #e6dccb; font: 600 0.78rem "Cinzel", serif; text-decoration: none; transition: border-color 0.2s ease, background 0.2s ease; }
.guide__social:hover, .guide__social:focus-visible { background: rgba(201, 122, 58, 0.06); border-color: rgba(201, 122, 58, 0.5); outline: none; }
.guide__social small { color: #8f8270; font: italic 0.95rem "Crimson Text", serif; white-space: nowrap; }
.guide__social--twitch { border-left: 3px solid #9146ff; }
.guide__social--youtube { border-left: 3px solid #e0302a; }
.guide__social--pdf { border-left: 3px solid #c97a3a; }

/* The article */
.guide__article { min-width: 0; padding-top: 6px; }
.guide__crumbs { margin: 0; color: #8f8270; font: 600 0.72rem "Cinzel", serif; letter-spacing: 0.12em; text-transform: uppercase; }
.guide__crumbs a { color: #a99a84; text-decoration: none; }
.guide__crumbs a:hover { color: #f0b06a; }
.guide__crumbs span { margin: 0 6px; color: #5d5347; }
.guide__title { margin: 8px 0 10px; color: #f6e8d2; font: 700 clamp(1.8rem, 3vw, 2.3rem) / 1.1 "Cinzel", serif; letter-spacing: 0.03em; }
.guide__lede { max-width: 68ch; margin: 0 0 8px; color: #d8c8ad; font-size: 1.22rem; line-height: 1.45; }
.guide__h2 { margin: 30px 0 12px; padding-bottom: 6px; border-bottom: 1px solid rgba(120, 90, 60, 0.25); color: #f0cf9a; font: 700 1.25rem "Cinzel", serif; letter-spacing: 0.04em; scroll-margin-top: calc(var(--vault-sticky-top, 100px) + 20px); }
.guide__p, .guide__list, .guide__steps { max-width: 68ch; color: #cdbfa8; font-size: 1.12rem; line-height: 1.5; }
.guide__p { margin: 0 0 12px; }
.guide__p b, .guide__list b, .guide__steps b, .guide__note b { color: #f0cf9a; font-weight: 700; }
.guide__list { margin: 0 0 14px; padding-left: 1.25rem; list-style: none; }
.guide__list li { position: relative; margin: 6px 0; }
.guide__list li::before { content: ""; position: absolute; top: 0.62em; left: -1.05rem; width: 6px; height: 6px; transform: rotate(45deg); background: #c97a3a; box-shadow: 0 0 6px rgba(201, 122, 58, 0.5); }
.guide__steps { margin: 0 0 14px; padding: 0; list-style: none; counter-reset: step; }
.guide__steps li { position: relative; margin: 10px 0; padding-left: 2.6rem; counter-increment: step; }
.guide__steps li::before { content: counter(step); position: absolute; top: 0.05em; left: 0; display: grid; place-items: center; width: 1.8rem; height: 1.8rem; border: 1px solid rgba(201, 122, 58, 0.55); border-radius: 50%; background: radial-gradient(circle, #241d17, #0c0a08); color: #f0cf9a; font: 700 0.85rem "Cinzel", serif; }
.guide__note { display: flex; align-items: flex-start; gap: 14px; max-width: 68ch; margin: 18px 0; padding: 14px 18px; border: 1px solid rgba(201, 122, 58, 0.35); border-left: 3px solid #c97a3a; border-radius: 3px; background: rgba(201, 122, 58, 0.06); color: #d8c8ad; font-size: 1.08rem; line-height: 1.4; }
.guide__note-gem { flex: none; width: 9px; height: 9px; margin-top: 0.45em; transform: rotate(45deg); background: radial-gradient(circle at 35% 35%, #ffd793, #b9773a); box-shadow: 0 0 8px rgba(240, 176, 106, 0.7); }
.guide__action { margin: 18px 0; }
.guide__goto { margin: 10px 0; }
.guide__goto a { color: #f0b06a; font: 600 0.85rem "Cinzel", serif; letter-spacing: 0.06em; text-decoration: none; }
.guide__goto a:hover, .guide__goto a:focus-visible { color: #ffd793; text-decoration: underline; text-underline-offset: 3px; outline: none; }

.guide__table { width: 100%; max-width: 760px; margin: 4px 0 14px; border-collapse: collapse; color: #cdbfa8; font-size: 1.08rem; }
.guide__table th { padding: 8px 10px; border-bottom: 1px solid rgba(120, 90, 60, 0.35); color: #8f8270; font: 700 0.68rem "Cinzel", serif; letter-spacing: 0.14em; text-align: left; text-transform: uppercase; }
.guide__table td { padding: 10px; border-bottom: 1px solid rgba(120, 90, 60, 0.15); vertical-align: top; }
.guide__table td:first-child { width: 220px; color: #f1e2cc; white-space: nowrap; }
.guide__table code { color: #f0cf9a; font: 600 0.95rem ui-monospace, "Cascadia Code", monospace; }
.guide__table td { vertical-align: middle; }
.guide__issue { display: inline-flex; align-items: center; gap: 12px; }

.guide__pager { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 44px; }
.guide__pager-link { display: grid; gap: 2px; padding: 14px 16px; border: 1px solid rgba(120, 90, 60, 0.3); border-radius: 3px; color: #f1e2cc; font: 600 1rem "Cinzel", serif; text-decoration: none; transition: border-color 0.2s ease, background 0.2s ease; }
.guide__pager-link:hover, .guide__pager-link:focus-visible { border-color: rgba(201, 122, 58, 0.6); background: rgba(201, 122, 58, 0.05); outline: none; }
.guide__pager-link--next { text-align: right; }
.guide__pager small { color: #8f8270; font: italic 0.95rem "Crimson Text", serif; }

/* The plan of the page */
.guide__toc { position: sticky; top: calc(var(--vault-sticky-top, 100px) + 12px); align-self: start; display: grid; gap: 6px; padding-left: 14px; border-left: 1px solid rgba(120, 90, 60, 0.25); }
.guide__toc-title { margin: 0 0 4px; color: #8f8270; font: 700 0.68rem "Cinzel", serif; letter-spacing: 0.16em; text-transform: uppercase; }
.guide__toc a { color: #a99a84; font-size: 1rem; text-decoration: none; transition: color 0.15s ease; }
.guide__toc a:hover { color: #f1e2cc; }
.guide__toc a.is-current { color: #f0b06a; }

/* Widget: the Collecteur in his niche */
.guide-hero { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 2.5rem; margin: 18px 0 8px; }
.guide-hero__niche {
  position: relative;
  isolation: isolate;
  display: grid;
  place-items: center;
  width: 210px;
  height: 270px;
  overflow: hidden;
  border-radius: 105px 105px 6px 6px / 90px 90px 6px 6px;
  background: radial-gradient(ellipse 70% 55% at 50% 45%, rgba(175, 96, 37, 0.2), transparent 70%), linear-gradient(180deg, #17140f, #0a0908);
  box-shadow: inset 0 0 0 1px #000, inset 0 0 0 7px #0f0d0b, inset 0 0 0 8px rgba(175, 110, 55, 0.55), inset 0 18px 40px rgba(0, 0, 0, 0.8), 0 20px 40px rgba(0, 0, 0, 0.7);
}
.guide-hero__glow { position: absolute; bottom: 12%; width: 70%; height: 22%; border-radius: 50%; background: radial-gradient(ellipse, rgba(255, 110, 30, 0.35), transparent 70%); filter: blur(10px); }
.guide-hero__bear { position: relative; width: 72%; filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.8)); transition: transform 0.5s ease; }
.guide-hero__niche:hover .guide-hero__bear { transform: translateY(-4px) rotate(-3deg); }
.guide-hero__kicker { margin: 0 0 0.5rem; color: var(--bronze-light, #c9a26b); font: 700 0.6875rem "Cinzel", serif; letter-spacing: 0.18em; text-transform: uppercase; }
.guide-hero__title { margin: 0; color: #ece3d3; font: 700 clamp(1.9rem, 3.4vw, 2.6rem) / 1.05 "Cinzel", serif; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5); }
.guide-hero__title em { display: block; margin-top: 0.2rem; color: #c97a3a; font: 400 0.6em "Crimson Text", serif; }
.guide-hero__fleuron { --orn-width: 200px; margin: 0.9rem 0 1rem; opacity: var(--orn-opacity); }
.guide-hero__lead { margin: 0; color: var(--text-body, #cdbfa8); font-size: 1.2rem; line-height: 1.55; }
.guide-hero__glory { margin: 0.6rem 0 0; color: #c9a227; font-size: 1.15rem; font-style: italic; }
.guide-hero__cta { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.4rem; }

/* Widget: the word of Izaro */
.guide-quote { display: grid; justify-items: center; gap: 0.5rem; max-width: 640px; margin: 44px auto 0; text-align: center; }
.guide-quote__seal { width: 120px; height: 68px; }
.guide-quote blockquote { margin: 0.5rem 0 0; color: #e2d4ba; font: italic 1.35rem/1.4 "Crimson Text", serif; }
.guide-quote figcaption { color: #c97a3a; font: 600 0.8rem "Cinzel", serif; letter-spacing: 0.12em; }
.guide-quote p { margin: 0.75rem 0 0; color: var(--text-dim, #a99a84); font-size: 1.05rem; white-space: pre-line; }

/* Widget: the four tiers */
.guide-tiers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; max-width: 760px; margin: 14px 0 18px; padding: 0; list-style: none; }
.guide-tiers__row { --tier: 178, 174, 178; display: grid; grid-template-columns: auto auto 1fr; grid-template-rows: auto auto; align-items: center; column-gap: 10px; padding: 12px 14px; border: 1px solid rgba(var(--tier), 0.22); border-radius: 3px; background: linear-gradient(100deg, rgba(var(--tier), 0.1), transparent 70%); }
.guide-tiers__row--t0 { --tier: 222, 176, 72; }
.guide-tiers__row--t1 { --tier: 182, 151, 230; }
.guide-tiers__row--t2 { --tier: 128, 177, 213; }
/* a card back of the site, edged in the colour of its tier */
.guide-tiers__back { grid-row: span 2; position: relative; display: grid; place-items: center; width: 38px; aspect-ratio: 2.5 / 3.5; margin-right: 4px; border: 1px solid rgba(var(--tier), 0.75); border-radius: 4px; background: radial-gradient(ellipse at 50% 45%, #2a1d14, #0d0907 75%); box-shadow: 0 0 10px rgba(var(--tier), 0.35), inset 0 0 0 2px #0d0907, inset 0 0 0 3px rgba(var(--tier), 0.35); }
.guide-tiers__back img { width: 64%; opacity: 0.85; filter: drop-shadow(0 1px 2px #000); }
.guide-tiers__row b { color: rgb(var(--tier)); font: 700 1rem "Cinzel", serif; letter-spacing: 0.06em; }
.guide-tiers__name { color: #f1e2cc; font: 600 0.95rem "Cinzel", serif; }
.guide-tiers__count { grid-column: 2 / -1; color: #a99a84; font-size: 1rem; }

/* Widget: an illustration of « Jouer », framed as in the menu, beside the text */
.guide-figure { float: right; width: 200px; margin: 6px 0 16px 28px; shape-outside: inset(0 round 100px 100px 0 0); }
.guide-figure__arch { position: relative; display: block; width: 200px; height: 261px; overflow: hidden; clip-path: inset(0 round 50% 50% 0 0 / 37.7% 37.7% 0 0); background: #0b0908; box-shadow: 0 18px 40px rgba(0, 0, 0, 0.6); }
.guide-figure__arch > :first-child { position: absolute; inset: 0; }
.guide-figure__frame { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; }
.guide-figure__frame path { stroke: #c9a26b; stroke-width: 3; }
.guide-figure__frame .guide-figure__inner { stroke: rgba(240, 207, 154, 0.35); stroke-width: 1; }
.guide__h2, .guide__note { overflow: hidden; }

/* Widget: real cards of the site, side by side */
.guide-cards { display: flex; flex-wrap: wrap; gap: 26px; margin: 18px 0 22px; }
.guide-cards__item { display: grid; justify-items: center; gap: 10px; width: 170px; margin: 0; }
.guide-cards__item figcaption { color: #cdbfa8; font: 600 0.75rem "Cinzel", serif; letter-spacing: 0.12em; text-align: center; text-transform: uppercase; }

/* Widget: the four sealed doors and their hints */
.guide-doors { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; max-width: 820px; margin: 16px 0 18px; }
.guide-doors__door { display: grid; justify-items: center; gap: 6px; text-align: center; }
/* each door: a stone arch, two iron leaves, the emblem of its ascendancy on a medallion over them */
.guide-doors__arch {
  position: relative; display: block; width: 104px; height: 138px; border-radius: 52px 52px 4px 4px;
  background: url("/textures/stone.webp") center / 90px, linear-gradient(180deg, #6e5440, #33241a);
  background-blend-mode: multiply;
  box-shadow: inset 0 0 0 1px #000, inset 0 2px 0 rgba(255, 220, 180, 0.2), 0 12px 24px rgba(0, 0, 0, 0.6);
}
.guide-doors__leaves {
  position: absolute; inset: 12px 12px 0; border-radius: 40px 40px 0 0;
  background: url("/textures/iron.webp") center / 70px, linear-gradient(180deg, #4a3426, #1c130c);
  background-blend-mode: multiply;
  box-shadow: inset 0 0 0 1px #000, inset 0 0 0 2.5px #9a6638, inset 0 10px 18px rgba(0, 0, 0, 0.7);
}
.guide-doors__leaves::after { content: ""; position: absolute; top: 4px; bottom: 0; left: 50%; width: 1px; background: #050302; }
.guide-doors__medallion {
  position: absolute; top: 22px; left: 50%; display: grid; place-items: center; width: 64px; height: 64px; padding: 6px; box-sizing: border-box;
  border-radius: 50%; transform: translateX(-50%);
  background: radial-gradient(circle, #241a12, #0d0907 70%);
  box-shadow: 0 0 0 1px #000, 0 0 0 3px #a8743f, 0 0 0 4px #000, 0 0 16px color-mix(in srgb, var(--hue) 45%, transparent);
}
.guide-doors__medallion :deep(svg) { width: 100%; height: 100%; filter: drop-shadow(0 1px 2px #000); }
.guide-doors__door b { color: #f0cf9a; font: 700 0.75rem "Cinzel", serif; letter-spacing: 0.12em; text-transform: uppercase; }
.guide-doors__door p { min-height: 3.9em; margin: 0; color: #cdbfa8; font-size: 1.02rem; font-style: italic; line-height: 1.3; }

@media (max-width: 1199px) {
  .guide { grid-template-columns: 250px minmax(0, 1fr); gap: 32px; }
  .guide__toc { display: none; }
}

@media (max-width: 899px) {
  .guide { grid-template-columns: minmax(0, 1fr); gap: 18px; width: min(100% - 28px, 720px); }
  .guide__side { position: relative; top: 0; max-height: none; overflow: visible; }
  .guide__fold { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; width: 100%; padding: 10px 14px; border: 1px solid rgba(120, 90, 60, 0.35); border-radius: 4px; background: linear-gradient(180deg, rgba(26, 22, 19, 0.95), rgba(12, 10, 9, 0.95)); color: #f0cf9a; font: 700 0.75rem "Cinzel", serif; letter-spacing: 0.14em; text-align: left; text-transform: uppercase; cursor: pointer; }
  .guide__fold small { overflow: hidden; color: #a99a84; font: italic 0.98rem "Crimson Text", serif; letter-spacing: 0; text-overflow: ellipsis; text-transform: none; white-space: nowrap; }
  .guide__fold svg { width: 12px; height: 12px; fill: none; stroke: #c97a3a; stroke-width: 1.6; transition: transform 0.2s ease; }
  .guide__fold[aria-expanded="true"] svg { transform: rotate(180deg); }
  .guide__nav { display: none; margin-top: 8px; }
  .guide__nav.is-open { display: grid; }
  .guide-hero { grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 1.5rem; text-align: center; }
  .guide-hero__fleuron { margin-right: auto; margin-left: auto; }
  .guide-hero__cta { justify-content: center; }
  .guide-tiers { grid-template-columns: minmax(0, 1fr); }
  .guide-doors { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .guide__table td:first-child { width: auto; white-space: normal; }
}

@media (prefers-reduced-motion: reduce) {
  .guide-hero__bear, .guide__caret { transition: none; }
}
</style>
