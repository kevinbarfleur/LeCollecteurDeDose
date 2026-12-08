import type { PGlite } from '@electric-sql/pglite'
export function createDatabase(): Promise<PGlite>
export function seedSeason(db: PGlite): Promise<void>
export function addPlayer(db: PGlite, id: string, options?: { orbs?: number, atlas?: boolean, cards?: [number, boolean, number][] }): Promise<void>
