// One session: live while open, its archive afterwards. ?version=n answers { unchanged } if nothing moved.
export default defineEventHandler(async event => {
  requireTempleSeason(event)
  const id = getRouterParam(event, 'id') ?? ''
  if (!templeIdPattern.test(id)) throw createError({ statusCode: 404 })
  const version = Number(getQuery(event).version)
  if (Number.isInteger(version) && version > 0) {
    const { rows } = await seasonDb().query<{ version: number }>('SELECT (collector.temple_view($1)->>\'version\')::int AS version', [id])
    if (rows[0]?.version === version) return { unchanged: true }
  }
  const temple = await readTemple(id)
  if (!temple) throw createError({ statusCode: 404, statusMessage: wording('temple.errors.unknownSession') })
  const { user } = await getUserSession(event)
  // The host is the admin who opened the session. Another admin takes part like any player: they
  // place a card, and the session's controls stay with the streamer. (A database before migration
  // 034 does not say who opened it: every admin is then the host, as before.)
  const admin = await isSeasonAdmin(event, user?.id)
  const canHost = admin && (!temple.openedById || temple.openedById === user?.id)
  return { temple, viewer: user?.id ?? null, canHost }
})
