const pick = items => items.length ? items[Math.floor(Math.random() * items.length)] : undefined
const bows = /^(bows?|quivers?)$/i
const caster = /^(wands?|scepters?|sceptres?|rune daggers?)$/i
const weapons = /swords?|axe|mace|staff|staves|claw|dagger|spear|flail/i
const jewellery = /^(rings?|amulets?|belts?)$/i
const armour = /body armou?r|helmet|glove|boot|shield|buckler/i
const byClass = (pattern) => stack => pattern.test(stack.itemClass)
const byTier = (tier) => stack => stack.tier === tier
const matchAny = () => true

function weightedCard(cards, excluded) {
  return cards.filter(card => card.uid !== excluded).reduce((best, card) => {
    const score = -Math.log(1 - Math.random()) / Number(card.weight)
    return !best || score < best.score ? { card, score } : best
  }, null)?.card
}

const playerChange = (player, { slot, tokens, ...values }) => ({
  changes: [], players: [player], ...values,
  notices: [{ slot, text: values.text, values: { username: player.login, ...tokens } }],
})
const debit = (player, stack) => ({ player, stack, delta: -1 })
const credit = (player, stack, variant = 'normal') => ({ player, stack: { ...stack, variant }, delta: 1 })
const choose = (player, filter) => pick(player.stacks.filter(filter))

function convert(player, from, to, filter = matchAny) {
  const stack = choose(player, s => s.variant === from && filter(s))
  if (!stack) return
  return playerChange(player, {
    changes: [debit(player, stack), credit(player, stack, to)],
    slot: to === 'foil' ? 'foil' : 'dull', tokens: { card: stack.name },
    text: `@${player.login} · ${stack.name} devient ${to === 'foil' ? 'foil' : 'standard'}`,
  })
}

function remove(player, filter = matchAny, tiers = []) {
  const stack = tiers.length
    ? tiers.map(tier => () => choose(player, s => s.tier === tier && filter(s))).reduce((card, get) => card ?? get(), undefined)
    : choose(player, filter)
  if (!stack) return
  return playerChange(player, { changes: [debit(player, stack)], slot: 'remove', tokens: { card: stack.name, variant: stack.variant }, text: `@${player.login} perd ${stack.name} (${stack.variant})` })
}

function gift(player, pool, count = 1) {
  const cards = Array.from({ length: count }, () => weightedCard(pool)).filter(Boolean)
  if (cards.length !== count) return
  return playerChange(player, {
    changes: cards.map(card => credit(player, card)),
    slot: 'gift', tokens: { card: cards.map(card => card.name).join(' et '), count },
    text: `@${player.login} reçoit ${cards.map(card => card.name).join(' et ')}`,
  })
}

function copy(player) {
  const stack = choose(player, matchAny)
  if (!stack) return
  return playerChange(player, { changes: [credit(player, stack)], slot: 'copy', tokens: { card: stack.name }, text: `@${player.login} reçoit une copie standard de ${stack.name}` })
}

function transfer(player, _pool, partner) {
  const stack = choose(player, matchAny)
  if (!stack || !partner) return
  return playerChange(player, {
    players: [player, partner], changes: [debit(player, stack), credit(partner, stack, stack.variant)],
    slot: 'transfer', tokens: { card: stack.name, variant: stack.variant, targetUsername: partner.login },
    text: `${stack.name} (${stack.variant}) passe de @${player.login} à @${partner.login}`,
  })
}

function swap(player, pool) {
  const stack = choose(player, matchAny)
  const replacement = stack && weightedCard(pool, stack.uid)
  if (!replacement) return
  return playerChange(player, {
    changes: [debit(player, stack), credit(player, replacement, stack.variant)],
    slot: 'swap', tokens: { oldCard: stack.name, newCard: replacement.name, variant: stack.variant },
    text: `@${player.login} · ${stack.name} devient ${replacement.name} (${stack.variant})`,
  })
}

function follow(plan, player, next) {
  if (!plan) return
  const stacks = new Map(player.stacks.map(stack => [`${stack.uid}:${stack.variant}`, { ...stack }]))
  for (const { stack, delta, player: owner } of plan.changes) {
    if (owner.id !== player.id) continue
    const key = `${stack.uid}:${stack.variant}`
    const current = stacks.get(key)
    const quantity = (current?.quantity ?? 0) + delta
    if (quantity > 0) stacks.set(key, { ...stack, quantity })
    else stacks.delete(key)
  }
  const second = next({ ...player, stacks: [...stacks.values()] })
  return second ? { ...plan, changes: [...plan.changes, ...second.changes], notices: [...plan.notices, ...second.notices], text: `${plan.text} · ${second.text}` } : plan
}

const shine = (p, filter) => convert(p, 'normal', 'foil', filter)
const dull = (p, filter) => convert(p, 'foil', 'normal', filter)
const melee = p => remove(p, byClass(weapons), ['T3', 'T2'])
const individual = (weight, title, apply, needsPartner = false) => ({ weight, title, apply, needsPartner, group: false })
const group = (title, apply, needsPartner = false) => ({ title, apply, needsPartner, group: true })

// The weights of the automatic draw, out of 100: about half good (46), a tenth neutral (the swap),
// the rest bad (44). The first table (67 good, 23 bad) gave almost only gifts on the opening night
// (December 11, 2026: 4 bad events out of 31). A bad event only falls on someone it can hurt (an orb
// to lose, a foil to dull): the bot tries the people present one after another.
export const scenarios = {
  blessing_rngesus: individual(14, 'Blessing of RNGesus', p => playerChange(p, { orbs: 1, slot: 'gain_orb', text: `@${p.login} gagne une orbe de Vaal` })),
  cartographer_gift: individual(14, "Cartographer’s Gift", gift),
  einhar_approved: individual(8, 'Einhar Approved', p => shine(p)),
  heist_tax: individual(16, 'Heist Tax', p => p.orbs > 0 && playerChange(p, { orbs: -1, slot: 'lose_orb', text: `@${p.login} perd une orbe de Vaal` })),
  alch_misclick: individual(10, 'Alch & Go Misclick', swap),
  atlas_influence: individual(6, 'Atlas Influence', p => !p.atlas && playerChange(p, { atlas: true, slot: 'atlas', tokens: { boostPercent: 10 }, text: `@${p.login} gagne un bonus foil sur sa prochaine Vaal d’une carte standard` })),
  mirror_moment: individual(4, 'Mirror-tier Moment', copy),
  trade_scam: individual(10, 'Trade Scam', transfer, true),
  chris_wilson: individual(10, "Chris Wilson’s Vision", p => dull(p)),
  sirus: individual(8, 'Sirus Voice Line', p => remove(p)),

  bow_meta: group('Bow Meta', p => shine(p, byClass(bows))),
  caster_supremacy: group('Caster Supremacy', p => shine(p, byClass(caster))),
  divine_blessing: group('Divine Blessing', p => shine(p)),
  melee_funeral: group('Melee Funeral', melee),
  harvest_nerf: group('Harvest Nerf', p => dull(p, s => jewellery.test(s.itemClass) || armour.test(s.itemClass))),
  aura_stacker_rip: group('Aura Stacker RIP', p => {
    const destroy = q => remove(q, s => jewellery.test(s.itemClass) && byTier('T3')(s))
    return follow(dull(p, byClass(jewellery)), p, destroy) ?? destroy(p)
  }),
  vaal_roulette: group('Vaal Roulette', p => Math.random() < .5 ? shine(p) : remove(p, s => s.variant === 'normal')),
  mirror_event: group('Mirror of Kalandra', copy),
  heist_gone_wrong: group('Heist Gone Wrong', transfer, true),
  steelmage_rip: group('Steelmage RIP', p => remove(p, matchAny, ['T0','T1','T2'])),
  league_start: group('League Start', (p, pool) => gift(p, pool, 2)),
  league_end_fire_sale: group('Fire Sale', p => {
    const roll = Math.random()
    return roll < .33 ? shine(p) : roll < .66 ? remove(p) : null
  }),
  flashback_event: group('Flashback Event', (p, pool) => follow(shine(p), p, q => gift(q, pool)) ?? gift(p, pool)),
  path_of_math_drama: group('Path of Math Drama', (p, pool, partner) => follow(transfer(p, pool, partner), p, q => dull(q, byClass(jewellery))), true),
  patch_notes: group('Patch Notes', p => follow(shine(p, byClass(bows)), p, melee) ?? melee(p)),
}

// One automatic event in seven is a group event, when enough people are present for it (decision of
// December 13, 2026); it falls on several people drawn like an individual event's one.
export const GROUP_SHARE = 1 / 7
export const GROUP_MIN_PRESENT = 3

/** The event of an automatic window: a group event one time in seven when `group` allows it. */
export function randomScenario(random = Math.random, { group = false } = {}) {
  if (group && random() < GROUP_SHARE) {
    const groups = Object.keys(scenarios).filter(key => scenarios[key].group)
    return groups[Math.floor(random() * groups.length)] ?? groups[0]
  }
  let roll = random() * 100
  for (const [key, { weight }] of Object.entries(scenarios)) {
    if (weight && (roll -= weight) < 0) return key
  }
  return 'blessing_rngesus'
}
