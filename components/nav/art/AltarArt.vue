<script setup lang="ts">
// The Altar for the « Jouer » triptych: the Vaal seal of the Altar itself (AltarVaalSeal.vue, the
// stone the player lays their card on), a card in its socket, and above it a Vaal Orb as the site
// draws it, floating in its own red light, on the wall of the chapel.
import AltarVaalSeal from '~/components/altar/AltarVaalSeal.vue'
import ArtWall from '~/components/nav/art/ArtWall.vue'

const uid = useId()
const id = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${id(name)})`
const lift = `url(#${uid}-wall-lift)`
const sparks = [[62, 40, 1.8], [170, 34, 1.4], [52, 78, 1.2], [180, 74, 1.7], [86, 18, 1.1], [146, 14, 1.3], [40, 58, .9], [192, 52, 1]]
</script>

<template>
  <div class="altar">
    <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
      <defs>
        <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="80" height="80"><image href="/textures/stone.webp" width="80" height="80" /></pattern>
        <linearGradient :id="id('carved')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8a6448" /><stop offset=".5" stop-color="#5c4230" /><stop offset="1" stop-color="#2e2016" />
        </linearGradient>
        <linearGradient :id="id('bronze')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e8b47a" /><stop offset=".45" stop-color="#a86c3a" /><stop offset="1" stop-color="#5e3a1e" />
        </linearGradient>
        <radialGradient :id="id('beam')" cx=".5" cy="0" r="1">
          <stop offset="0" stop-color="#ff5a2a" stop-opacity=".5" /><stop offset=".6" stop-color="#ff3a1a" stop-opacity=".08" /><stop offset="1" stop-color="#ff3a1a" stop-opacity="0" />
        </radialGradient>
      </defs>

      <ArtWall :uid="uid" :seed="41" :row-height="27"
        :lights="[{ x: 115, y: 62, r: 120, color: '#ff4a24', strength: .55 }, { x: 115, y: 170, r: 110, color: '#ff8a40', strength: .12 }]" />


      <!-- the plinth -->
      <g v-for="(step, n) in [[40, 266, 150], [26, 278, 178], [14, 290, 202]]" :key="n">
        <rect :x="step[0]" :y="step[1]" :width="step[2]" height="12" :fill="url('carved')" />
        <rect :x="step[0]" :y="step[1]" :width="step[2]" height="12" :fill="url('stone')" :filter="lift" class="mult" />
        <path :d="`M${step[0]} ${step[1]! + .7}h${step[2]}`" stroke="rgba(255,214,170,.25)" stroke-width="1" />
        <rect :x="step[0]" :y="step[1]" :width="step[2]" height="12" fill="none" stroke="#070504" stroke-width="1.1" />
      </g>
      <path d="M54 272H176" stroke="#000" stroke-opacity=".7" stroke-width="2" transform="translate(0 .8)" />
      <path d="M54 272H176" :stroke="url('bronze')" stroke-width="1" />

      <!-- sparks around the orb -->
      <path v-for="[x, y, s] in sparks" :key="`${x}${y}`" class="spark" :d="`M${x} ${y! - s! * 2}L${x! + s!} ${y}L${x} ${y! + s! * 2}L${x! - s!} ${y}Z`" />
    </svg>

    <!-- the seal of the Altar, and a card laid in it -->
    <div class="altar__seal">
      <AltarVaalSeal :foil="false" :synthesised="false" :corrupting="false" carved-socket />
      <span class="altar__card"><img src="/images/card-backs/back.svg" alt=""><img src="/images/orb.png" alt="" class="altar__card-logo"></span>
    </div>
    <!-- the Vaal Orb -->
    <span class="altar__halo" />
    <img src="/images/vaal-risitas.png" alt="" class="altar__orb">
  </div>
</template>

<style scoped>
.altar { position: relative; width: 100%; height: 100%; overflow: hidden; }
.art { display: block; width: 100%; height: 100%; }
.mult { mix-blend-mode: multiply; }
.screen { mix-blend-mode: screen; }
.spark { fill: #ffc08a; filter: drop-shadow(0 0 3px #ff6a2a); opacity: .9; }
/* the seal, 360 × 450 in its own drawing, centred above the plinth */
.altar__seal { position: absolute; left: 50%; top: 34%; width: 62%; aspect-ratio: 360 / 450; transform: translateX(-50%); }
/* the socket of the seal is at (85, 90)–(275, 360) of its 360 × 450 */
/* a card back of the site in it: dark face, bronze ornaments, the bear's mask */
.altar__card { position: absolute; left: 28%; top: 24%; width: 44%; height: 51%; border: 1px solid #6b4a2c; border-radius: 4px; background: radial-gradient(ellipse at 50% 45%, #2a1d14, #0f0a07 75%); box-shadow: 0 4px 8px rgba(0, 0, 0, .9), inset 0 0 12px rgba(0, 0, 0, .8); }
.altar__card img { position: absolute; inset: 0; width: 100%; height: 100%; }
.altar__card .altar__card-logo { inset: 30% 22%; width: 56%; height: auto; opacity: .85; filter: drop-shadow(0 2px 3px #000); }
.altar__halo { position: absolute; left: 50%; top: 21%; width: 46%; aspect-ratio: 1; border-radius: 50%; transform: translate(-50%, -50%); background: radial-gradient(circle, rgba(255, 90, 40, .55), rgba(255, 60, 20, .18) 45%, transparent 70%); }
.altar__orb { position: absolute; left: 50%; top: 21%; width: 25%; transform: translate(-50%, -50%) rotate(-6deg); filter: drop-shadow(0 0 10px rgba(255, 70, 30, .85)) drop-shadow(0 6px 6px rgba(0, 0, 0, .8)); }
</style>
