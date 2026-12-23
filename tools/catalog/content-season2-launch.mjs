// The content of the Explorer and the Gambler for the opening of season 2 (December 2026), decided
// with the streamer: runes named after Path of Exile 2, eight recipes, and tables that give back
// more than before while staying under the stake. Written through the admin's own functions, so
// that every check of the admin applies (a table that pays the stake or more is refused) and the
// change appears in the admin's journal.
//
// Usage: node tools/catalog/content-season2-launch.mjs            (development, .env.neon.local)
//        node tools/catalog/content-season2-launch.mjs --production (.env.production-db.local)
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'

const production = process.argv.includes('--production')
process.loadEnvFile(production ? '.env.production-db.local' : '.env.neon.local')
const url = production ? process.env.PRODUCTION_DATABASE_URL_UNPOOLED : process.env.DATABASE_URL_UNPOOLED
if (!url) throw Error('No database URL')
const ACTOR = '263566677' // the streamer, owner of the season

const runes = [
  { id: 'ward', name: 'Rune de pierre', help: 'Protège : la base des sceaux.' },
  { id: 'iron', name: 'Rune de fer', help: 'Commune, sert à presque tout.' },
  { id: 'mist', name: 'Rune de vision', help: 'Appelle les événements.' },
  { id: 'echo', name: 'Rune de renaissance', help: 'Rare : fait renaître une carte en double.' },
  { id: 'fate', name: 'Héritage d’Aldur', help: 'Très rare : la rune des grands pactes.' },
]

const recipes = [
  { id: 'ward', name: 'Sceau de pierre', help: 'La carte choisie survit à sa prochaine destruction.', line: 'Les runes s’allument : la carte est gardée.',
    effect: 'ward', amount: 1, params: {}, runes: { ward: 2, iron: 1 } },
  { id: 'forge', name: 'Forge de Kalguur', help: 'Forge une carte T1 au hasard.', line: 'Le fer fond, et une carte sort de la forge.',
    effect: 'card', amount: 1, params: { tier: 'T1' }, runes: { iron: 4 } },
  { id: 'polish', name: 'Polissage runique', help: 'La carte choisie devient foil.', line: 'La rune polit la carte jusqu’à l’éclat.',
    effect: 'foil_card', amount: 1, params: {}, runes: { iron: 3, mist: 1 } },
  { id: 'echo', name: 'Renaissance', help: 'Duplique la carte choisie, avec sa finition.', line: 'La rune résonne, et la carte renaît en double.',
    effect: 'duplicate', amount: 1, params: {}, runes: { echo: 2, fate: 1 } },
  { id: 'abundance', name: 'Abondance', help: 'Deux boosters.', line: 'Les runes s’ouvrent sur deux boosters.',
    effect: 'booster', amount: 2, params: {}, runes: { mist: 2, iron: 2 } },
  { id: 'blessing', name: 'Bénédiction de Kalguur', help: 'Un événement favorable garanti.', line: '',
    effect: 'pool', amount: 1, params: { pool: 'explorer_blessing' }, runes: { mist: 3 } },
  { id: 'storm', name: 'Tempête runique', help: 'Un événement au hasard, le meilleur comme le pire.', line: '',
    effect: 'pool', amount: 1, params: { pool: 'explorer_chaos' }, runes: { mist: 2, iron: 1 } },
  { id: 'smelt', name: 'Fonte des runes', help: 'Rend 4 orbes de Vaal.', line: 'Le fer fond en orbes.',
    effect: 'orbs', amount: 4, params: {}, runes: { iron: 3 } },
  { id: 'pact', name: 'Pacte d’Aldur', help: 'Une carte T0 au hasard.', line: 'Aldur répond : une carte T0 sort des runes.',
    effect: 'card', amount: 1, params: { tier: 'T0' }, runes: { fate: 2 } },
]

const line = (id, label, weight, effect, amount, valueOrbs = 0, params = {}) => ({ id, label, weight, effect, amount, valueOrbs, params })
const pools = {
  gambler: [
    line('nothing', 'Rien', 15, 'nothing', 1),
    line('orbs_2', '2 orbes', 10, 'orbs', 2),
    line('orbs_5', '5 orbes : mise rendue', 18, 'orbs', 5),
    line('orbs_8', '8 orbes', 10, 'orbs', 8),
    line('orbs_10', '10 orbes', 8, 'orbs', 10),
    line('orbs_15', '15 orbes', 4, 'orbs', 15),
    line('jackpot', 'Gros lot : 25 orbes', 2, 'orbs', 25),
    line('booster', 'Un booster', 8, 'booster', 1, 3),
    line('card', 'Une carte T1', 6, 'card', 1, 4, { tier: 'T1' }),
    line('foil', 'Une de tes cartes devient foil', 5, 'foil_card', 1, 6),
    line('lose_3', '3 orbes perdues en plus', 6, 'lose_orbs', 3),
    line('dull', 'Une de tes foils perd son éclat', 3, 'dull_card', 1, -4),
    line('burn_duplicate', 'Un doublon détruit', 4, 'destroy_duplicate', 1, -2),
    line('burn_card', 'Une de tes cartes détruite', 1, 'destroy_card', 1, -4),
  ],
  explorer_blessing: [
    line('orbs', '8 orbes', 35, 'orbs', 8),
    line('booster', 'Deux boosters', 25, 'booster', 2, 6),
    line('card', 'Une carte T1', 25, 'card', 1, 4, { tier: 'T1' }),
    line('foil', 'Une carte devient foil', 15, 'foil_card', 1, 6),
  ],
  explorer_chaos: [
    line('orbs', '15 orbes', 20, 'orbs', 15),
    line('booster', 'Deux boosters', 15, 'booster', 2, 6),
    line('foil', 'Une carte devient foil', 15, 'foil_card', 1, 6),
    line('duplicate', 'Une carte dupliquée', 10, 'duplicate', 1, 5),
    line('lose_orbs', '5 orbes perdues', 20, 'lose_orbs', 5),
    line('burn_duplicate', 'Un doublon détruit', 20, 'destroy_duplicate', 1, -2),
  ],
}

const db = new pg.Client(databaseConnection(url))
await db.connect()
try {
  await db.query('BEGIN')
  const explorer = await db.query('SELECT collector.admin_set_explorer_content($1,$2,$3,$4) AS r',
    [ACTOR, randomUUID(), JSON.stringify(runes), JSON.stringify(recipes)])
  console.log('explorer:', JSON.stringify(explorer.rows[0].r))
  for (const [pool, entries] of Object.entries(pools)) {
    const result = await db.query('SELECT collector.admin_set_effect_pool($1,$2,$3,$4) AS r', [ACTOR, randomUUID(), pool, JSON.stringify(entries)])
    console.log(`${pool}:`, JSON.stringify(result.rows[0].r))
  }
  await db.query('COMMIT')
  console.log(production ? 'Production updated.' : 'Development updated.')
} catch (error) {
  await db.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await db.end()
}
