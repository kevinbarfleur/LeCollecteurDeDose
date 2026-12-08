<script setup lang="ts">
import { afterVaal, noBallsPoints, noBallsStatus, type NoBallsClock } from '~/utils/noBalls';

if (!import.meta.dev) throw createError({ statusCode: 404 });
useHead({ title: 'Vaal or No Balls · Atelier jouable' });

// Scénario du prototype Hideout : la première ouverture remonte à 68 heures.
const clock = ref<NoBallsClock>({ points: 68, at: 0, open: true });
const elapsed = ref(0);
const offset = ref(0);
let started = 0;
let timer: ReturnType<typeof setInterval>;
function tick() { elapsed.value = Date.now() - started + offset.value; }
onMounted(() => {
  started = Date.now();
  timer = setInterval(tick, 1000);
});
onBeforeUnmount(() => clearInterval(timer));

const { t } = useI18n();
const points = computed(() => noBallsPoints(clock.value, elapsed.value));
const status = computed(() => noBallsStatus(t, points.value, clock.value.open));
const preview = computed(() => noBallsStatus(t, afterVaal(points.value), clock.value.open));
const foilT2 = (multiplier: number) => (8 * multiplier).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %';
const delay = computed(() => {
  const minutes = status.value.minutesToNext;
  if (!clock.value.open) return 'Progression en pause';
  if (minutes === null) return points.value >= 100 ? 'Maximum atteint' : 'Dernier palier atteint';
  return `Prochain niveau dans ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
});

const card = { name: 'Beacon of Azis', image: '/catalog/art/d57f2c73964482253d1c3ee6f0f08b08cb025682750f6248d3e288657ed04b82.webp' };
const copies = ref(2);
const orbs = ref(12);
const choosing = ref(false);
const destroy = ref(true);
const verdict = ref('');
const canOffer = computed(() => clock.value.open && copies.value > 0 && orbs.value > 0);

function advance(hours: number) {
  offset.value += hours * 3_600_000;
  tick();
}
function toggleAltar() {
  tick();
  clock.value = { points: points.value, at: elapsed.value, open: !clock.value.open };
  choosing.value = false;
}
function confirmOffer() {
  if (!choosing.value || !canOffer.value) return;
  tick();
  const before = status.value;
  clock.value = { points: afterVaal(points.value), at: elapsed.value, open: true };
  orbs.value--;
  if (destroy.value) copies.value--;
  verdict.value = `${destroy.value ? 'Carte détruite.' : 'Carte intacte.'} ${before.points} → ${status.value.points} points · ${before.label} → ${status.value.label}.`;
  choosing.value = false;
}
function restart(points: number) {
  started = Date.now();
  elapsed.value = offset.value = 0;
  clock.value = { points, at: 0, open: true };
  copies.value = 2;
  orbs.value = 12;
  choosing.value = false;
  destroy.value = true;
  verdict.value = '';
}
</script>

<template>
  <main class="workshop">
    <header>
      <p class="kicker">Le Collecteur de Dose · Atelier local</p>
      <h1>Vaal or No Balls</h1>
      <p>Ton doublon prend la poussière. Est-ce que tu le gardes, ou est-ce que tu le Vaal ?</p>
    </header>

    <section class="panel" aria-labelledby="coffre">
      <p class="kicker">01 / Mon Coffre</p>
      <h2 id="coffre">{{ status.label }} · {{ status.points }}/100</h2>
      <progress :value="status.points" max="100" aria-label="Points de No Balls" />
      <p>{{ delay }}. Chance foil d’une T2 en booster : <strong>{{ foilT2(status.multiplier) }}</strong> (base 8 %).</p>
    </section>

    <section class="panel" aria-labelledby="altar">
      <p class="kicker">02 / Autel d’essai</p>
      <div class="relic">
        <img :src="card.image" alt="" width="68" height="80">
        <div>
          <h2 id="altar">{{ card.name }}</h2>
          <p>T2 standard · {{ copies }} exemplaire(s) · {{ orbs }} orbe(s) en réserve</p>
        </div>
      </div>
      <p v-if="!clock.open">L’Autel est fermé. Le malus est suspendu.</p>
      <p v-else-if="!copies">Plus de carte à risquer. En saison, <code>!boosters</code> ouvre tous tes boosters disponibles.</p>
      <p v-else-if="!orbs">Réserve vide. En saison, <code>!vaals</code> permet de réclamer des orbes.</p>
      <template v-else-if="choosing">
        <p><strong>{{ status.points }} → {{ preview.points }} points</strong> · {{ status.label }} → {{ preview.label }}.<br>
          Chance foil T2 après le rituel : {{ foilT2(preview.multiplier) }}. Coût : 1 orbe, même si la carte casse.</p>
        <p v-if="copies === 1"><strong>C’est ton dernier exemplaire.</strong></p>
        <button type="button" class="primary" @click="confirmOffer">Confirmer · Utiliser 1 orbe</button>
        <button type="button" @click="choosing = false">Annuler</button>
      </template>
      <button v-else type="button" class="primary" @click="choosing = true">{{ copies > 1 ? 'Choisir ce doublon' : 'Choisir cette carte' }}</button>
      <p role="status" class="verdict">{{ verdict }}</p>
    </section>

    <section class="controls" aria-label="Commandes de simulation">
      <p class="kicker">Banc d’essai · Données fictives</p>
      <p>+1 point par heure ouverte, −25 par Vaal. L’horloge tourne aussi entre deux clics.</p>
      <button type="button" @click="advance(1)">+1 h</button>
      <button type="button" @click="advance(24)">+24 h</button>
      <button type="button" @click="toggleAltar">{{ clock.open ? 'Fermer' : 'Rouvrir' }} l’Autel</button>
      <label>Issue simulée
        <select v-model="destroy"><option :value="true">Carte détruite</option><option :value="false">Carte intacte</option></select>
      </label>
      <button type="button" @click="restart(0)">Premier booster · 0 point</button>
      <button type="button" @click="restart(68)">Rejouer le doublon · 68 points</button>
    </section>
  </main>
</template>

<style scoped>
.workshop { max-width: 760px; margin: auto; padding: 2rem 1rem 4rem; color: #eee3d2; }
.workshop header, .panel, .controls { margin-bottom: 1rem; }
.panel, .controls { background: #211b17; border: 1px solid #66503a; border-radius: .5rem; padding: 1.25rem; }
.controls { background: #161413; border-style: dashed; }
.kicker { color: #e4b575; text-transform: uppercase; letter-spacing: .12em; font-size: .8rem; }
h1, h2 { font-family: Georgia, serif; margin: .25rem 0; }
h1 { font-size: clamp(2.2rem, 6vw, 3.5rem); }
h2 { font-size: 1.55rem; }
p { margin: .5rem 0; }
progress { display: block; width: 100%; height: .8rem; margin: .8rem 0; accent-color: #db966d; }
.relic { display: flex; align-items: center; gap: 1rem; }
.relic img { object-fit: contain; }
button, select { background: #332920; color: #f0e1ce; border: 1px solid #846d54; border-radius: .25rem; padding: .5rem .75rem; margin: .25rem .25rem .25rem 0; }
button.primary { background: #d7af7b; color: #21170d; font-weight: 700; }
button:focus-visible, select:focus-visible { outline: 2px solid #fbe2a7; outline-offset: 2px; }
.controls label { display: block; }
.verdict:not(:empty) { border-left: 2px solid #a9c5a5; color: #c9dfc3; padding-left: .75rem; }
</style>
