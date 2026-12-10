import { openingEvent } from '~/twitch-bot/opening-link.mjs'

// The player has turned every card of their opening: the first time, the bot may react in the chat
// to a T0 among them (db/neon/031_opening_reveal.sql). Replays answer the same, and say nothing.
export default defineEventHandler(async event => {
  const playerId = await openingsPlayer(event)
  if (getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403, statusMessage: wording('common.errors.request.session') })
  const eventId = openingEvent(getRouterParam(event, 'code') ?? '')
  if (!eventId) throw createError({ statusCode: 404, statusMessage: wording('collection.opening.notFound') })
  const { rows: [{ first }] } = await seasonDb().query<{ first: boolean }>('SELECT collector.reveal_opening($1,$2) AS first', [playerId, eventId])
  return { first }
})
