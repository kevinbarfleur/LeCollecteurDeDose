// A real Postgres in memory (PGlite), with every season migration applied, for local SQL tests.
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const migrations = new URL('../../db/neon/', import.meta.url)

export async function createDatabase() {
  const db = new PGlite()
  for (const file of (await readdir(migrations)).filter(name => /^\d{3}_.*\.sql$/.test(name)).sort()) {
    try {
      await db.exec(await readFile(new URL(file, migrations), 'utf8'))
    } catch (error) {
      throw Error(`${file}: ${error.message}`)
    }
  }
  return db
}

/** A small catalogue: one active set, one shared set, a few cards of each tier. */
export async function seedSeason(db) {
  await db.exec(`
    INSERT INTO collector.sets VALUES ('poe2','Path of Exile 2',false),('shared','Partagé',true),('poe1','Path of Exile',false);
    INSERT INTO collector.season VALUES (true,'poe2');
    INSERT INTO collector.cards(uid,slug,set_id,tier,weight) VALUES
      (1,'a','poe2','T0',1),(2,'b','poe2','T1',2),(3,'c','poe2','T2',4),(4,'d','poe2','T3',8),
      (5,'e','shared','T3',8),(6,'f','poe1','T3',8);
  `)
}

export async function addPlayer(db, id, { orbs = 10, atlas = false, cards = [] } = {}) {
  await db.query('INSERT INTO collector.players(twitch_id,login,vaal_orbs,atlas_influence) VALUES ($1,$1,$2,$3)', [id, orbs, atlas])
  for (const [uid, foil, quantity] of cards) {
    await db.query('INSERT INTO collector.inventory VALUES ($1,$2,$3,$4)', [id, uid, foil, quantity])
  }
}
