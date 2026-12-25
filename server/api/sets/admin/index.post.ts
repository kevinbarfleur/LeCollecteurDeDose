import { createHash } from 'node:crypto'
import { scenarios } from '~/twitch-bot/season-scenarios.mjs'
import { allowedScenarioSlot, validEventTemplate } from '~/twitch-bot/season-event-messages.mjs'
import { templeLineSlots, validTempleTemplate } from '~/twitch-bot/season-temple.mjs'
import { openingLineSlots, validOpeningTemplate } from '~/twitch-bot/opening-reactions.mjs'
import { botLineKinds, validBotLine } from '~/twitch-bot/bot-lines.mjs'
import { cardByUid } from '~/utils/staticCardCatalog'


const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const maxArt = 2 * 1024 * 1024
const settingKeys = ['altar_open', 'activity_visible', 'maintenance', 'chat_boosters', 'chat_vaals', 'chat_events'] as const
const playerPowers = ['unlock', 'lock', 'shield_give', 'shield_remove', 'reprieve_release', 'hold_clear', 'runes', 'ward_remove', 'offer_withdraw']
// The refusals of the database for the admin's hand on players and sessions, by message, to their text.
const ruleRefusals: Record<string, string> = {
  'A shield is already active': 'playerPower.shieldActive', 'The ascendancy is worn': 'playerPower.worn', 'Unknown offer': 'playerPower.unknownOffer',
  'Invalid runes': 'playerPower.invalidRunes', 'Player not found': 'playerPower.unknownPlayer', 'The Temple cannot be cancelled': 'templeOver',
  'The gift is not running': 'giftNotRunning',
}
const invalid = (statusMessage = wording('seasonAdmin.errors.invalidAction')) => createError({ statusCode: 400, statusMessage })

function text(value: unknown, length: number, required = false) {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || value.length > length || (required && !value.trim())) throw invalid(wording('seasonAdmin.errors.invalidField'))
  return value.trim()
}

function artwork(value: unknown) {
  if (typeof value !== 'string' || value.length > Math.ceil(maxArt * 4 / 3) + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw invalid(wording('seasonAdmin.errors.invalidImage'))
  }
  const bytes = Buffer.from(value, 'base64')
  if (bytes.length > maxArt || bytes.length < 20) throw invalid(wording('seasonAdmin.errors.invalidImage'))
  let mime: string | undefined
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && bytes.toString('ascii', 12, 16) === 'IHDR') {
    const width = bytes.readUInt32BE(16)
    const height = bytes.length >= 24 ? bytes.readUInt32BE(20) : 0
    if (width > 0 && height > 0 && width <= 4096 && height <= 4096) mime = 'image/png'
  } else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217) {
    mime = 'image/jpeg'
  } else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    mime = 'image/webp'
  } else if (['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6)) &&
    Math.max(bytes.readUInt16LE(6), bytes.readUInt16LE(8)) <= 4096) {
    mime = 'image/gif'
  }
  if (!mime) throw invalid(wording('seasonAdmin.errors.imageFormat'))
  return { bytes, mime, digest: createHash('sha256').update(bytes).digest('hex') }
}

async function cardPayload(data: Record<string, unknown>) {
  const uid = data.uid
  if (uid != null && (typeof uid !== 'number' || !Number.isInteger(uid) || uid < 1 || uid > 2147483647)) throw invalid()
  const name = text(data.name, 140, true)
  const itemClass = text(data.itemClass, 80, true)
  const flavourText = text(data.flavourText, 1500)
  const tier = text(data.tier, 2, true)
  const weight = data.weight
  if (!['T0','T1','T2','T3'].includes(tier) || typeof weight !== 'number' ||
    !Number.isFinite(weight) || weight < .0001 || weight > 100 || typeof data.enabled !== 'boolean') throw invalid(wording('seasonAdmin.errors.invalidTierOrWeight'))
  const slug = typeof uid === 'number' ? null : 'community-' + text(data.slug, 70, true)
  if (slug && !/^community-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw invalid(wording('seasonAdmin.errors.invalidCardId'))
  const image = data.image ? artwork(data.image) : undefined
  const previous = typeof uid === 'number'
    ? (await seasonDb().query('SELECT data FROM collector.card_descriptors WHERE uid=$1', [uid])).rows[0]?.data ?? cardByUid.get(uid)
    : undefined
  if (uid != null && !previous) throw createError({ statusCode: 404, statusMessage: wording('seasonAdmin.errors.cardNotFound') })
  if (!image && !previous) throw invalid(wording('seasonAdmin.errors.missingImage'))
  const descriptor = {
    name, itemClass, flavourText: flavourText || null, wikiUrl: previous?.wikiUrl ?? '',
    rarity: previous?.rarity ?? 'Unique', tier,
    gameData: {
      weight,
      img: image ? '/api/sets/art/' + image.digest : previous.gameData.img,
      foilImg: image ? '/api/sets/art/' + image.digest : previous.gameData.foilImg,
    },
  }
  return { payload: { uid: uid ?? null, slug, tier, weight, enabled: data.enabled, descriptor }, image }
}

export default defineEventHandler(async event => {
  const actor = await requireSeasonAdmin(event)
  if (getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  if (Number(getHeader(event, 'content-length')) > 2_900_000) throw createError({ statusCode: 413 })
  const raw = await readRawBody(event)
  if (!raw || Buffer.byteLength(raw) > 2_900_000) throw createError({ statusCode: 413 })
  let body: { action?: string, requestId?: string, data?: Record<string, unknown> }
  try { body = JSON.parse(raw) } catch { throw invalid() }
  if (!body?.requestId || !uuid.test(body.requestId) || typeof body.action !== 'string') throw invalid()
  const data = body.data ?? {}
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw invalid()
  let payload: Record<string, unknown> = {}
  let image: ReturnType<typeof artwork> | undefined

  switch (body.action) {
    case 'card': ({ payload, image } = await cardPayload(data)); break
    case 'settings':
      for (const [key, value] of Object.entries(data)) {
        if (!settingKeys.some(setting => setting === key) || (typeof value !== 'boolean' && !(key.startsWith('chat_') && value === null))) throw invalid()
        payload[key] = value
      }
      break
    case 'event': {
      const scenario = text(data.scenario, 80, true)
      const target = text(data.target, 26).toLowerCase().replace(/^@/, '')
      if (!Object.hasOwn(scenarios, scenario) || (target && !/^[a-z0-9_]{1,25}$/.test(target))) throw invalid(wording('seasonAdmin.errors.invalidEvent'))
      payload = { scenario, target: target || null }
      break
    }
    case 'event_messages': {
      const scenario = text(data.scenario, 80, true)
      const slot = text(data.slot, 40, true)
      if (!Object.hasOwn(scenarios, scenario) || !allowedScenarioSlot(scenario, slot) || !Array.isArray(data.variants)
        || data.variants.length > 8 || data.variants.some(variant => !validEventTemplate(slot, variant))) {
        throw invalid(wording('seasonAdmin.errors.invalidEventMessages'))
      }
      payload = { scenario, slot, variants: data.variants.map((variant: string) => variant.trim()) }
      break
    }
    case 'temple_lines': {
      // The bot's lines for the Temple; no variant brings the defaults back.
      const slot = text(data.slot, 40, true)
      if (!Object.hasOwn(templeLineSlots, slot) || !Array.isArray(data.variants) || data.variants.length > 8
        || data.variants.some(variant => !validTempleTemplate(slot, variant))) {
        throw invalid(wording('seasonAdmin.errors.invalidTempleLines'))
      }
      payload = { scenario: 'temple', slot, variants: data.variants.map((variant: string) => variant.trim()) }
      break
    }
    case 'opening_lines': {
      // The bot's reactions to the T0 a player found in their boosters; no variant brings the defaults back.
      const slot = text(data.slot, 40, true)
      if (!Object.hasOwn(openingLineSlots, slot) || !Array.isArray(data.variants) || data.variants.length > 8
        || data.variants.some(variant => !validOpeningTemplate(slot, variant))) {
        throw invalid(wording('seasonAdmin.errors.invalidTempleLines'))
      }
      payload = { scenario: 'openings', slot, variants: data.variants.map((variant: string) => variant.trim()) }
      break
    }
    case 'ascendancy_lines': {
      const kind = text(data.kind, 40, true)
      if (!Object.hasOwn(botLineKinds, kind) || !Array.isArray(data.lines) || !data.lines.length || data.lines.length > 12
        || data.lines.some(line => !validBotLine(kind, line))) {
        throw invalid(wording('seasonAdmin.errors.invalidAscendancyLines'))
      }
      payload = { kind, lines: data.lines.map((line: string) => line.trim()) }
      break
    }
    case 'give_boosters':
    case 'give_vaals':
    case 'reset_limits':
    case 'restore_inventory': {
      const playerId = text(data.playerId, 25, true)
      if (!/^\d+$/.test(playerId)) throw invalid(wording('seasonAdmin.errors.invalidTwitchId'))
      payload = { playerId }
      if (body.action === 'give_boosters' || body.action === 'give_vaals') {
        const amount = data.amount
        if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1 || amount > (body.action === 'give_boosters' ? 10 : 100)) throw invalid(wording('seasonAdmin.errors.invalidAmount'))
        payload.amount = amount
      }
      if (body.action === 'restore_inventory') {
        const backupId = text(data.backupId, 36, true)
        if (!uuid.test(backupId)) throw invalid(wording('seasonAdmin.errors.invalidBackup'))
        payload.backupId = backupId
      }
      break
    }
    case 'ascendancy': {
      const playerId = text(data.playerId, 25, true)
      const ascendancy = data.ascendancy
      if (!/^\d+$/.test(playerId) || (ascendancy !== null && !['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian'].includes(String(ascendancy)))) {
        throw invalid(wording('seasonAdmin.errors.invalidAscendancy'))
      }
      payload = { playerId, ascendancy }
      break
    }
    case 'player_power': {
      // The admin's hand on the powers of a player (db/neon/023): the database checks the rest.
      const playerId = text(data.playerId, 25, true)
      const power = text(data.power, 20, true)
      const details = data.details ?? {}
      if (!/^\d+$/.test(playerId) || !playerPowers.includes(power) || typeof details !== 'object' || Array.isArray(details)
        || JSON.stringify(details).length > 300) throw invalid(wording('seasonAdmin.errors.invalidPlayerPower'))
      payload = { playerId, power, details }
      break
    }
    case 'game_settings':
      if (!validGameSettingValues(data.values)) throw invalid(wording('seasonAdmin.errors.invalidSetting'))
      payload = { values: data.values }
      break
    case 'effect_pool':
      if (typeof data.pool !== 'string' || !/^[a-z][a-z0-9_]{1,40}$/.test(data.pool) || !Array.isArray(data.entries)
        || data.entries.length > 60 || JSON.stringify(data.entries).length > 60_000) throw invalid(wording('seasonAdmin.errors.invalidPool'))
      payload = { pool: data.pool, entries: data.entries }
      break
    case 'explorer_content':
      if (!Array.isArray(data.runes) || !Array.isArray(data.recipes) || data.runes.length > 40 || data.recipes.length > 40
        || JSON.stringify([data.runes, data.recipes]).length > 60_000) throw invalid(wording('seasonAdmin.errors.invalidExplorerContent'))
      payload = { runes: data.runes, recipes: data.recipes }
      break
    case 'opening_test': {
      // The admin hears a reaction to an opening in the chat, as if they had just found T0 cards.
      const slot = text(data.slot, 40, true)
      if (!Object.hasOwn(openingLineSlots, slot)) throw invalid()
      payload = { slot }
      break
    }
    case 'temple_cancel': {
      // A stuck session: every card placed goes back to its owner.
      const temple = text(data.temple, 10, true)
      if (!/^[a-z0-9]{10}$/.test(temple)) throw invalid()
      payload = { temple }
      break
    }
    case 'event_gift': {
      // The gift of an event, closed for a while or open again; launching one is not done here.
      const gift = text(data.gift, 80, true)
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gift) || typeof data.paused !== 'boolean') throw invalid()
      payload = { gift, paused: data.paused }
      break
    }
    case 'backup': break
    default: throw invalid()
  }

  try {
    if (body.action === 'event') {
      const { rows } = await seasonDb().query(`
        SELECT collector.admin_apply($1,$2,'event',$3,NULL,NULL,NULL) AS result,
          pg_notify('collector_manual_event', $2::uuid::text)
        WHERE NOT pg_try_advisory_xact_lock_shared(hashtext('collector:manual-event-listener'))
      `, [actor, body.requestId, payload])
      if (!rows.length) throw createError({ statusCode: 503, statusMessage: wording('seasonAdmin.errors.botOutdated') })
      return rows[0].result
    }
    if (body.action === 'opening_test') {
      // A rehearsal: real T0 cards, the admin's own name, the line of the case asked (with the
      // admin's variants, if saved). Sent only if a bot listens, as the events are; nothing is recorded.
      const many = payload.slot === 'jackpot_many' ? 2 + Math.floor(Math.random() * 2) : 1
      const { rows: picked } = await seasonDb().query<{ uid: number, name: string | null }>(`
        SELECT c.uid, cd.data->>'name' AS name FROM collector.cards c
        LEFT JOIN collector.card_descriptors cd ON cd.uid=c.uid
        WHERE c.tier='T0' AND c.enabled ORDER BY random() LIMIT $1`, [many])
      const { rows: [player] } = await seasonDb().query<{ login: string }>('SELECT login FROM collector.players WHERE twitch_id=$1', [actor])
      const cards = picked.map((card, index) => ({
        uid: card.uid, name: card.name ?? cardByUid.get(card.uid)?.name ?? null, foil: payload.slot !== 'jackpot' && index === 0,
      }))
      const notice = JSON.stringify({ test: true, login: player?.login ?? 'admin', cards })
      const { rows } = await seasonDb().query(`
        SELECT pg_notify('collector_opening', $1)
        WHERE NOT pg_try_advisory_xact_lock_shared(hashtext('collector:manual-event-listener'))`, [notice])
      if (!rows.length || !cards.length) throw createError({ statusCode: 503, statusMessage: wording('seasonAdmin.errors.botAbsent') })
      return { sent: true }
    }
    if (body.action === 'temple_lines' || body.action === 'opening_lines') {
      const { rows } = await seasonDb().query('SELECT collector.admin_set_event_messages($1,$2,$3,$4,$5) AS result',
        [actor, body.requestId, payload.scenario, payload.slot, payload.variants])
      return rows[0].result
    }
    if (body.action === 'ascendancy_lines') {
      const { rows } = await seasonDb().query('SELECT collector.admin_set_ascendancy_lines($1,$2,$3,$4) AS result',
        [actor, body.requestId, payload.kind, payload.lines])
      return rows[0].result
    }
    if (body.action === 'event_messages') {
      const { rows } = await seasonDb().query('SELECT collector.admin_set_event_messages($1,$2,$3,$4,$5) AS result',
        [actor, body.requestId, payload.scenario, payload.slot, payload.variants])
      return rows[0].result
    }
    if (body.action === 'ascendancy') {
      const { rows } = await seasonDb().query('SELECT collector.admin_set_ascendancy($1,$2,$3,$4) AS result',
        [actor, body.requestId, payload.playerId, payload.ascendancy])
      return rows[0].result
    }
    if (body.action === 'player_power') {
      const { rows } = await seasonDb().query('SELECT collector.admin_player_power($1,$2,$3,$4,$5) AS result',
        [actor, body.requestId, payload.playerId, payload.power, payload.details])
      return rows[0].result
    }
    if (body.action === 'temple_cancel') {
      const { rows } = await seasonDb().query('SELECT collector.admin_temple_cancel($1,$2,$3) AS result',
        [actor, body.requestId, payload.temple])
      return rows[0].result
    }
    if (body.action === 'event_gift') {
      const { rows } = await seasonDb().query('SELECT collector.admin_event_gift_pause($1,$2,$3,$4) AS result',
        [actor, body.requestId, payload.gift, payload.paused])
      return rows[0].result
    }
    if (body.action === 'effect_pool') {
      return await writeEffectPool(seasonDb(), actor, body.requestId, payload.pool as string, payload.entries as unknown[])
    }
    if (body.action === 'explorer_content') {
      return await writeExplorerContent(seasonDb(), actor, body.requestId, payload.runes as unknown[], payload.recipes as unknown[])
    }
    if (body.action === 'game_settings') {
      return await writeGameSettings(seasonDb(), actor, body.requestId, payload.values as Record<string, number>)
    }
    const { rows } = await seasonDb().query('SELECT collector.admin_apply($1,$2,$3,$4,$5,$6,$7) AS result',
      [actor, body.requestId, body.action, payload, image?.digest, image?.mime, image?.bytes])
    return rows[0].result
  } catch (error) {
    const { code } = error as { code?: string }
    if (code === '23505') throw createError({ statusCode: 409, statusMessage: wording('seasonAdmin.errors.duplicateId') })
    if (code === '22023') {
      const reason = ruleRefusals[(error as { message?: string }).message ?? '']
      throw createError({ statusCode: 409, statusMessage: wording(reason ? `seasonAdmin.errors.${reason}` : 'seasonAdmin.errors.refusedByRules') })
    }
    throw error
  }
})
