const common = { title: 'Vaal Roulette', username: 'Exile', card: 'Headhunter', variant: 'standard', result: '@Exile reçoit Headhunter' }
const step = (label, text, tokens, example = {}) => ({
  label, text, tokens: ['title', 'username', 'result', ...tokens], example: { ...common, ...example },
})
export const eventMessageSlots = {
  start: { label: 'Annonce d’ouverture', tokens: ['title', 'count'], example: { title: common.title, count: '2' } },
  end: { label: 'Annonce de fin', tokens: ['title', 'count'], example: { title: common.title, count: '2' } },
  gain_orb: step('Gain d’une orbe', '@{username} gagne une orbe de Vaal', []),
  lose_orb: step('Perte d’une orbe', '@{username} perd une orbe de Vaal', []),
  gift: step('Carte offerte', '@{username} reçoit {card}', ['card', 'count'], { count: '1' }),
  foil: step('Carte devenue foil', '@{username} · {card} devient foil', ['card']),
  dull: step('Carte redevenue standard', '@{username} · {card} devient standard', ['card']),
  remove: step('Carte détruite', '@{username} perd {card} ({variant})', ['card', 'variant']),
  copy: step('Copie offerte', '@{username} reçoit une copie standard de {card}', ['card']),
  transfer: step('Carte transférée', '{card} ({variant}) passe de @{username} à @{targetUsername}', ['card', 'variant', 'targetUsername'], { targetUsername: 'ExileDeux' }),
  swap: step('Carte remplacée', '@{username} · {oldCard} devient {newCard} ({variant})', ['oldCard', 'newCard', 'variant'], { oldCard: 'Headhunter', newCard: 'Mageblood' }),
  atlas: step('Influence de l’Atlas', '@{username} gagne un bonus foil sur sa prochaine Vaal d’une carte standard', ['boostPercent'], { boostPercent: '10' }),
}
const descriptions = {
  blessing_rngesus: ['bonus', 'Ajoute une orbe de Vaal à la réserve du joueur.', ['gain_orb']],
  cartographer_gift: ['bonus', 'Offre une carte standard tirée dans le set actif ou parmi les easter eggs éligibles.', ['gift']],
  einhar_approved: ['bonus', 'Transforme une carte standard de la collection en foil.', ['foil']],
  heist_tax: ['malus', 'Retire une orbe de Vaal à un joueur qui en possède au moins une.', ['lose_orb']],
  alch_misclick: ['mixed', 'Remplace une carte par une autre carte du set actif ou des easter eggs, en conservant sa finition.', ['swap']],
  atlas_influence: ['bonus', 'Ajoute 10 points de chance de foil à la prochaine Vaal d’une carte standard. Un bonus déjà actif ne se cumule pas.', ['atlas']],
  mirror_moment: ['bonus', 'Ajoute une copie standard d’une carte que le joueur possède déjà.', ['copy']],
  trade_scam: ['malus', 'Transfère une carte de la cible à un autre joueur éligible. Sa finition est conservée.', ['transfer']],
  chris_wilson: ['malus', 'Fait perdre sa finition à une carte foil. La carte reste dans la collection.', ['dull']],
  sirus: ['malus', 'Détruit un exemplaire d’une carte de la cible, quelle que soit sa finition.', ['remove']],
  bow_meta: ['bonus', 'Transforme un arc ou un carquois standard en foil chez les joueurs éligibles.', ['foil']],
  caster_supremacy: ['bonus', 'Transforme une baguette, un sceptre ou une dague runique standard en foil.', ['foil']],
  divine_blessing: ['bonus', 'Transforme une carte standard en foil pour chaque joueur retenu.', ['foil']],
  melee_funeral: ['malus', 'Détruit une arme de mêlée T3, ou T2 si le joueur ne possède aucune arme T3 éligible.', ['remove']],
  harvest_nerf: ['malus', 'Retire la finition foil à un bijou ou une pièce d’armure de la collection.', ['dull']],
  aura_stacker_rip: ['malus', 'Peut retirer le foil à un bijou puis détruire un bijou T3. Chaque effet demande une carte éligible.', ['dull','remove']],
  vaal_roulette: ['mixed', 'Tire à pile ou face : une carte standard devient foil ou une carte standard est détruite.', ['foil','remove']],
  mirror_event: ['bonus', 'Ajoute une copie standard d’une carte déjà possédée pour chaque joueur retenu.', ['copy']],
  heist_gone_wrong: ['malus', 'Transfère une carte à un partenaire éligible, en conservant sa finition. Les deux joueurs sont comptés.', ['transfer']],
  steelmage_rip: ['malus', 'Détruit une carte en privilégiant une T0, puis une T1, puis une T2.', ['remove']],
  league_start: ['bonus', 'Offre deux cartes standard du set actif ou des easter eggs à chaque joueur retenu.', ['gift']],
  league_end_fire_sale: ['mixed', 'Peut passer une carte standard en foil, détruire une carte ou laisser la collection telle quelle.', ['foil','remove']],
  flashback_event: ['bonus', 'Offre une carte et peut en plus transformer une carte standard en foil.', ['foil','gift']],
  path_of_math_drama: ['malus', 'Transfère une carte à un autre joueur, puis peut retirer la finition foil à un bijou restant.', ['transfer','dull']],
  patch_notes: ['mixed', 'Peut passer un arc ou un carquois en foil et détruire une arme de mêlée T3 ou T2.', ['foil','remove']],
}

export function scenarioDetails(entries) {
  return Object.entries(entries).map(([id, definition]) => {
    const details = descriptions[id]
    if (!details) throw new Error('Description manquante pour ' + id)
    const [tone, description, effects] = details
    return {
      id, title: definition.title, group: definition.group, needsPartner: definition.needsPartner,
      tone, description, slots: ['start', ...effects, 'end'].map(key => {
        const { example: defaults, ...slot } = eventMessageSlots[key]
        const example = { ...defaults, title: definition.title }
        if (key === 'start' || key === 'end') example.count = definition.group || definition.needsPartner ? '2' : '1'
        if (key === 'gift' && id === 'league_start') {
          example.card = 'Headhunter, Astramentis'
          example.count = '2'
        }
        if (slot.text) example.result = formatEventTemplate(slot.text, example)
        return { key, ...slot, example }
      }),
    }
  })
}

export function allowedScenarioSlot(scenario, slot) {
  const effects = descriptions[scenario]?.[2]
  return Boolean(effects && (slot === 'start' || slot === 'end' || effects.includes(slot)))
}

export function validEventTemplate(slot, template) {
  const definition = Object.hasOwn(eventMessageSlots, slot) ? eventMessageSlots[slot] : undefined
  if (!definition || typeof template !== 'string' || !template.trim() || Array.from(template).length > 260 ||
    /[\x00-\x1f\x7f]/.test(template)) return false
  const rest = template.replace(/\{([A-Za-z]+)\}/g, (match, key) => definition.tokens.includes(key) ? '' : match)
  return !/[{}]/.test(rest)
}

export function formatEventTemplate(template, values) {
  return template.replace(/\{([A-Za-z]+)\}/g, (_, key) => String(values[key] ?? '')).replace(/\s+/g, ' ').trim()
}

export function eventChatLines({ title, summary, plans = [] }, messages = {}, choose = Math.random) {
  const variant = slot => {
    const options = messages[slot]
    return Array.isArray(options) && options.length ? options[Math.floor(choose() * options.length)] : undefined
  }
  const whole = { title, count: new Set(plans.flatMap(plan => plan.players ?? [])).size }
  const intro = variant('start')
  const outro = variant('end')
  const normalize = value => Array.from(title + ' · ' + value.replace(/[\x00-\x1f\x7f]+/g, ' ')).slice(0, 440).join('')
  const lines = summary.map((result, index) => {
    const notices = plans[index]?.notices ?? []
    const selected = notices.map(notice => ({ notice, template: variant(notice.slot) }))
    if (!selected.some(({ template }) => template)) return normalize(result)
    return normalize(selected.map(({ notice, template }) => template
      ? formatEventTemplate(template, { ...notice.values, result: notice.text, title })
      : notice.text).join(' · '))
  })
  if (intro) lines.unshift(normalize(formatEventTemplate(intro, whole)))
  if (outro) lines.push(normalize(formatEventTemplate(outro, whole)))
  return lines
}
