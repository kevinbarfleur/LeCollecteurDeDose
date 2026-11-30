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
    throw createError({ statusCode: 400, statusMessage: 'Modification admin invalide' })
  }
  try {
    await seasonDb().query('SELECT collector.admin_set_role($1,$2,$3,$4,$5,$6)',
      [actor, requestId, twitchId, change, change === 'revoke' ? '' : note.trim(), protectedSeasonAdmins()])
    return { updated: true }
  } catch (error) {
    const { code } = error as { code?: string }
    if (code === '42501') throw createError({ statusCode: 403, statusMessage: 'Ce rôle ne peut pas être modifié depuis ton compte' })
    if (code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'Compte Twitch ou rôle introuvable' })
    if (code === '22023') throw createError({ statusCode: 409, statusMessage: 'Demande de rôle en conflit' })
    throw error
  }
})
