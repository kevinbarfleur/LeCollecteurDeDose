import { openingEvent } from '~/twitch-bot/opening-link.mjs'

// The bot's short link to an opening (/o/<code>): the opening's own page (pages/ouverture/[code].vue).
// A code that is not one leads to the Coffre.
export default defineEventHandler(event => {
  const code = getRouterParam(event, 'code') ?? ''
  return sendRedirect(event, openingEvent(code) ? `/ouverture/${code}` : '/collection', 302)
})
