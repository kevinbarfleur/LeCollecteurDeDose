// One opening of the signed-in player, by the code of the bot's link: its cards, booster by booster.
export default defineEventHandler(async event => {
  const playerId = await openingsPlayer(event)
  const opening = await playerOpening(playerId, getRouterParam(event, 'code') ?? '')
  if (!opening) throw createError({ statusCode: 404, statusMessage: wording('collection.opening.notFound') })
  return opening
})
