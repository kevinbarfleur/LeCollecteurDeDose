<script setup lang="ts">
// Atelier (development only): the loader of the arrival on the site, for design/chargement.design.
//   ?variant=a   a screen of its own until the places are ready (the seal of the Labyrinth fills)
//   ?variant=b   the site at once; the seal of the cornice fills while the places are prepared
//   &progress=0..100   how far the preparation is, in percent
import AppNav from '~/components/nav/AppNav.vue'
import ProtoVault from '~/components/atelier/nav/ProtoVault.vue'

if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ layout: false })
const route = useRoute()
const variant = computed(() => String(route.query.variant ?? 'a'))
const progress = computed(() => Math.max(0, Math.min(1, Number(route.query.progress ?? 45) / 100)))
const steps = [
  { id: 'temple', name: 'La porte du Temple' },
  { id: 'labyrinth', name: 'La salle du Labyrinthe' },
  { id: 'power', name: 'Ton ascendance' },
  { id: 'altar', name: 'L’Autel' },
]
const step = computed(() => Math.min(steps.length - 1, Math.floor(progress.value * steps.length)))
// The ring of the maze, filled with gold as the preparation goes: its length in the keystone's units.
const RING = 2 * Math.PI * 22.8
</script>

<template>
  <div class="loader-lab">
    <template v-if="variant === 'a'">
      <div class="arrival">
        <div class="arrival__walls" />
        <div class="arrival__seal">
          <LabyrinthKeystone class="arrival__keystone" />
          <svg class="arrival__fill" viewBox="0 0 120 68" aria-hidden="true">
            <circle cx="60" cy="34" r="22.8" class="arrival__ring" :style="{ strokeDasharray: `${RING}`, strokeDashoffset: `${RING * (1 - progress)}` }" transform="rotate(-90 60 34)" />
          </svg>
          <span class="arrival__ember" :style="{ opacity: .35 + progress * .65 }" />
        </div>
        <p class="arrival__brand">Le Collecteur <em>de Dose</em></p>
        <p class="arrival__line">Préparation des lieux…</p>
        <div class="arrival__rail"><span :style="{ width: `${progress * 100}%` }" /></div>
        <ol class="arrival__steps">
          <li v-for="(item, i) in steps" :key="item.id" :class="{ 'is-done': i < step, 'is-now': i === step }"><i />{{ item.name }}</li>
        </ol>
        <p class="arrival__fine">Une fois par visite. Les fois suivantes, c’est presque instantané.</p>
      </div>
    </template>
    <template v-else>
      <AppNav />
      <ProtoVault :missing="false" :hint="false" class="loader-lab__page" />
      <!-- the seal of the cornice fills with gold; under it, a runic panel says what is prepared -->
      <div class="corner">
        <svg class="corner__fill" viewBox="0 0 120 68" aria-hidden="true">
          <circle cx="60" cy="34" r="22.8" class="corner__ring" :style="{ strokeDasharray: `${RING}`, strokeDashoffset: `${RING * (1 - progress)}` }" transform="rotate(-90 60 34)" />
        </svg>
        <RunicBox padding="sm" class="corner__tip" seed="loader-tip"><b>Préparation des lieux</b><small>{{ steps[step]!.name }} · {{ Math.round(progress * 100) }} %</small></RunicBox>
      </div>
    </template>
  </div>
</template>

<style scoped>
.loader-lab { position: relative; min-height: 100vh; background: #0a0a0c; --app-header-height: 64px; --app-cornice-height: 36px; --vault-sticky-top: 100px; }
.loader-lab__page { padding-top: 40px; }

/* A: a screen of its own */
.arrival { position: fixed; inset: 0; display: grid; place-content: center; justify-items: center; gap: 14px; background: radial-gradient(ellipse at 50% 38%, #1d1510, #0a0807 62%); }
.arrival__walls { position: absolute; inset: 0; background: url("/textures/stone.webp") center / 220px; mix-blend-mode: overlay; opacity: .35; pointer-events: none; }
.arrival__seal { position: relative; width: 360px; height: 204px; }
.arrival__keystone { position: absolute; inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 12px 24px rgba(0, 0, 0, .8)); }
.arrival__fill, .corner__fill { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.arrival__ring, .corner__ring { fill: none; stroke: #ffd793; stroke-width: 2.2; stroke-linecap: round; filter: drop-shadow(0 0 3px rgba(255, 200, 120, .9)); transition: stroke-dashoffset .4s ease; }
.arrival__ember { position: absolute; top: 50%; left: 50%; width: 46px; height: 46px; border-radius: 50%; transform: translate(-50%, -50%); background: radial-gradient(circle, rgba(255, 120, 60, .75), transparent 70%); filter: blur(4px); }
.arrival__brand { position: relative; margin: 8px 0 0; color: #f1e6d2; font: 700 1.7rem "Cinzel", serif; letter-spacing: .05em; }
.arrival__brand em { color: #c97a3a; font: italic 400 1.3rem "Crimson Text", serif; }
.arrival__line { position: relative; margin: 0; color: #d8c8ad; font: italic 1.2rem "Crimson Text", serif; }
.arrival__rail { position: relative; width: 320px; height: 3px; border-radius: 2px; background: #2a201a; box-shadow: inset 0 0 0 1px #3a2b21; }
.arrival__rail span { display: block; height: 100%; border-radius: 2px; background: linear-gradient(90deg, #b9773a, #ffd793); box-shadow: 0 0 8px #f0b06a; transition: width .4s ease; }
.arrival__steps { position: relative; display: flex; gap: 18px; margin: 4px 0 0; padding: 0; list-style: none; }
.arrival__steps li { display: flex; align-items: center; gap: 7px; color: #6f6455; font: 600 .66rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.arrival__steps i { width: 7px; height: 7px; transform: rotate(45deg); border: 1px solid currentColor; }
.arrival__steps li.is-done { color: #c9a26b; }
.arrival__steps li.is-done i { background: #c9a26b; }
.arrival__steps li.is-now { color: #f0cf9a; }
.arrival__steps li.is-now i { background: #ff7a3a; border-color: #ff7a3a; box-shadow: 0 0 8px #ff7a3a; }
.arrival__fine { position: relative; margin: 6px 0 0; color: #7d7263; font: italic .95rem "Crimson Text", serif; }

/* B: the seal of the cornice fills; the site is usable meanwhile */
.corner { position: fixed; top: 61px; left: 50%; z-index: 60; width: 120px; height: 68px; transform: translateX(-50%); pointer-events: none; }
.corner__tip { position: absolute; top: 74px; left: 50%; width: 250px; transform: translateX(-50%); text-align: center; }
.corner__tip :deep(.runic-box__content) { display: grid; justify-items: center; gap: 2px; padding: 2px 8px; }
.corner__tip b { color: #f0cf9a; font: 700 .7rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.corner__tip small { color: #b9aa92; font: italic .9rem "Crimson Text", serif; }
</style>
