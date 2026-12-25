// The gift of an event that waits for the player (components/event/EventGift.vue), null when there is none.
export default defineEventHandler(async (event): Promise<{ gift: string | null }> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const playerId = await giftPlayer(event)
  const { rows: [row] } = await seasonDb().query<{ gift: string | null }>('SELECT collector.event_gift_waiting($1) AS gift', [playerId])
  return { gift: row?.gift ?? null }
})
