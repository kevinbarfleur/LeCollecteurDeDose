// The finder of texts written in the code (tools/wording/scan.mjs): what it must catch, what it must leave.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { scanFile } from './scan.mjs'

const folder = await mkdtemp(join(tmpdir(), 'wording-scan-'))
after(() => rm(folder, { recursive: true, force: true }))
const scan = async (name, source) => {
  const path = join(folder, name)
  await writeFile(path, source)
  return (await scanFile(path)).map(hit => hit.text)
}

test('dans un gabarit : le texte, les attributs pour les gens, les chaînes des expressions', async () => {
  const found = await scan('a.vue', `<template>
  <div class="card-grid" :style="{ width: '10px' }">
    <h1>Le Temple</h1>
    <img src="/a.png" alt="Logo du site">
    <RunicSelect :label="admin ? 'Finition' : undefined" />
    <p>{{ busy ? 'La spirale tourne…' : t('ok.key') }}</p>
    <p>{{ t('temple.door.close') }}</p>
  </div>
</template>`)
  assert.deepEqual(found, ['Le Temple', 'Logo du site', 'Finition', 'La spirale tourne…'])
})

test('dans un script : le français et les libellés, jamais le code', async () => {
  const found = await scan('b.ts', `
import { x } from './module'
const classes = 'card-grid is-active'
const sql = 'SELECT * FROM collector.players WHERE twitch_id=$1'
console.log('Le serveur démarre')
throw new Error('Une erreur pour les développeurs')
export const views = [{ value: 'players', label: 'Joueurs' }, { value: 'x', status: 'UNFULFILLED' }]
export const message = 'Cette carte n’est plus disponible.'
export const key = t('temple.errors.closed')
`)
  assert.deepEqual(found, ['Joueurs', 'Cette carte n’est plus disponible.'])
})

test('un commentaire wording-ignore laisse passer sa ligne', async () => {
  const found = await scan('c.ts', `
export const roman = 'Niveau II' // wording-ignore: code de rang
// wording-ignore: donnée d'exemple
export const sample = 'Une carte de démonstration'
export const kept = 'Un vrai texte'
`)
  assert.deepEqual(found, ['Un vrai texte'])
})
