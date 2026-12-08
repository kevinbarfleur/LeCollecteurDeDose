<script setup lang="ts">
// The Marché (pages/trades.vue), a niche of the retable like the Altar, the Temple and the
// Labyrinth, drawn with their words: the ashlar wall and its torches in iron cages, a frieze of
// glyphs, carved stone and bronze inlay, ember gems. On a stone counter, a bronze balance weighs
// a card of the site against another (a duplicate for a duplicate, same tier): its beam rests on a
// medallion with an ember heart. On the counter's face, two bronze arrows go round each other
// about a gem; coins and a stack of cards wait at both ends. `lit`: under the hand.
import ArtWall from '~/components/nav/art/ArtWall.vue'
import { diamond, glyph, inscription } from '~/utils/navArt'

const props = withDefaults(defineProps<{ lit?: boolean }>(), { lit: false })
const uid = useId()
const id = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${id(name)})`
const lift = `url(#${uid}-wall-lift)`

const CX = 115
const frieze = inscription(54, 176, 38, 9, 17)
// The balance: its medallion, a beam tipped toward the card that weighs more, its two pans
const PIVOT = { x: CX, y: 104 }
const TIP = 6
const ARM = 53
const ends = [{ x: CX - ARM, y: PIVOT.y + TIP }, { x: CX + ARM, y: PIVOT.y - TIP }]
const DROP = 52
const pans = ends.map(end => ({ x: end.x, y: end.y + DROP }))
const CARD = { w: 30, h: 42 }
// The counter of stone
const COUNTER = { x: 40, y: 204, w: 150, h: 50 }
const counterRunes = inscription(COUNTER.x + 12, CX - 22, COUNTER.y + 34, 6.5, 23) + inscription(CX + 22, COUNTER.x + COUNTER.w - 12, COUNTER.y + 34, 6.5, 29)
// Two arrows that go round each other: the exchange
const arc = (r: number, from: number, to: number, cy: number) => {
  const p = (d: number) => `${(CX + r * Math.cos(d * Math.PI / 180)).toFixed(1)} ${(cy + r * Math.sin(d * Math.PI / 180)).toFixed(1)}`
  return `M${p(from)}A${r} ${r} 0 0 1 ${p(to)}`
}
const MED = { y: COUNTER.y + 25, r: 15 }
const arrows = arc(10.5, 200, 330, MED.y) + `l-1.2 -4.2M${(CX + 10.5 * Math.cos(330 * Math.PI / 180)).toFixed(1)} ${(MED.y + 10.5 * Math.sin(330 * Math.PI / 180)).toFixed(1)}l-4.3 .6`
  + arc(10.5, 20, 150, MED.y) + `l1.2 4.2M${(CX + 10.5 * Math.cos(150 * Math.PI / 180)).toFixed(1)} ${(MED.y + 10.5 * Math.sin(150 * Math.PI / 180)).toFixed(1)}l4.3 -.6`
const pivotRunes = [0, 1, 2, 3, 4, 5].map(i => {
  const a = (i / 6) * Math.PI * 2 - Math.PI / 2
  return glyph(i * 2 + 1, PIVOT.x + 13.5 * Math.cos(a), PIVOT.y + 13.5 * Math.sin(a), 4.2, a + Math.PI / 2)
}).join('')
const torches = [27, 203]
</script>

<template>
  <div class="market">
    <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
      <defs>
        <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="90" height="90"><image href="/textures/stone.webp" width="90" height="90" /></pattern>
        <pattern :id="id('iron')" patternUnits="userSpaceOnUse" width="70" height="70"><image href="/textures/iron.webp" width="70" height="70" /></pattern>
        <linearGradient :id="id('bronze')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e8b47a" /><stop offset=".45" stop-color="#a86c3a" /><stop offset="1" stop-color="#5e3a1e" />
        </linearGradient>
        <linearGradient :id="id('bronze-side')" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#5e3a1e" /><stop offset=".45" stop-color="#e8b47a" /><stop offset="1" stop-color="#6e4422" />
        </linearGradient>
        <linearGradient :id="id('carved')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8a6448" /><stop offset=".5" stop-color="#5c4230" /><stop offset="1" stop-color="#33241a" />
        </linearGradient>
        <radialGradient :id="id('ember')" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#ffd0a0" /><stop offset=".35" stop-color="#ff6a2a" /><stop offset="1" stop-color="#7a1406" />
        </radialGradient>
        <radialGradient :id="id('flame')" cx=".5" cy=".75" r=".65">
          <stop offset="0" stop-color="#fff6dc" /><stop offset=".3" stop-color="#ffcf6a" /><stop offset=".7" stop-color="#ff7a24" /><stop offset="1" stop-color="#b8300c" stop-opacity="0" />
        </radialGradient>
        <radialGradient :id="id('coin')" cx=".35" cy=".3" r=".75">
          <stop offset="0" stop-color="#ffe6b0" /><stop offset=".45" stop-color="#c98d52" /><stop offset="1" stop-color="#5e3a1e" />
        </radialGradient>
        <radialGradient :id="id('halo')" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#ff7a3a" stop-opacity=".55" /><stop offset="1" stop-color="#ff5a20" stop-opacity="0" />
        </radialGradient>
        <filter :id="id('cast')" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2" /></filter>
      </defs>

      <ArtWall :uid="uid" :seed="31" :row-height="28"
        :lights="[{ x: 27, y: 134, r: 70, color: '#ff9a48', strength: .62 }, { x: 203, y: 134, r: 70, color: '#ff9a48', strength: .62 },
                  { x: CX, y: PIVOT.y + 40, r: 95, color: '#ff8a40', strength: props.lit ? .34 : .16 }]" />

      <!-- the shadows the carved pieces cast on the wall -->
      <g :filter="url('cast')" fill="#000" opacity=".75" transform="translate(1.5 3)">
        <rect x="44" y="22" width="142" height="32" />
        <rect :x="CX - 3" :y="PIVOT.y" width="6" :height="COUNTER.y - PIVOT.y" />
        <path :d="`M${ends[0].x} ${ends[0].y}L${ends[1].x} ${ends[1].y}`" stroke="#000" stroke-width="5" />
        <rect v-for="(pan, i) in pans" :key="i" :x="pan.x - CARD.w / 2" :y="pan.y - CARD.h" :width="CARD.w" :height="CARD.h" />
        <rect :x="COUNTER.x" :y="COUNTER.y" :width="COUNTER.w" :height="COUNTER.h" />
      </g>

      <!-- the floor -->
      <rect y="276" width="230" height="24" fill="#120c08" />
      <rect y="276" width="230" height="24" :fill="url('stone')" opacity=".55" class="mult" :filter="lift" />
      <path d="M0 276H230M-20 300L60 276M250 300L170 276M115 276V300" stroke="#050302" stroke-width="1.4" fill="none" />

      <!-- the frieze of glyphs -->
      <rect x="44" y="22" width="142" height="32" rx="1.5" :fill="url('carved')" />
      <rect x="44" y="22" width="142" height="32" rx="1.5" :fill="url('stone')" class="mult" :filter="lift" opacity=".7" />
      <path d="M45 23.2H185M45 23.2V53" stroke="rgba(255,220,180,.22)" stroke-width="1" fill="none" />
      <rect x="44" y="22" width="142" height="32" rx="1.5" fill="none" stroke="#070504" stroke-width="1.6" />
      <rect x="49" y="27" width="132" height="22" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.2" transform="translate(0 .8)" />
      <rect x="49" y="27" width="132" height="22" fill="none" :stroke="url('bronze')" stroke-width="1.2" />
      <path :d="frieze" class="carve" transform="translate(0 .7)" />
      <path :d="frieze" fill="none" :stroke="url('bronze')" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" />
      <g v-for="x in [44, 186]" :key="`fg${x}`">
        <path :d="diamond(x, 38, 5, 5.8)" fill="#120a06" stroke="#c98d52" stroke-width="1" />
        <path :d="diamond(x, 38, 3.2, 3.8)" :fill="url('ember')" class="gem" />
      </g>

      <!-- torches in their iron cages, and their flames -->
      <g v-for="x in torches" :key="x">
        <path :d="`M${x} 168V152M${x - 9} 151L${x - 6} 160H${x + 6}L${x + 9} 151`" fill="none" stroke="#0b0806" stroke-width="3" />
        <path :d="`M${x} 168V152M${x - 9} 151L${x - 6} 160H${x + 6}L${x + 9} 151M${x - 9} 151H${x + 9}M${x - 3} 151V160M${x + 3} 151V160`" fill="none" stroke="#6e5030" stroke-width="1.3" stroke-linejoin="round" />
        <ellipse :cx="x" :cy="148" rx="7" ry="3" fill="#ffb050" opacity=".9" />
        <path :d="`M${x} 118C${x + 7} 128 ${x + 9} 138 ${x + 5} 145C${x + 3} 149 ${x - 3} 149 ${x - 5} 145C${x - 9} 138 ${x - 6} 128 ${x} 118Z`" :fill="url('flame')" class="flame" />
        <path :d="`M${x} 130C${x + 3} 136 ${x + 3} 141 ${x} 145C${x - 3} 141 ${x - 3} 136 ${x} 130Z`" fill="#fff8e6" opacity=".9" />
      </g>

      <!-- the steps under the counter -->
      <g v-for="(step, n) in [[COUNTER.x - 4, 258, COUNTER.w + 8], [COUNTER.x - 12, 265, COUNTER.w + 24], [COUNTER.x - 20, 272, COUNTER.w + 40]]" :key="`st${n}`">
        <rect :x="step[0]" :y="step[1]" :width="step[2]" height="7" :fill="url('carved')" />
        <rect :x="step[0]" :y="step[1]" :width="step[2]" height="7" :fill="url('stone')" class="mult" :filter="lift" opacity=".6" />
        <path :d="`M${step[0]} ${step[1] + .7}h${step[2]}`" stroke="rgba(255,214,170,.25)" stroke-width="1" />
        <rect :x="step[0]" :y="step[1]" :width="step[2]" height="7" fill="none" stroke="#070504" stroke-width="1.1" />
      </g>

      <!-- the column of the balance, bronze rings at foot and head -->
      <rect :x="CX - 3.5" :y="PIVOT.y + 10" width="7" :height="COUNTER.y - PIVOT.y - 10" :fill="url('bronze-side')" />
      <rect :x="CX - 3.5" :y="PIVOT.y + 10" width="7" :height="COUNTER.y - PIVOT.y - 10" fill="none" stroke="#0a0604" stroke-width=".9" />
      <path v-for="y in [PIVOT.y + 30, PIVOT.y + 62]" :key="`r${y}`" :d="`M${CX - 5.5} ${y}h11v4h-11z`" :fill="url('bronze')" stroke="#0a0604" stroke-width=".8" />
      <path :d="`M${CX - 14} ${COUNTER.y}h28l-4 -7h-20z`" :fill="url('bronze')" stroke="#0a0604" stroke-width=".9" />

      <!-- the beam, tipped -->
      <path :d="`M${ends[0].x - 3} ${ends[0].y + .3}L${ends[1].x + 3} ${ends[1].y - .3}`" stroke="#0a0604" stroke-width="5" stroke-linecap="round" />
      <path :d="`M${ends[0].x - 3} ${ends[0].y + .3}L${ends[1].x + 3} ${ends[1].y - .3}`" :stroke="url('bronze')" stroke-width="3" stroke-linecap="round" />
      <path :d="`M${ends[0].x} ${ends[0].y - 1}L${ends[1].x} ${ends[1].y - 1}`" stroke="rgba(255,230,190,.45)" stroke-width=".8" />
      <g v-for="(end, i) in ends" :key="`e${i}`">
        <path :d="diamond(end.x, end.y, 4, 4.8)" fill="#120a06" stroke="#c98d52" stroke-width=".9" />
        <path :d="diamond(end.x, end.y, 2.4, 2.9)" :fill="url('ember')" class="gem" />
        <!-- the chains -->
        <path :d="`M${end.x} ${end.y + 4}L${pans[i]!.x - 17} ${pans[i]!.y - 1}M${end.x} ${end.y + 4}L${pans[i]!.x + 17} ${pans[i]!.y - 1}`" stroke="#0a0604" stroke-width="2" />
        <path :d="`M${end.x} ${end.y + 4}L${pans[i]!.x - 17} ${pans[i]!.y - 1}M${end.x} ${end.y + 4}L${pans[i]!.x + 17} ${pans[i]!.y - 1}`" stroke="#a87444" stroke-width="1" stroke-dasharray="2 1.2" />
      </g>

      <!-- the medallion at the pivot: a ring of glyphs, the ember heart -->
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="22" :fill="url('halo')" class="screen" :opacity="props.lit ? 1 : .55" />
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="18" :fill="url('carved')" />
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="18" :fill="url('stone')" :filter="lift" class="mult" />
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="18" fill="none" stroke="#060403" stroke-width="1.5" />
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="16.4" fill="none" stroke="rgba(255,220,180,.25)" stroke-width="1" />
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="8.5" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2" transform="translate(0 .8)" />
      <circle :cx="PIVOT.x" :cy="PIVOT.y" r="8.5" fill="none" :stroke="url('bronze')" stroke-width="1.1" />
      <path :d="pivotRunes" class="carve" transform="translate(0 .6)" />
      <path :d="pivotRunes" fill="none" :stroke="url('bronze')" stroke-width=".85" stroke-linecap="round" />
      <path :d="diamond(PIVOT.x, PIVOT.y, 4.6, 5.4)" fill="#120a06" stroke="#c98d52" stroke-width=".9" />
      <path :d="diamond(PIVOT.x, PIVOT.y, 3, 3.6)" :fill="url('ember')" class="gem" />

      <!-- the two pans -->
      <g v-for="(pan, i) in pans" :key="`p${i}`">
        <path :d="`M${pan.x - 19} ${pan.y - 1}Q${pan.x} ${pan.y + 10} ${pan.x + 19} ${pan.y - 1}Z`" :fill="url('bronze')" stroke="#0a0604" stroke-width="1" />
        <path :d="`M${pan.x - 17} ${pan.y - .4}H${pan.x + 17}`" stroke="rgba(255,230,190,.55)" stroke-width=".8" />
      </g>

      <!-- the counter: carved stone, a bronze inlay, runes, the medallion of the exchange -->
      <rect :x="COUNTER.x - 4" :y="COUNTER.y - 3" :width="COUNTER.w + 8" height="6" :fill="url('carved')" stroke="#070504" stroke-width="1" />
      <path :d="`M${COUNTER.x - 3} ${COUNTER.y - 2.2}h${COUNTER.w + 6}`" stroke="rgba(255,214,170,.3)" stroke-width="1" />
      <rect :x="COUNTER.x" :y="COUNTER.y + 3" :width="COUNTER.w" :height="COUNTER.h - 3" :fill="url('carved')" />
      <rect :x="COUNTER.x" :y="COUNTER.y + 3" :width="COUNTER.w" :height="COUNTER.h - 3" :fill="url('stone')" class="mult" :filter="lift" opacity=".75" />
      <rect :x="COUNTER.x" :y="COUNTER.y + 3" :width="COUNTER.w" :height="COUNTER.h - 3" fill="none" stroke="#070504" stroke-width="1.4" />
      <rect :x="COUNTER.x + 6" :y="COUNTER.y + 9" :width="COUNTER.w - 12" :height="COUNTER.h - 15" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.2" transform="translate(0 .8)" />
      <rect :x="COUNTER.x + 6" :y="COUNTER.y + 9" :width="COUNTER.w - 12" :height="COUNTER.h - 15" fill="none" :stroke="url('bronze')" stroke-width="1.1" />
      <path :d="counterRunes" class="carve" transform="translate(0 .6)" />
      <path :d="counterRunes" fill="none" :stroke="url('bronze')" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round" />
      <circle :cx="CX" :cy="MED.y" :r="MED.r" fill="#000" opacity=".6" :filter="url('cast')" />
      <circle :cx="CX" :cy="MED.y" :r="MED.r" :fill="url('carved')" />
      <circle :cx="CX" :cy="MED.y" :r="MED.r" :fill="url('stone')" :filter="lift" class="mult" />
      <circle :cx="CX" :cy="MED.y" :r="MED.r" fill="none" stroke="#060403" stroke-width="1.4" />
      <path :d="arrows" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 .8)" />
      <path :d="arrows" fill="none" :stroke="url('bronze')" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      <path :d="diamond(CX, MED.y, 3.6, 4.2)" :fill="url('ember')" class="gem" />

      <!-- on the counter: coins, and a stack of cards -->
      <g v-for="(pile, k) in [{ x: COUNTER.x + 14, n: 4 }, { x: COUNTER.x + COUNTER.w - 16, n: 3 }]" :key="`c${k}`">
        <ellipse v-for="n in pile.n" :key="n" :cx="pile.x + (n % 2) * .8" :cy="COUNTER.y - 4 - (n - 1) * 2.1" rx="6.5" ry="2.2" :fill="url('coin')" stroke="#2a1608" stroke-width=".6" />
      </g>
    </svg>

    <!-- the cards of the site on the pans, as the Altar shows its own -->
    <span v-for="(pan, i) in pans" :key="`k${i}`" class="market__card" :class="i ? 'is-right' : 'is-left'"
      :style="{ left: `${(pan.x - CARD.w / 2) / 230 * 100}%`, top: `${(pan.y - CARD.h - 1) / 300 * 100}%`, width: `${CARD.w / 230 * 100}%`, height: `${CARD.h / 300 * 100}%` }">
      <img src="/images/card-backs/back.svg" alt=""><img src="/images/orb.png" alt="" class="market__logo">
    </span>
  </div>
</template>

<style scoped>
.market { position: relative; width: 100%; height: 100%; }
.art { display: block; width: 100%; height: 100%; }
.mult { mix-blend-mode: multiply; }
.screen { mix-blend-mode: screen; }
.carve { fill: none; stroke: #000; stroke-opacity: .85; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.gem { filter: drop-shadow(0 0 3px rgba(255, 90, 40, .95)); }
.flame { filter: drop-shadow(0 0 6px rgba(255, 150, 60, .95)); }
/* a card back of the site: dark face, bronze ornaments, the bear's mask; its tier on its rim */
.market__card {
  position: absolute; display: grid; place-items: center; overflow: hidden;
  border: 1px solid #6b4a2c; border-radius: 2px;
  background: radial-gradient(ellipse at 50% 45%, #2a1d14, #0f0a07 75%);
  box-shadow: 0 3px 6px rgba(0, 0, 0, .9), inset 0 0 8px rgba(0, 0, 0, .8);
}
.market__card img:first-child { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.market__logo { position: relative; width: 62%; filter: drop-shadow(0 1px 1px #000); }
.market__card.is-left { transform: rotate(-4deg); border-color: #c98d52; box-shadow: 0 0 6px rgba(255, 140, 60, .45), 0 3px 6px rgba(0, 0, 0, .9); }
.market__card.is-right { transform: rotate(4deg); border-color: #8fb4e0; box-shadow: 0 0 6px rgba(120, 170, 255, .45), 0 3px 6px rgba(0, 0, 0, .9); }
</style>
