<script setup lang="ts">
// Working page for the redesign of the Marché (sprint-001): every offer is a trade ticket, the card
// you receive facing the duplicates you can give, picked right there. Your stall is a column of five
// slots beside the market. Scenes (/atelier-marche-v2): ?scene=etal (default), balance (the confirmation), poser (putting
// a duplicate up), ferme (the registry is not reached yet). Mock data, development only.
import type { Card, CardTier } from '~/types/card'
import { seasonCards } from '~/utils/staticCardCatalog'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Le Marché · Atelier' })

const route = useRoute()
const scene = computed(() => String(route.query.scene ?? 'etal'))

const pool = (tier: CardTier) => seasonCards.filter(card => card.tier === tier && card.gameData?.img
  && !/missing|\.gif$/i.test(card.gameData.img) && !/dose|golden mask/i.test(card.itemClass ?? ''))
const pick = (tier: CardTier, index: number) => ({ ...pool(tier)[index]!, foil: false }) as Card

type Ticket = { id: string, login: string, card: Card, days: number, give: Array<{ card: Card, copies: number }>, why?: string }
const tickets: Ticket[] = [
  { id: 'a', login: 'mirage_qc', card: pick('T1', 2), days: 6, give: [{ card: pick('T1', 7), copies: 2 }] },
  { id: 'b', login: 'Doseur_Fou', card: pick('T2', 1), days: 7, give: [{ card: pick('T2', 9), copies: 3 }, { card: pick('T2', 12), copies: 2 }, { card: pick('T2', 15), copies: 4 }] },
  { id: 'c', login: 'kalandra77', card: pick('T3', 4), days: 3, give: [{ card: pick('T3', 10), copies: 4 }, { card: pick('T3', 13), copies: 2 }] },
  { id: 'd', login: 'Doseur_Fou', card: pick('T0', 1), days: 5, give: [], why: 'Il te faut un doublon T0 que Doseur_Fou n’a pas encore. Tu n’as aucun doublon T0.' },
  { id: 'e', login: 'orangusflagellumfidei', card: pick('T2', 3), days: 1, give: [], why: 'orangusflagellumfidei a déjà chacun de tes doublons T2.' },
]
const chosen = reactive<Record<string, number>>({ a: 0, b: 1 })
const tierFilter = ref<'all' | CardTier>('all')
const onlyFitting = ref(false)
const shown = computed(() => tickets.filter(ticket => (tierFilter.value === 'all' || ticket.card.tier === tierFilter.value)
  && (!onlyFitting.value || ticket.give.length)))

const mine = [{ card: pick('T3', 10), days: 6 }]
const duplicates = [
  { card: pick('T1', 7), copies: 2 }, { card: pick('T2', 9), copies: 3 }, { card: pick('T2', 12), copies: 2 },
  { card: pick('T2', 15), copies: 4 }, { card: pick('T3', 10), copies: 4 }, { card: pick('T3', 13), copies: 2 },
]
const locked = computed(() => scene.value === 'ferme')
const balanceOpen = ref(scene.value === 'balance')
const posing = ref(scene.value === 'poser')
const posingTier = ref<'all' | CardTier>('all')
const posingChoice = ref(1)
const balance = { give: tickets[1]!.give[1]!, get: tickets[1]! }
const art = (card: Card) => card.gameData?.img ?? ''
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide market">
      <RunicHeader title="Le Marché" subtitle="Tes doublons contre ceux des autres. Même rang, pas d’arnaque." class="market__header" />

      <!-- How it works, in three gestures, and where the player stands today -->
      <RunicBox padding="md" class="market__how">
        <div class="market__how-row">
        <ol class="market__steps">
          <li><span class="market__step-mark">I</span><div><b>Pose un doublon</b><span>Une carte que tu as en double part sur l’étal. Tu gardes toujours un exemplaire.</span></div></li>
          <li><span class="market__step-mark">II</span><div><b>Un exilé le prend</b><span>Il te donne en échange un de ses doublons du même rang, une carte que tu n’as pas.</span></div></li>
          <li><span class="market__step-mark">III</span><div><b>Chacun y gagne</b><span>L’échange est immédiat : une carte de plus au Registre, des deux côtés.</span></div></li>
        </ol>
        <dl class="market__ledger">
          <div><dt>Échanges du jour</dt><dd>1<small>/3</small></dd></div>
          <div><dt>Ton étal</dt><dd>1<small>/5</small></dd></div>
          <div :class="{ 'is-short': locked }"><dt>Registre</dt><dd>{{ locked ? 12 : 30 }}<small> %</small></dd></div>
        </dl>
        </div>
      </RunicBox>

      <div v-if="locked" class="market__locked" role="status">
        <span class="market__locked-seal">✦</span>
        <div>
          <b>Le Marché s’ouvre à 25 % du Registre.</b>
          <span>Tu en es à 12 %. Ouvre tes boosters et passe à l’Autel : il te manque 57 cartes différentes. Tu peux déjà regarder l’étal.</span>
        </div>
      </div>

      <div class="market__layout">
        <!-- The stall of the others -->
        <section class="market__main" aria-label="L’étal">
          <header class="market__bar">
            <h2 class="market__title">L’étal <small>{{ shown.length }} offres</small></h2>
            <RunicRadio v-model="tierFilter" size="sm" aria-label="Rang"
              :options="[{ value: 'all', label: 'Tous' }, { value: 'T0', label: 'T0', color: 't0' }, { value: 'T1', label: 'T1', color: 't1' }, { value: 'T2', label: 'T2', color: 't2' }, { value: 'T3', label: 'T3', color: 't3' }]" />
            <label class="market__toggle"><RunicRadio v-model="onlyFitting" :toggle="true" toggle-color="default" size="sm" /><span>Ce que je peux prendre</span></label>
          </header>

          <ul class="market__tickets">
            <li v-for="ticket in shown" :key="ticket.id" class="ticket" :class="{ 'is-closed': !ticket.give.length || locked }">
              <!-- What you receive -->
              <div class="ticket__get">
                <div class="ticket__card"><GameCard :card="ticket.card" :owned="true" :show-flavour="false" preview-only /></div>
                <div class="ticket__about">
                  <span class="ticket__kicker">Tu reçois</span>
                  <b class="ticket__name">{{ ticket.card.name }}</b>
                  <span class="ticket__tier" :class="`is-${ticket.card.tier.toLowerCase()}`">{{ ticket.card.tier }}</span>
                  <span class="ticket__who">de <b>{{ ticket.login }}</b> · encore {{ ticket.days }} j</span>
                  <span v-if="ticket.give.length" class="ticket__gain">Nouvelle au Registre</span>
                </div>
              </div>

              <div class="ticket__hinge" aria-hidden="true">
                <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" /><path d="M14 19 H32 M28 14 L33 19 L28 24 M34 29 H16 M20 24 L15 29 L20 34" /></svg>
              </div>

              <!-- What you give: your fitting duplicates, picked here -->
              <div class="ticket__give">
                <span class="ticket__kicker">Tu donnes</span>
                <div v-if="ticket.give.length" class="ticket__choices" role="radiogroup" :aria-label="`Ton doublon pour ${ticket.card.name}`">
                  <button v-for="(option, index) in ticket.give" :key="option.card.uid" type="button" role="radio" class="choice"
                    :aria-checked="chosen[ticket.id] === index" :class="{ 'is-chosen': chosen[ticket.id] === index }" @click="chosen[ticket.id] = index">
                    <img :src="art(option.card)" alt="" class="choice__art" />
                    <span class="choice__name">{{ option.card.name }}</span>
                    <span class="choice__keep">{{ option.copies }} → {{ option.copies - 1 }}</span>
                  </button>
                </div>
                <p v-else class="ticket__why">{{ ticket.why }}</p>
              </div>

              <div class="ticket__act">
                <RunicButton size="sm" :variant="ticket.give.length && !locked ? 'primary' : 'secondary'"
                  :disabled="!ticket.give.length || locked || chosen[ticket.id] === undefined">Échanger</RunicButton>
                <span v-if="ticket.give.length && !locked && chosen[ticket.id] === undefined" class="ticket__pick">Choisis ta carte</span>
              </div>
            </li>
          </ul>
        </section>

        <!-- Your stall: five slots -->
        <aside class="market__side">
          <RunicBox padding="md" class="stall">
            <h2 class="market__title">Ton étal <small>1/5</small></h2>
            <ul class="stall__slots">
              <li v-for="offer in mine" :key="offer.card.uid" class="slot slot--full">
                <img :src="art(offer.card)" alt="" class="slot__art" />
                <div class="slot__text"><b>{{ offer.card.name }}</b><span>{{ offer.card.tier }} · encore {{ offer.days }} j</span></div>
                <button type="button" class="slot__withdraw">Retirer</button>
              </li>
              <li v-for="n in 4" :key="n" class="slot slot--empty">
                <button type="button" :disabled="locked" @click="posing = true"><span>+</span> Poser un doublon</button>
              </li>
            </ul>
            <p class="stall__note">Une offre reste 7 jours. Sans preneur, ta carte revient.</p>
            <div class="stall__history">
              <p class="market__kicker">Tes derniers échanges</p>
              <p><b>Rampart Raptor</b> contre <b>{{ pick('T2', 6).name }}</b>, avec mirage_qc <span>· hier</span></p>
              <p><b>{{ pick('T3', 2).name }}</b> contre <b>{{ pick('T3', 8).name }}</b>, avec kalandra77 <span>· il y a 3 j</span></p>
            </div>
            <NuxtLink to="/guide" class="stall__guide">Toutes les règles du Marché</NuxtLink>
          </RunicBox>
        </aside>
      </div>

      <!-- The balance: the two cards, face to face, before the trade is done -->
      <RunicModal v-model="balanceOpen" title="Conclure l’échange" max-width="lg">
        <div class="balance">
          <figure class="balance__side">
            <figcaption><span class="ticket__kicker">Tu donnes</span><span class="balance__note">Il t’en restera {{ balance.give.copies - 1 }}</span></figcaption>
            <div class="balance__card"><GameCard :card="balance.give.card" :owned="true" :show-flavour="false" preview-only /></div>
          </figure>
          <div class="balance__beam" aria-hidden="true">
            <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="44" /><circle cx="60" cy="60" r="34" class="balance__inner" /><path d="M36 50 H80 M72 42 L82 50 L72 58 M84 70 H40 M48 62 L38 70 L48 78" /></svg>
            <span>{{ balance.get.card.tier }} contre {{ balance.give.card.tier }}</span>
          </div>
          <figure class="balance__side">
            <figcaption><span class="ticket__kicker">Tu reçois · de {{ balance.get.login }}</span><span class="balance__note balance__note--gain">+1 au Registre</span></figcaption>
            <div class="balance__card"><GameCard :card="balance.get.card" :owned="true" :show-flavour="false" preview-only /></div>
          </figure>
        </div>
        <p class="balance__fine">L’échange est immédiat et définitif. Il en reste 2 aujourd’hui.</p>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="balanceOpen = false">Annuler</RunicButton>
          <RunicButton variant="primary" size="sm">Conclure l’échange</RunicButton>
        </template>
      </RunicModal>

      <!-- Putting a duplicate up: the duplicates by tier, one click, one confirmation -->
      <RunicModal v-model="posing" title="Poser un doublon sur l’étal" max-width="lg">
        <div class="pose">
          <RunicRadio v-model="posingTier" size="sm" aria-label="Rang"
            :options="[{ value: 'all', label: 'Tous (6)' }, { value: 'T1', label: 'T1 (1)', color: 't1' }, { value: 'T2', label: 'T2 (3)', color: 't2' }, { value: 'T3', label: 'T3 (2)', color: 't3' }]" />
          <ul class="pose__grid">
            <li v-for="(duplicate, index) in duplicates.filter(d => posingTier === 'all' || d.card.tier === posingTier)" :key="duplicate.card.uid">
              <button type="button" class="pose__item" :class="{ 'is-chosen': posingChoice === index, 'is-up': index === 4 }" :disabled="index === 4" @click="posingChoice = index">
                <div class="pose__card"><GameCard :card="duplicate.card" :owned="true" :show-flavour="false" preview-only /></div>
                <span class="pose__count">{{ index === 4 ? 'Déjà sur l’étal' : `${duplicate.copies} exemplaires · tu en gardes ${duplicate.copies - 1}` }}</span>
              </button>
            </li>
          </ul>
          <p class="pose__summary">
            <b>{{ duplicates[posingChoice]!.card.name }}</b> part sur l’étal pour 7 jours. Un exilé pourra la prendre contre un de ses doublons {{ duplicates[posingChoice]!.card.tier }} que tu n’as pas.
          </p>
        </div>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="posing = false">Annuler</RunicButton>
          <RunicButton variant="primary" size="sm">Poser sur l’étal</RunicButton>
        </template>
      </RunicModal>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.market { padding-bottom: 4rem; }
.market__header { margin-bottom: 1.2rem; }
.market__kicker, .ticket__kicker { display: block; color: #c9925a; font: 700 .66rem "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }

.market__how { margin-bottom: 1.2rem; }
.market__how-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2rem; align-items: center; }
.market__steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.6rem; margin: 0; padding: 0; list-style: none; }
.market__steps li { display: grid; grid-template-columns: auto 1fr; gap: .8rem; align-items: start; }
.market__step-mark { display: grid; width: 2.4rem; height: 2.4rem; place-items: center; color: #f0cf9a; border: 1px solid rgba(201, 146, 90, .55); border-radius: 50%; background: radial-gradient(circle, rgba(175, 96, 37, .25), transparent 70%); font: 700 .9rem "Cinzel", serif; }
.market__steps b { display: block; color: var(--text-strong); font: 700 .95rem "Cinzel", serif; letter-spacing: .03em; }
.market__steps span { color: var(--text-dim); font: 1rem/1.3 "Crimson Text", serif; }
.market__ledger { display: flex; gap: .4rem; margin: 0; }
.market__ledger div { min-width: 6.4rem; padding: .5rem .8rem; text-align: center; background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .25); border-radius: 3px; }
.market__ledger div.is-short { border-color: rgba(220, 90, 60, .55); }
.market__ledger dt { color: var(--text-dim); font: 700 .58rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.market__ledger dd { margin: .15rem 0 0; color: var(--text-strong); font: 700 1.5rem "Cinzel", serif; }
.market__ledger small { color: var(--text-dim); font-size: .8rem; }

.market__locked { display: flex; gap: 1rem; align-items: center; margin-bottom: 1.2rem; padding: .9rem 1.2rem; color: #f0cf9a; background: linear-gradient(90deg, rgba(110, 30, 20, .45), rgba(20, 14, 12, .6)); border: 1px solid rgba(220, 90, 60, .45); border-radius: 3px; }
.market__locked-seal { color: #ff8a5c; font-size: 1.4rem; }
.market__locked b { display: block; font: 700 1rem "Cinzel", serif; }
.market__locked span { color: #e8d6c0; font: 1.02rem/1.3 "Crimson Text", serif; }

.market__layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 1.4rem; align-items: start; }
.market__bar { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; margin-bottom: .8rem; }
.market__title { margin: 0; color: var(--text-strong); font: 700 1.15rem "Cinzel", serif; letter-spacing: .06em; }
.market__title small { margin-left: .4rem; color: var(--text-dim); font: italic 400 .95rem "Crimson Text", serif; letter-spacing: 0; }
.market__toggle { display: flex; gap: .5rem; align-items: center; margin-left: auto; color: var(--text-dim); font: 1rem "Crimson Text", serif; }

.market__tickets { display: grid; gap: .7rem; margin: 0; padding: 0; list-style: none; }
.ticket { display: grid; grid-template-columns: 330px 56px minmax(0, 1fr) auto; gap: 1rem; align-items: center; padding: .8rem 1.2rem .8rem .8rem;
  background: linear-gradient(180deg, rgba(30, 24, 20, .92), rgba(16, 13, 11, .95)); border: 1px solid rgba(201, 146, 90, .22); border-radius: 4px; }
.ticket.is-closed { opacity: .62; }
.ticket__get { display: grid; grid-template-columns: 112px 1fr; gap: 1rem; align-items: center; }
.ticket__card { width: 215px; zoom: .52; }
.ticket__about { display: grid; gap: .22rem; justify-items: start; }
.ticket__name { color: var(--text-strong); font: 700 1.02rem/1.2 "Cinzel", serif; }
.ticket__tier { padding: 0 .45rem; color: #111; border-radius: 2px; font: 700 .7rem/1.5 "Cinzel", serif; }
.ticket__tier.is-t0 { background: var(--color-tier-t0); } .ticket__tier.is-t1 { background: #a493b8; } .ticket__tier.is-t2 { background: #84a2b5; } .ticket__tier.is-t3 { background: #8a8a8e; }
.ticket__who { color: var(--text-dim); font: .98rem "Crimson Text", serif; }
.ticket__who b { color: #e0d2bb; font-weight: 600; }
.ticket__gain { color: #9fd08a; font: italic .95rem "Crimson Text", serif; }
.ticket__hinge svg { width: 48px; height: 48px; fill: none; stroke: #c9925a; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.ticket__hinge circle { stroke: rgba(201, 146, 90, .45); fill: rgba(175, 96, 37, .12); }
.ticket__give { display: grid; gap: .45rem; }
.ticket__choices { display: flex; flex-wrap: wrap; gap: .55rem; }
.ticket__why { margin: 0; max-width: 30rem; color: #cbb89b; font: italic 1.02rem/1.3 "Crimson Text", serif; }
.choice { display: grid; grid-template-columns: 44px auto; grid-template-rows: auto auto; column-gap: .55rem; align-items: center; padding: .35rem .7rem .35rem .35rem; text-align: left;
  background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .25); border-radius: 3px; cursor: pointer; transition: border-color .2s, box-shadow .2s; }
.choice:hover { border-color: rgba(240, 176, 106, .6); }
.choice.is-chosen { border-color: #f0b06a; box-shadow: 0 0 0 1px #f0b06a, 0 0 14px rgba(240, 176, 106, .25); }
.choice__art { grid-row: 1 / 3; width: 44px; height: 44px; object-fit: contain; background: radial-gradient(circle, rgba(255, 255, 255, .06), transparent 70%); }
.choice__name { color: var(--text-strong); font: 700 .8rem "Cinzel", serif; }
.choice__keep { color: var(--text-dim); font: .9rem "Crimson Text", serif; }

.ticket__act { display: grid; justify-items: center; gap: .35rem; }
.ticket__pick { color: #c9925a; font: italic .95rem "Crimson Text", serif; }
.stall { position: sticky; top: 1rem; }
.stall__slots { display: grid; gap: .5rem; margin: .8rem 0; padding: 0; list-style: none; }
.slot { min-height: 64px; border-radius: 3px; }
.slot--full { display: grid; grid-template-columns: 52px 1fr auto; gap: .7rem; align-items: center; padding: .4rem .6rem; background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .35); }
.slot__art { width: 52px; height: 52px; object-fit: contain; }
.slot__text b { display: block; color: var(--text-strong); font: 700 .82rem "Cinzel", serif; }
.slot__text span { color: var(--text-dim); font: .92rem "Crimson Text", serif; }
.slot__withdraw { color: #d39a5f; background: none; border: 0; font: 700 .62rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; cursor: pointer; }
.slot--empty button { display: flex; width: 100%; height: 64px; gap: .5rem; align-items: center; justify-content: center; color: #c9925a; background: rgba(0, 0, 0, .18);
  border: 1px dashed rgba(201, 146, 90, .4); border-radius: 3px; font: 700 .72rem "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; cursor: pointer; }
.slot--empty button span { font-size: 1.1rem; }
.slot--empty button:disabled { opacity: .4; cursor: not-allowed; }
.stall__note { margin: 0 0 1rem; color: var(--text-dim); font: italic .98rem "Crimson Text", serif; }
.stall__history { display: grid; gap: .4rem; padding-top: .9rem; border-top: 1px solid rgba(201, 146, 90, .18); }
.stall__history p { margin: 0; color: var(--text-dim); font: .98rem/1.3 "Crimson Text", serif; }
.stall__history b { color: #e0d2bb; font-weight: 600; }
.stall__history span { color: #7f766a; }
.stall__guide { display: inline-block; margin-top: 1rem; color: #d39a5f; font: italic 1rem "Crimson Text", serif; }

.balance { display: grid; grid-template-columns: 1fr auto 1fr; gap: 1.6rem; align-items: center; padding: .4rem 1rem 0; }
.balance__side { display: grid; justify-items: center; gap: .7rem; margin: 0; }
.balance__side figcaption { display: grid; justify-items: center; gap: .2rem; }
.balance__card { width: 215px; zoom: .95; }
.balance__note { color: var(--text-dim); font: italic 1rem "Crimson Text", serif; }
.balance__note--gain { color: #9fd08a; }
.balance__beam { display: grid; justify-items: center; gap: .5rem; color: #c9925a; font: 700 .7rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.balance__beam svg { width: 110px; height: 110px; fill: none; stroke: #f0b06a; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.balance__beam circle { stroke: rgba(201, 146, 90, .5); fill: rgba(175, 96, 37, .12); }
.balance__beam .balance__inner { stroke: rgba(201, 146, 90, .25); fill: none; }
.balance__fine { margin: 1.2rem 0 0; color: var(--text-dim); font: italic 1rem "Crimson Text", serif; text-align: center; }

.pose { display: grid; gap: 1rem; }
.pose__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 1rem; margin: 0; padding: 0; list-style: none; }
.pose__item { display: grid; justify-items: center; gap: .5rem; width: 100%; padding: .5rem; background: none; border: 1px solid transparent; border-radius: 4px; cursor: pointer; }
.pose__item:hover { border-color: rgba(201, 146, 90, .45); }
.pose__item.is-chosen { border-color: #f0b06a; box-shadow: 0 0 0 1px #f0b06a, 0 0 18px rgba(240, 176, 106, .3); }
.pose__item.is-up { opacity: .45; cursor: not-allowed; }
.pose__item :deep(*) { pointer-events: none; }
.pose__card { width: 215px; zoom: .68; }
.pose__count { color: var(--text-dim); font: .95rem "Crimson Text", serif; }
.pose__summary { margin: 0; padding: .8rem 1rem; color: #e0d2bb; background: rgba(0, 0, 0, .3); border-left: 2px solid #c9925a; font: 1.05rem/1.35 "Crimson Text", serif; }
</style>
