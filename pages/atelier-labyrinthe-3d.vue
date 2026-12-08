<script setup lang="ts">
// Development lab of the Labyrinth: every 3D piece of the ascendancies, in one or two proposals,
// with buttons for each animation. ?piece=door&variant=stone&ascendancy=vaal_priest&finish=gold
import type { AscendancyId } from '~/types/ascendancy'
import LabStage from '~/components/labyrinth3d/LabStage.vue'
import AltarVaalSeal from '~/components/altar/AltarVaalSeal.vue'
import { ascendancies } from '~/utils/ascendancies'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Le Labyrinthe en 3D · laboratoire' })

type Piece = {
  id: string, name: string, about: string
  variants: { id: string, name: string, about: string }[]
  options?: ('ascendancy' | 'finish')[]
  actions: { id: string, label: string }[]
  load: (canvas: HTMLCanvasElement, query: Record<string, string>) => Promise<import('~/components/labyrinth3d/LabStage.vue').LabScene>
}

const pieces: Piece[] = [
  {
    id: 'door', name: 'La porte d’épreuve', about: 'Une porte de pierre taillée comme l’Autel. Fermée tant que l’exploit n’est pas accompli ; ouverte, elle ne montre que le noir. La traverser est une transition de page : l’Autel apparaît au loin, la caméra le rejoint et la page prend le relais.',
    variants: [
      { id: 'stone', name: 'Porte de pierre', about: 'Mur appareillé et frise de glyphes, arche au bandeau d’inscriptions incrustées de bronze et trois sceaux d’épreuve sertis de gemmes, battants creusés de panneaux à pans coupés et du losange de l’Autel.' },
    ],
    actions: [{ id: 'trial', label: 'Épreuve franchie' }, { id: 'open', label: 'Ouvrir la porte' }, { id: 'traverse', label: 'Traverser' }, { id: 'seal', label: 'Refermer' }],
    load: async canvas => (await (await import('~/utils/labyrinth3d/door')).createDoor(canvas, {
      seal: document.querySelector<SVGSVGElement>('.lab3d__seal-source svg.vaal-seal__stone'),
    })) as never,
  },
  {
    id: 'gambler', name: 'La machine du Gambler', about: 'Une partie tire une ligne de la vraie table de gains : la roue rend visible la chance, le suspense, puis le verdict.',
    variants: [
      { id: 'sun', name: 'La pierre du soleil', about: 'Une roue taillée comme l’Autel, en pierre du soleil : serpents de feu sur le bord, rayons solaires, cartouches creusés à la taille réelle de chaque chance avec leur nom incrusté de bronze, anneau des jours, soleil en spirale au cœur. Une lame d’obsidienne claque sur les tétons ; les gemmes du bord s’allument en ronde.' },
    ],
    actions: [{ id: 'spin', label: 'Jouer (vrai tirage)' }, { id: 'jackpot', label: 'Forcer le gros lot' }, { id: 'loss', label: 'Forcer une perte' }, { id: 'nothing', label: 'Forcer « rien »' }],
    load: async canvas => (await import('~/utils/labyrinth3d/gambler')).createGambler(canvas),
  },
  {
    id: 'karui', name: 'Le bouclier Karui', about: 'Un bouclier des ancêtres, sans limite de temps, qui tient jusqu’à la première menace : la carte reste, le bouclier tombe.',
    variants: [
      { id: 'steles', name: 'Les stèles des ancêtres', about: 'Deux stèles de pierre gravées comme l’Autel (l’emblème karui, une épine de jade, des korus, les dents du taniwha) et, entre elles, le bouclier de l’emblème en pounamu incrusté d’or, un jade taillé au cœur, deux plumes de huia. Levé : le jade monte les stèles, le feu des ancêtres s’allume, deux fils d’esprit rejoignent le bouclier qui s’élève, puis ses éclats de lumière s’assemblent en un grand bouclier devant toi. Une menace le brûle en rouge depuis le point d’impact et le fait voler en éclats.' },
    ],
    actions: [{ id: 'raise', label: 'Lever le bouclier' }, { id: 'raised', label: 'Déjà levé (retour sur la page)' }, { id: 'strike', label: 'Une menace frappe' }, { id: 'reset', label: 'Recommencer' }],
    load: async canvas => (await import('~/utils/labyrinth3d/karui')).createKarui(canvas),
  },
  {
    id: 'explorer', name: 'Le livre de runes', about: 'Des paquets de runes tirées au hasard, et des recettes qui consomment des runes pour un effet garanti sur une carte.',
    variants: [
      { id: 'grimoire', name: 'Le grimoire runique', about: 'Un lutrin de pierre gravée, un grimoire relié de cuir repoussé aux coins de bronze, des pages enluminées à l’encre et à la feuille d’or. Des pierres runiques taillées, au glyphe gravé et luisant, tournent au-dessus. Un paquet éclate et ses runes rejoignent l’orbite ; une recette les fait plonger dans le livre, les pages tournent, le cercle de la page s’allume et la carte s’élève, gardée.' },
    ],
    actions: [{ id: 'pack', label: 'Ouvrir un paquet' }, { id: 'craft', label: 'Graver une recette' }, { id: 'reset', label: 'Recommencer' }],
    load: async canvas => (await import('~/utils/labyrinth3d/explorer')).createExplorer(canvas),
  },
  {
    id: 'veneration', name: 'L’autel du Priest', about: 'La salle du Vaal Priest : rien à manipuler, son pouvoir agit à l’Autel. La scène montre la vénération de la Vaal Orb.',
    variants: [
      { id: 'altar', name: 'L’autel de vénération', about: 'Un autel à degrés de pierre sombre, le masque du grand prêtre gravé sur sa face, des runes de sang, du sang coulé de la table. Deux cornes de bronze noir y tiennent, sans la toucher, une seule Vaal Orb en lévitation. Un rayon rouge tombe de la voûte sur elle, bat comme un cœur et jette son ombre sur la table. Des bougies de cire rouge et noire, consumées, couvrent les marches.' },
    ],
    actions: [],
    load: async canvas => (await import('~/utils/labyrinth3d/veneration')).createVeneration(canvas),
  },
  {
    id: 'priest', name: 'Le sursis du Priest (ancien)', about: 'Une carte détruite à l’Autel n’est pas perdue tout de suite : elle attend dix minutes. Rachetée, elle revient et repasse sous la Vaal ; sinon, elle disparaît.',
    variants: [
      { id: 'pyramid', name: 'A · La pyramide du sursis', about: 'Une ziggourat vaal veinée de sang. La carte détruite est aspirée au sommet, dans un tourbillon rouge, sous un anneau de runes qui s’éteignent. Le rachat : la pyramide boit les orbes et recrache la carte. L’expiration : la carte tombe en cendres dans la pierre.' },
      { id: 'hourglass', name: 'B · Le sablier de sang', about: 'La carte est prisonnière d’un grand sablier ; le sable de sang qui coule est le compte à rebours. Le rachat : le verre éclate et libère la carte. L’expiration : le sable l’engloutit.' },
    ],
    actions: [{ id: 'destroy', label: 'L’Autel détruit la carte' }, { id: 'redeem', label: 'Racheter (6 orbes)' }, { id: 'expire', label: 'Laisser expirer' }, { id: 'reset', label: 'Recommencer' }],
    load: async (canvas, query) => (await import('~/utils/labyrinth3d/priest')).createPriest(canvas, { variant: query.variant === 'hourglass' ? 'hourglass' : 'pyramid' }),
  },
]

const route = useRoute()
const router = useRouter()
const query = computed(() => Object.fromEntries(Object.entries(route.query).map(([k, v]) => [k, String(v ?? '')])))
const piece = computed(() => pieces.find(entry => entry.id === query.value.piece) ?? pieces[0]!)
const variant = computed(() => piece.value.variants.find(entry => entry.id === query.value.variant) ?? piece.value.variants[0]!)
const settings = computed(() => ({ ...query.value, piece: piece.value.id, variant: variant.value.id }))
const stageKey = computed(() => JSON.stringify(settings.value))
const stage = ref<InstanceType<typeof LabStage>>()
const running = ref('')
const set = (changes: Record<string, string>) => router.replace({ query: { ...settings.value, ...changes } })
// After crossing the door, the page itself takes over (here, the Altar page in a frame).
const page = ref(false)
watch(stageKey, () => { page.value = false })
async function act(id: string) {
  running.value = id
  if (id === 'seal') page.value = false
  try { await stage.value?.act(id) } finally { running.value = '' }
  if (id === 'traverse') page.value = true
}
</script>

<template>
  <div class="lab3d">
    <aside class="lab3d__panel">
      <p class="lab3d__eyebrow">Laboratoire · Le Labyrinthe</p>
      <nav class="lab3d__pieces">
        <button v-for="entry in pieces" :key="entry.id" type="button" :class="{ active: entry.id === piece.id }"
          @click="set({ piece: entry.id, variant: entry.variants[0]!.id })">{{ entry.name }}</button>
      </nav>
      <p class="lab3d__about">{{ piece.about }}</p>

      <h2 class="lab3d__title">Propositions</h2>
      <div class="lab3d__variants">
        <button v-for="entry in piece.variants" :key="entry.id" type="button" :class="{ active: entry.id === variant.id }"
          @click="set({ variant: entry.id })">{{ entry.name }}</button>
      </div>
      <p class="lab3d__about">{{ variant.about }}</p>

      <template v-if="piece.options?.includes('ascendancy')">
        <h2 class="lab3d__title">Ascendance</h2>
        <div class="lab3d__variants">
          <button v-for="entry in ascendancies" :key="entry.id" type="button"
            :class="{ active: (query.ascendancy || 'vaal_priest') === entry.id }" @click="set({ ascendancy: entry.id })">{{ $t(entry.nameKey) }}</button>
        </div>
      </template>
      <template v-if="piece.options?.includes('finish')">
        <h2 class="lab3d__title">Emblème</h2>
        <div class="lab3d__variants">
          <button v-for="entry in [{ id: 'gold', name: 'Or massif' }, { id: 'crystal', name: 'Cristal lumineux' }]" :key="entry.id" type="button"
            :class="{ active: (query.finish || 'gold') === entry.id }" @click="set({ finish: entry.id })">{{ entry.name }}</button>
        </div>
      </template>

      <h2 class="lab3d__title">Animations</h2>
      <div class="lab3d__actions">
        <button v-for="entry in piece.actions" :key="entry.id" type="button" :disabled="Boolean(running)" @click="act(entry.id)">
          {{ running === entry.id ? '…' : entry.label }}
        </button>
      </div>
      <p class="lab3d__hint">Déplace la souris sur la scène : la caméra se penche.</p>
    </aside>
    <div class="lab3d__view">
      <LabStage :key="stageKey" ref="stage" class="lab3d__stage" :class="{ 'lab3d__stage--gone': page }" :create="canvas => piece.load(canvas, settings)" />
      <iframe v-if="piece.id === 'door'" class="lab3d__page" :class="{ 'lab3d__page--shown': page }" src="/atelier-autel-3d" title="La page de l’Autel" />
      <div v-if="piece.id === 'door'" class="lab3d__seal-source" aria-hidden="true">
        <AltarVaalSeal :foil="false" :synthesised="false" :corrupting="false" carved-socket />
      </div>
    </div>
  </div>
</template>

<style scoped>
.lab3d { display: grid; grid-template-columns: 320px minmax(0, 1fr); height: 100vh; background: #07060a; color: #d9c9b2; }
.lab3d__panel { display: grid; align-content: start; gap: 10px; padding: 22px 20px; overflow-y: auto; border-right: 1px solid #2e261e; background: #0e0b09; }
.lab3d__eyebrow { margin: 0; color: #c48a5a; font: 600 .72rem/1 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.lab3d__title { margin: 10px 0 0; color: #af926b; font: 500 .66rem/1 ui-monospace, monospace; letter-spacing: .12em; text-transform: uppercase; }
.lab3d__about { margin: 0; color: #a8977f; font-size: .86rem; line-height: 1.45; }
.lab3d__hint { margin: 8px 0 0; color: #6d6356; font-size: .78rem; font-style: italic; }
.lab3d__pieces, .lab3d__variants, .lab3d__actions { display: flex; flex-wrap: wrap; gap: 6px; }
.lab3d__pieces { flex-direction: column; }
.lab3d button {
  padding: 8px 12px; color: #d9c9b2; background: #17120e; border: 1px solid #3a2e23; border-radius: 3px;
  font: 600 .82rem/1.2 system-ui, sans-serif; text-align: left; cursor: pointer;
}
.lab3d button.active { color: #ffdab5; background: linear-gradient(90deg, #46301e, #211912); border-color: #745333; }
.lab3d__actions button { color: #1a120c; background: linear-gradient(180deg, #f3d39a, #c38d4d); border-color: #f6e0b0; }
.lab3d__actions button:disabled { filter: grayscale(.8) brightness(.6); cursor: default; }
.lab3d__view { position: relative; height: 100vh; overflow: hidden; }
.lab3d__stage { position: absolute; inset: 0; transition: opacity 1.2s ease; }
.lab3d__stage--gone { opacity: 0; pointer-events: none; }
.lab3d__page { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; opacity: 0; pointer-events: none; transition: opacity 1.2s ease .3s; }
.lab3d__page--shown { opacity: 1; pointer-events: auto; }
.lab3d__seal-source { position: absolute; left: -9999px; top: 0; width: 360px; height: 450px; }
</style>
