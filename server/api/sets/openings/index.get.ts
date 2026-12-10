// The signed-in player's latest openings (newest first), for the Coffre's list of boosters.
export default defineEventHandler(async event => {
  const playerId = await openingsPlayer(event)
  return { openings: await playerOpenings(playerId) }
})
