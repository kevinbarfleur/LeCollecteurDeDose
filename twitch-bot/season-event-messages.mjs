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

// The sign of every event, at the head of its lines in the chat: recognized at a glance.
export const scenarioSigns = {
  blessing_rngesus: '✨', cartographer_gift: '🗺️', einhar_approved: '🐾', heist_tax: '💸', alch_misclick: '🧪',
  atlas_influence: '🌐', mirror_moment: '🪞', trade_scam: '🤝', chris_wilson: '👁️', sirus: '🌀',
  bow_meta: '🏹', caster_supremacy: '🔮', divine_blessing: '🌟', melee_funeral: '⚰️', harvest_nerf: '🌾',
  aura_stacker_rip: '💀', vaal_roulette: '🎰', mirror_event: '🪞', heist_gone_wrong: '🚨', steelmage_rip: '🪦',
  league_start: '🚀', league_end_fire_sale: '🔥', flashback_event: '⏪', path_of_math_drama: '🧮', patch_notes: '📜',
}

// The default lines of every individual event and effect (docs/ton/EVENEMENTS-DU-CHAT.md): what
// happens, then a short joke. A group event says its result in one line (groupResultLine). One is drawn each time; the lines the admin writes (collector.admin_event_messages) come
// first.
export const scenarioLines = {
  blessing_rngesus: { gain_orb: [
    '+1 orbe de Vaal pour @{username}. Va brick quelque chose avec.',
    '@{username} gagne une orbe de Vaal. La RNG t’aime, profite tant que ça dure.',
    '@{username} reçoit une orbe de Vaal. Gratuite, pour une fois.',
  ] },
  cartographer_gift: { gift: [
    '{card} tombe dans le Coffre de @{username}. Loot gratuit, GG.',
    '@{username} reçoit {card}. Trouvée au fond d’une map, même pas de boss.',
    '@{username} loot {card}. Le Cartographe régale.',
  ] },
  einhar_approved: {
    foil: [
      '{card} de @{username} devient foil. « Ha ha ! You are captured ! »',
      'Einhar capture {card} de @{username} et la rend foil. Belle bête.',
      '@{username} : {card} passe foil. Einhar valide.',
    ],
    // Under No Balls, Einhar may give a standard copy instead of the foil
    copy: ['Einhar n’arrive pas à capturer : @{username} reçoit une copie standard de {card}.'],
  },
  heist_tax: { lose_orb: [
    '@{username} se fait taxer une orbe de Vaal. Pas de reçu.',
    '−1 orbe de Vaal pour @{username}. Le Heist prend toujours sa part.',
    '@{username} perd une orbe de Vaal. Karst l’a « empruntée ».',
  ] },
  alch_misclick: { swap: [
    '@{username} : {oldCard} devient {newCard}. Mauvais clic, bonne pioche ?',
    '{oldCard} de @{username} se transforme en {newCard}. Personne n’a rien vu.',
    '@{username} voulait juste trier son Coffre. {oldCard} est maintenant {newCard}.',
  ] },
  atlas_influence: { atlas: [
    '@{username} gagne un bonus foil sur sa prochaine Vaal d’une carte standard. Fonce à l’Autel.',
    'L’Atlas penche du côté de @{username} : bonus foil sur sa prochaine Vaal d’une carte standard.',
    '@{username} : ta prochaine Vaal d’une carte standard a plus de chances de finir foil. Choisis bien.',
  ] },
  mirror_moment: { copy: [
    '@{username} reçoit une copie de {card}. Un mirror, en vrai.',
    '{card} de @{username} est dupliquée. Mirror-tier, littéralement.',
    'Un exemplaire de plus de {card} pour @{username}. Les doublons, ça se fête aussi.',
  ] },
  trade_scam: { transfer: [
    '@{targetUsername} repart avec {card} de @{username}. Toujours relire la fenêtre d’échange.',
    '{card} passe de @{username} à @{targetUsername}. « ty », et il a quitté la party.',
    '@{username} se fait scam : {card} file chez @{targetUsername}.',
  ] },
  chris_wilson: { dull: [
    '@{username} : {card} redevient standard. Nerf prévu, nerf livré.',
    '{card} de @{username} perd son foil. C’était trop fort, apparemment.',
    'Le foil de {card} (@{username}) n’était « pas dans la vision du jeu ».',
  ] },
  sirus: { remove: [
    '« Die. » {card} de @{username} part en fumée.',
    '@{username} perd {card}. Sirus ne s’est même pas levé.',
    'Un exemplaire de {card} disparaît du Coffre de @{username}. « Die. »',
  ] },
}

// The group events (decision of December 13, 2026): the bot announces the event when its window opens,
// then says its result in one line once it fell on several people of the chat.
export const groupAnnouncements = {
  bow_meta: 'Les arcs sont méta ce soir. Quelques archers du chat vont en profiter.',
  caster_supremacy: 'Les casters reprennent le pouvoir. Quelques exilés du chat vont briller.',
  divine_blessing: 'Une bénédiction tombe sur le chat. Quelques exilés vont en profiter.',
  mirror_event: 'Un Mirror of Kalandra traîne dans le chat. Quelques exilés vont dupliquer une carte.',
  league_start: 'Nouvelle ligue ! Quelques exilés du chat reçoivent leur kit de départ.',
  flashback_event: 'Retour aux vieilles ligues. Quelques exilés du chat vont en profiter.',
  melee_funeral: 'Le mêlée est mort, encore. Quelques exilés du chat vont perdre une arme.',
  harvest_nerf: 'Harvest se fait nerf. Quelques foils du chat vont perdre leur éclat.',
  aura_stacker_rip: 'Les aura stackers pleurent. Quelques bijoux du chat vont y passer.',
  heist_gone_wrong: 'Un Heist tourne mal. Quelques cartes du chat vont changer de main.',
  steelmage_rip: 'RIP Steelmage. Quelques exilés du chat vont perdre une grosse carte.',
  path_of_math_drama: 'Drama sur les maths de GGG. Quelques exilés du chat vont le sentir passer.',
  vaal_roulette: 'La roulette tourne. Pour quelques exilés du chat, ce sera foil ou fumée.',
  league_end_fire_sale: 'Fin de ligue, tout doit disparaître. Quelques exilés du chat vont voir.',
  patch_notes: 'Les patch notes tombent. Buff ou nerf, quelques exilés du chat vont le découvrir.',
}
// How the result of a group event names each card, and what happened to it (one, several)
const groupEffects = {
  foil: { item: '{card} (@{username})', verb: ['passe foil', 'passent foil'] },
  dull: { item: '{card} (@{username})', verb: ['redevient standard', 'redeviennent standard'] },
  remove: { item: '{card} (@{username})', verb: ['part en fumée', 'partent en fumée'] },
  copy: { item: '{card} (@{username})', verb: ['est dupliquée', 'sont dupliquées'] },
  gift: { item: '{card} pour @{username}', verb: ['', ''] },
  transfer: { item: '{card} (@{username} → @{targetUsername})', verb: ['change de main', 'changent de main'] },
}
const listed = items => items.length > 1 ? `${items.slice(0, -1).join(', ')} et ${items.at(-1)}` : items[0] ?? ''

/** The sign and the name of an event, at the head of its lines. */
export function eventHead(scenario, title) {
  return scenario && scenarioSigns[scenario] ? `${scenarioSigns[scenario]} ${title}` : title
}

/** The line that announces a group event when its window opens (the admin's « start » first). */
export function groupAnnouncement({ scenario, title }, messages = {}, choose = Math.random) {
  const custom = Array.isArray(messages.start) && messages.start.length ? messages.start[Math.floor(choose() * messages.start.length)] : undefined
  const text = custom ? formatEventTemplate(custom, { title, count: '' }) : groupAnnouncements[scenario] ?? ''
  return Array.from(`${eventHead(scenario, title)} arrive · ${text}`.replace(/[\x00-\x1f\x7f]+/g, ' ')).slice(0, 440).join('')
}

/** The line when a group event finds nobody to fall on. */
export function groupEmptyLine({ scenario, title }) {
  return `${eventHead(scenario, title)} · Personne à portée cette fois.`
}

/** The result of a group event in one line: who, which card, what happened. */
export function groupResultLine({ scenario, title, plans = [] }) {
  const people = new Set(plans.flatMap(plan => plan.players ?? []))
  const bySlot = new Map()
  const asides = []
  for (const notice of plans.flatMap(plan => plan.notices ?? [])) {
    const effect = groupEffects[notice.slot]
    if (!effect) { asides.push(notice.text); continue }
    const items = bySlot.get(notice.slot) ?? []
    items.push(formatEventTemplate(effect.item, notice.values ?? {}))
    bySlot.set(notice.slot, items)
  }
  const sentences = [...bySlot].map(([slot, items]) => {
    const verb = groupEffects[slot].verb[items.length > 1 ? 1 : 0]
    return verb ? `${listed(items)} ${verb}` : listed(items)
  })
  const count = `${people.size} ${people.size > 1 ? 'exilés' : 'exilé'}`
  const line = `${eventHead(scenario, title)} · ${count} : ${sentences.join(' ; ')}.${asides.length ? ' ' + asides.join(' ') : ''}`
  return Array.from(line.replace(/[\x00-\x1f\x7f]+/g, ' ')).slice(0, 480).join('')
}

/** The tone of an event (bonus, malus, mixed) and the effects it can have, for the site's panel. */
export function scenarioTone(scenario) {
  const details = descriptions[scenario]
  return details ? { tone: details[0], effects: details[2] } : null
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
        const own = scenarioLines[id]?.[key]?.[0]
        if (own) example.result = formatEventTemplate(own, example)
        else if (slot.text) example.result = formatEventTemplate(slot.text, example)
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

export function eventChatLines({ scenario, title, summary, plans = [], group = false }, messages = {}, choose = Math.random, { announced = false } = {}) {
  if (group) {
    const lines = announced ? [] : [groupAnnouncement({ scenario, title }, messages, choose)]
    lines.push(plans.length ? groupResultLine({ scenario, title, plans }) : groupEmptyLine({ scenario, title }))
    const end = Array.isArray(messages.end) && messages.end.length ? messages.end[Math.floor(choose() * messages.end.length)] : undefined
    if (end) lines.push(`${eventHead(scenario, title)} · ${formatEventTemplate(end, { title, count: plans.length })}`)
    return lines
  }
  const own = (scenario && scenarioLines[scenario]) || {}
  const variant = slot => {
    const custom = messages[slot]
    const options = Array.isArray(custom) && custom.length ? custom : own[slot]
    return Array.isArray(options) && options.length ? options[Math.floor(choose() * options.length)] : undefined
  }
  const head = eventHead(scenario, title)
  const whole = { title, count: new Set(plans.flatMap(plan => plan.players ?? [])).size }
  const intro = variant('start')
  const outro = variant('end')
  const normalize = value => Array.from(head + ' · ' + value.replace(/[\x00-\x1f\x7f]+/g, ' ')).slice(0, 440).join('')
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
