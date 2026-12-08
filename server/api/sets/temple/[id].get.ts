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
  return { temple, viewer: user?.id ?? null, canHost: await isSeasonAdmin(event, user?.id) }
})
