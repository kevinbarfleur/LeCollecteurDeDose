import assert from 'node:assert/strict'
import { test } from 'node:test'
import { threatenedCards } from '../../twitch-bot/season-event-store.mjs'

const player = { id: 'p' }
const other = { id: 'o' }
const stack = (uid, variant = 'normal') => ({ uid, variant })

test('a destroyed or transferred card is a threat, a new foil or a swap is not', () => {
  assert.deepEqual([...threatenedCards({ players: [player], changes: [{ player, stack: stack(1), delta: -1 }] }, player).threatened], [1])
  assert.deepEqual([...threatenedCards({ players: [player, other], changes: [
    { player, stack: stack(1, 'foil'), delta: -1 }, { player: other, stack: stack(1, 'foil'), delta: 1 }] }, player).threatened], [1])
  assert.equal(threatenedCards({ players: [player], changes: [
    { player, stack: stack(1), delta: -1 }, { player, stack: stack(1, 'foil'), delta: 1 }] }, player).threatened.size, 0, 'shine')
  assert.equal(threatenedCards({ players: [player], changes: [
    { player, stack: stack(1), delta: -1 }, { player, stack: stack(2), delta: 1 }] }, player).threatened.size, 0, 'swap')
})

test('losing the shine or an orb is a threat', () => {
  assert.deepEqual([...threatenedCards({ players: [player], changes: [
    { player, stack: stack(1, 'foil'), delta: -1 }, { player, stack: stack(1), delta: 1 }] }, player).threatened], [1])
  assert.equal(threatenedCards({ players: [player], changes: [], orbs: -1 }, player).losesOrb, true)
})
