<script setup lang="ts">
const uid = useId();
const bronze = `lc-mount-bronze-${uid}`;
const bevel = `lc-mount-bevel-${uid}`;
const leaf = `lc-mount-leaf-${uid}`;
const socket = `lc-mount-socket-${uid}`;
const scroll = `lc-mount-scroll-${uid}`;
const rivet = `lc-mount-rivet-${uid}`;
const shield = `lc-mount-shield-${uid}`;
</script>

<template>
  <g class="seal-mount">
    <defs>
      <!-- La feuillure recouvre les attaches des volutes, hors de l'ouverture. -->
      <clipPath :id="shield">
        <path clip-rule="evenodd"
          d="M0 0 H200 V200 H0 Z M30 92 a70 70 0 1 0 140 0 a70 70 0 1 0 -140 0 Z" />
      </clipPath>
      <linearGradient :id="bronze" x1="13%" y1="2%" x2="82%" y2="100%">
        <stop offset="0" stop-color="#f0ca8f" />
        <stop offset=".16" stop-color="#b27f4e" />
        <stop offset=".37" stop-color="#543522" />
        <stop offset=".55" stop-color="#98663f" />
        <stop offset=".73" stop-color="#3e2319" />
        <stop offset=".89" stop-color="#ae784e" />
        <stop offset="1" stop-color="#40271b" />
      </linearGradient>
      <linearGradient :id="bevel" x1="16%" y1="0" x2="80%" y2="100%">
        <stop offset="0" stop-color="#f9db9e" />
        <stop offset=".28" stop-color="#926038" />
        <stop offset=".55" stop-color="#322017" />
        <stop offset=".82" stop-color="#d3a16b" />
        <stop offset="1" stop-color="#5c3727" />
      </linearGradient>
      <linearGradient :id="leaf" x1="14%" y1="10%" x2="93%" y2="80%">
        <stop offset="0" stop-color="#d7a871" />
        <stop offset=".27" stop-color="#8f5e39" />
        <stop offset=".54" stop-color="#43271b" />
        <stop offset=".72" stop-color="#69402a" />
        <stop offset="1" stop-color="#271711" />
      </linearGradient>
      <linearGradient :id="socket" x1="24%" y1="0" x2="77%" y2="100%">
        <stop offset="0" stop-color="#2e1e18" />
        <stop offset=".49" stop-color="#100c0b" />
        <stop offset=".78" stop-color="#6b4530" />
        <stop offset="1" stop-color="#d49e6c" />
      </linearGradient>
      <radialGradient :id="rivet" cx="34%" cy="27%" r="76%">
        <stop offset="0" stop-color="#f6d9a3" />
        <stop offset=".43" stop-color="#b67848" />
        <stop offset="1" stop-color="#40221a" />
      </radialGradient>

      <g :id="scroll">
        <!-- L'âme en bronze porte trois feuilles superposées à chaque épaulement. -->
        <path :fill="`url(#${bronze})`" class="casting"
          d="M36 129 C20 126 15 116 17 105 C7 103 5 94 12 88 C4 83 6 73 16 66
             C9 59 16 48 29 47 C25 40 29 30 23 26 C19 23 14 27 17 33
             C6 30 12 13 25 16 C38 18 43 33 39 45 C50 46 53 53 46 62
             C43 71 35 81 34 93 C34 103 40 111 46 117 Z" />
        <path :fill="`url(#${leaf})`" class="lobe"
          d="M36 76 C24 65 43 46 34 31 C33 25 28 20 22 21 C27 24 25 31 26 38
             C26 45 19 52 22 61 C24 68 29 72 36 76 Z" />
        <path :fill="`url(#${leaf})`" class="lobe"
          d="M33 94 C21 89 15 81 19 71 C17 65 20 58 27 55 C24 62 32 66 32 73
             C32 81 25 83 33 94 Z" />
        <path :fill="`url(#${leaf})`" class="lobe"
          d="M35 113 C23 109 15 101 19 91 C23 87 28 86 31 88 C27 91 29 96 34 99
             C39 104 37 110 35 113 Z" />
        <path class="bright-cut" d="M17 23 C26 16 41 28 35 44 C30 56 27 62 32 69
          M18 68 C16 76 22 84 29 88 M17 91 C16 100 22 107 31 110" />
        <path class="engraving" d="M31 35 C30 49 22 55 29 65 M24 71 Q21 78 27 82 M23 94 Q22 100 30 105" />
        <path :fill="`url(#${bronze})`" class="casting"
          d="M42 112 C28 118 18 114 14 126 C10 137 22 142 25 148
             C17 147 9 156 15 166 C19 156 30 159 37 163 C50 174 57 179 72 172
             L64 155 C50 157 44 147 47 138 C53 126 63 125 59 118 C54 113 48 119 42 112 Z" />
        <path :fill="`url(#${leaf})`" class="lobe"
          d="M45 122 C35 123 23 122 22 130 C21 137 29 139 31 147 C34 155 30 159 24 160
             C41 164 47 153 40 143 C33 135 34 130 45 122 Z" />
        <path :fill="`url(#${leaf})`" class="lobe"
          d="M58 129 C42 137 47 152 56 155 C62 158 64 163 59 166 C50 170 45 162 40 162
             C44 171 54 177 64 172 C78 165 67 154 61 150 C54 145 54 137 58 129 Z" />
        <path class="bright-cut" d="M14 131 C17 120 26 125 37 120
          M17 159 C23 151 37 158 37 149 Q37 145 32 141
          M48 141 C46 151 57 153 63 159 Q70 169 58 172" />
        <path class="engraving" d="M30 127 C23 131 26 135 30 139 M51 152 Q57 154 59 159 M38 159 L36 162" />
        <circle cx="28" cy="113" r="3.7" class="rivet-seat" />
        <circle cx="28" cy="112.6" r="2.6" :fill="`url(#${rivet})`" />
      </g>
    </defs>

    <path class="casting" :fill="`url(#${bronze})`" fill-rule="evenodd"
      d="M18 92 a82 82 0 1 0 164 0 a82 82 0 1 0 -164 0 Z
         M34.3 92 a65.7 65.7 0 1 0 131.4 0 a65.7 65.7 0 1 0 -131.4 0 Z" />
    <circle class="bevel" cx="100" cy="92" r="79.8" :stroke="`url(#${bevel})`" />
    <circle class="engraving" cx="100" cy="92" r="75.8" />
    <path class="bright-cut" d="M43 47 A72.6 72.6 0 0 1 157 47 M49 143 A72.6 72.6 0 0 0 151 143" />
    <g v-for="angle in [-36, -18, 0, 18, 36]" :key="angle"
       :transform="`rotate(${angle} 100 92)`">
      <path class="engraving" d="M100 18 L103 21 L100 25 L97 21 Z" />
      <path class="bright-cut" d="M100 25 L103 21" />
    </g>

    <g :clip-path="`url(#${shield})`">
      <use :href="`#${scroll}`" transform="translate(-3 0)" />
      <use :href="`#${scroll}`" transform="translate(203 0) scale(-1 1)" />
    </g>
    <circle cx="100" cy="92" r="69.6" class="seat" :stroke="`url(#${socket})`" />
    <circle cx="100" cy="92" r="65.7" class="gasket" />

    <!-- La plaque cache les attaches inférieures et porte le fleuron central. -->
    <path class="casting" :fill="`url(#${bronze})`"
      d="M54 165 C68 166 68 156 79 158 Q91 162 100 172 Q110 162 121 158
         C132 156 132 166 146 165 C139 179 129 187 117 183 L100 198 L83 183
         C71 187 61 179 54 165 Z" />
    <path class="bright-cut" d="M58 167 Q66 169 74 161 Q85 160 100 175 Q115 160 126 161 Q134 169 142 167" />
    <path class="lobe" :fill="`url(#${leaf})`"
      d="M71 172 C82 167 92 179 100 191 C80 184 84 178 71 172 Z M129 172
         C118 167 108 179 100 191 C120 184 116 178 129 172 Z" />
    <path class="casting" :fill="`url(#${bronze})`" d="M100 171 L108 179 L100 195 L92 179 Z" />
    <path class="bright-cut" d="M100 173 L95 179 L100 191 L104 180" />
    <circle v-for="x in [72, 128]" :key="x" :cx="x" cy="168" r="2.5" class="casting"
      :fill="`url(#${rivet})`" />

    <path class="casting" :fill="`url(#${bronze})`" d="M92 13 Q97 10 100 4 Q103 10 108 13 L100 18 Z" />
    <path class="bright-cut" d="M95 13 L100 7 L105 13" />
  </g>
</template>

<style scoped>
.casting, .lobe, .engraving, .bright-cut { stroke-linejoin: round; }
.casting { stroke: #241610; stroke-width: 1.35; }
.lobe { stroke: #3d271c; stroke-width: 1.1; }
.bevel, .seat, .gasket, .engraving, .bright-cut { fill: none; }
.bevel { stroke-width: 2; }
.seat { stroke-width: 5.4; }
.gasket { stroke: #180f0d; stroke-width: 1.4; }
.engraving { stroke: #301c14; stroke-width: 1.1; stroke-linecap: round; }
.bright-cut { stroke: #f1bf82; stroke-width: 1.05; stroke-opacity: 0.55; stroke-linecap: round; }
.rivet-seat { fill: #2d1811; stroke: #ac794d; stroke-width: 1; }
</style>
