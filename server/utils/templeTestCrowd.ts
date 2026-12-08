// Development only: test players join a session of the Temple one by one, each placing one of
// their cards, so the streamer's side can be tried alone. They arrive every two to five seconds,
// as a real chat would, and stop as soon as the doors close.
const running = new Set<string>()
const names = ['joueur_test_1', 'joueur_test_2', 'joueur_test_3', 'mamie_vaal', 'zephyr_tv', 'exiledudimanche', 'krokmou', 'noballsnoglory',
  'sirus_en_short', 'la_carotte', 'tukohama_fan', 'brumeuse', 'dose_quotidienne', 'oriath77', 'petit_kalguur', 'vaaloupas', 'izaro_le_vrai',
  'frost', 'navali_mood', 'oshabi_jr', 'tisane_de_kitava', 'doryani42', 'hinekora', 'le_vrai_zana', 'atziri_fanclub']

export function summonTestCrowd(templeId: string, count = 10) {
  if (!import.meta.dev || running.has(templeId)) return false
  running.add(templeId)
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  void (async () => {
    const db = seasonDb()
    try {
      // Test accounts that are not in the session yet, created (with a few boosters) if missing.
      const { rows: present } = await db.query<{ id: string }>("SELECT player_id AS id FROM collector.temple_entries WHERE temple_id=$1 AND status='placed'", [templeId])
      const taken = new Set(present.map(row => row.id))
      const free = Array.from({ length: 60 }, (_, index) => ({ id: String(900000001 + index), login: names[index] ?? `exile_${index + 1}` }))
        .filter(player => !taken.has(player.id))
      for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j]!, free[i]!] }
      for (const player of free.slice(0, count)) {
        await pause(2000 + Math.random() * 3000)
        const { rows: [temple] } = await db.query<{ status: string }>('SELECT status FROM collector.temples WHERE id=$1', [templeId])
        if (temple?.status !== 'open') break
        try {
          const pick = () => db.query<{ uid: number, foil: boolean }>(
            'SELECT uid, foil FROM collector.owned_cards WHERE player_id=$1 AND quantity>reserved ORDER BY random() LIMIT 1', [player.id])
          let { rows: [card] } = await pick()
          if (!card) {
            await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,3,$4)', [`test-${crypto.randomUUID()}`, player.id, player.login, new Date()])
            ;({ rows: [card] } = await pick())
          }
          if (card) await db.query('SELECT collector.temple_place($1,$2,$3,$4)', [player.id, templeId, card.uid, card.foil])
        } catch (error) {
          console.warn(`[temple] test crowd, ${player.login}:`, (error as Error).message)
        }
      }
    } catch (error) {
      console.warn('[temple] test crowd:', (error as Error).message)
    } finally {
      running.delete(templeId)
    }
  })()
  return true
}
