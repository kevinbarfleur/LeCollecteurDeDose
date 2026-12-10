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

test('a ward saves a card that is lost for good, not one that only loses its shine', async () => {
  const { lostCards } = await import('../../twitch-bot/season-event-store.mjs')
  assert.deepEqual(lostCards({ players: [player], changes: [{ player, stack: stack(1, 'foil'), delta: -1 }] }, player), [{ uid: 1, foil: true }])
  assert.deepEqual(lostCards({ players: [player, other], changes: [
    { player, stack: stack(2), delta: -1 }, { player: other, stack: stack(2), delta: 1 }] }, player), [{ uid: 2, foil: false }])
  assert.deepEqual(lostCards({ players: [player], changes: [
    { player, stack: stack(1, 'foil'), delta: -1 }, { player, stack: stack(1), delta: 1 }] }, player), [], 'shine')
  assert.deepEqual(lostCards({ players: [player], changes: [{ player, stack: stack(1, 'synthesised'), delta: -1 }] }, player), [])
})

test('an admin may name a protected player; nobody else reaches them', async () => {
  const { eligibleCandidates } = await import('../../twitch-bot/season-event-store.mjs')
  const candidates = [{ id: '1', login: 'touched' }, { id: '2', login: 'fresh' }]
  const history = new Map([['1', { protected: true }]])
  assert.deepEqual(eligibleCandidates(candidates, history, undefined).map(c => c.login), ['fresh'])
  assert.deepEqual(eligibleCandidates(candidates, history, 'touched').map(c => c.login), ['touched', 'fresh'])
})
