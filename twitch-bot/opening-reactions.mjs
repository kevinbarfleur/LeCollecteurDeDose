// The bot's reaction in the chat when a player has opened their boosters on the site and found a T0
// among them. The bot never says what came out of a booster when it gives it (chat-boosters.mjs):
// the player discovers it on the site, and the chat learns of the T0 only once they saw it. The site
// marks the opening seen and the database wakes the bot (db/neon/031_opening_reveal.sql, NOTIFY
// collector_opening). Each line is drawn at random among its variants; the admin may replace them
// (collector.admin_event_messages, scenario 'openings').

/** Every line the bot says for an opening, with its variables and its default variants. */
export const openingLineSlots = {
  jackpot: { label: 'Une T0', tokens: ['login', 'card'], defaults: [
    '@{login} vient de mettre la main sur une T0 : {card}. Le Collecteur est jaloux.',
    'Une T0 sort des boosters de @{login} : {card}. Certains naissent avec une Divine dans la bouche.',
    '@{login} ouvre ses boosters et tombe sur {card}, une T0. La dose était bonne. GG !',
    'Alerte T0 ! @{login} repart avec {card}.',
    '{card}, une T0, chez @{login}. Personne ne s\'y attendait.',
  ] },
  jackpot_foil: { label: 'Une T0 foil', tokens: ['login', 'card'], defaults: [
    '@{login} sort une T0 foil : {card}. Ça brille jusqu\'ici. GG !',
    'T0 et foil pour @{login} : {card}. Ça devrait être interdit.',
    'Le booster de @{login} crachait de la lumière : {card}, une T0 foil.',
    '{card} en foil, une T0, chez @{login}. Le Collecteur en pleure.',
  ] },
  jackpot_many: { label: 'Plusieurs T0', tokens: ['login', 'card', 'count'], defaults: [
    '@{login} sort {count} T0 d\'un coup, dont {card}. Quelqu\'un vérifie ses boosters ?',
    '{count} T0 pour @{login}, dont {card}. Le RNG a choisi son camp.',
    '@{login} a vidé la réserve : {count} T0, dont {card}. GG !',
  ] },
}

export function validOpeningTemplate(slot, template) {
  const definition = Object.hasOwn(openingLineSlots, slot) ? openingLineSlots[slot] : undefined
  if (!definition || typeof template !== 'string' || !template.trim() || Array.from(template).length > 260 ||
    /[\x00-\x1f\x7f]/.test(template)) return false
  const rest = template.replace(/\{([A-Za-z]+)\}/g, (match, key) => definition.tokens.includes(key) ? '' : match)
  return !/[{}]/.test(rest)
}

/**
 * The line for a revealed opening ({ login, cards: [{ uid, foil, name }] }, the T0 cards, foils first),
 * from the custom variants (by slot) or the defaults; undefined when there is nothing to say.
 */
export function openingMessage(notice, names, random = Math.random, custom = {}) {
  const cards = Array.isArray(notice?.cards) ? notice.cards : []
  const login = typeof notice?.login === 'string' && /^\w{1,25}$/.test(notice.login) ? notice.login : undefined
  if (!cards.length || !login) return undefined
  const best = cards[0]
  const named = (typeof best.name === 'string' && best.name) || names.get(best.uid)
  if (!named) return undefined
  const slot = cards.length > 1 ? 'jackpot_many' : best.foil ? 'jackpot_foil' : 'jackpot'
  const variants = custom[slot]?.length ? custom[slot] : openingLineSlots[slot].defaults
  const template = variants[Math.floor(random() * variants.length)] ?? openingLineSlots[slot].defaults[0]
  const card = slot === 'jackpot_many' && best.foil ? `${named} (foil)` : named
  return template.replaceAll('{login}', login).replaceAll('{card}', card).replaceAll('{count}', String(cards.length))
}

/** Reads a notification of a revealed opening and says the matching line in the chat. */
export function createOpeningAnnouncer({ pool, names, say, canRun = () => true }) {
  return async payload => {
    let notice
    try { notice = JSON.parse(payload) } catch { return }
    if (!canRun()) return
    try {
      const { rows } = await pool.query("SELECT slot,variants FROM collector.admin_event_messages WHERE scenario='openings'")
        .catch(() => ({ rows: [] }))
      const line = openingMessage(notice, names, Math.random, Object.fromEntries(rows.map(row => [row.slot, row.variants])))
      if (line) await say(line)
    } catch (error) {
      console.warn('Opening reaction unavailable:', error.code ?? error.name)
    }
  }
}
