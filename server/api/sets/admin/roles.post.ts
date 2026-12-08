import { protectedSeasonAdmins, requireSeasonAdmin, seasonTwitchIdPattern } from '~/server/utils/seasonAdmin'

export default defineEventHandler(async event => {
  const actor = await requireSeasonAdmin(event)
  if (getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  if (Number(getHeader(event, 'content-length')) > 4096) throw createError({ statusCode: 413 })
  const raw = await readRawBody(event)
  if (!raw || Buffer.byteLength(raw) > 4096) throw createError({ statusCode: 413 })
  let body: Record<string, unknown> | null
  try { body = JSON.parse(raw) } catch { throw createError({ statusCode: 400 }) }
  const { twitchId, change, note, requestId } = body ?? {}
  if (typeof twitchId !== 'string' || !seasonTwitchIdPattern.test(twitchId) || (change !== 'grant' && change !== 'edit' && change !== 'revoke')
    || typeof note !== 'string' || Array.from(note).length > 120 || /[\x00-\x1f\x7f]/.test(note)
    || typeof requestId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId)) {
    throw createError({ statusCode: 400, statusMessage: wording('seasonAdmin.errors.roles.invalid') })
  }
  try {
    await seasonDb().query('SELECT collector.admin_set_role($1,$2,$3,$4,$5,$6)',
      [actor, requestId, twitchId, change, change === 'revoke' ? '' : note.trim(), protectedSeasonAdmins()])
    return { updated: true }
  } catch (error) {
    const { code } = error as { code?: string }
    if (code === '42501') throw createError({ statusCode: 403, statusMessage: wording('seasonAdmin.errors.roles.protected') })
    if (code === 'P0002') throw createError({ statusCode: 404, statusMessage: wording('seasonAdmin.errors.roles.notFound') })
    if (code === '22023') throw createError({ statusCode: 409, statusMessage: wording('seasonAdmin.errors.roles.conflict') })
    throw error
  }
})
