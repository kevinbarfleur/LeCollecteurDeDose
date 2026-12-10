import { openingEvent } from '~/twitch-bot/opening-link.mjs'

// The bot's short link to an opening (/o/<code>): the Coffre, which opens that opening's boosters.
// A code that is not one leads to the Coffre alone.
export default defineEventHandler(event => {
  const code = getRouterParam(event, 'code') ?? ''
  return sendRedirect(event, openingEvent(code) ? `/collection?ouverture=${code}` : '/collection', 302)
})
