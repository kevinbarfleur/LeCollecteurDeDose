import { scenarios } from '~/twitch-bot/season-scenarios.mjs'
import { scenarioTone } from '~/twitch-bot/season-event-messages.mjs'
import type { ChatEventEffect, SeasonChatEvent } from '~/types/chatEvent'

// What a summary says happened, for an event that may do several things (« Vaal Roulette »: a foil, or
// a card destroyed). The bot's own words (twitch-bot/season-scenarios.mjs).
const SAID: Array<[ChatEventEffect, RegExp]> = [
  ['dull', /devient standard/], ['foil', /devient foil/], ['transfer', /passe de @/], ['swap', /devient (?!foil|standard)/],
  ['lose_orb', /perd une orbe/], ['gain_orb', /gagne une orbe/], ['copy', /copie/], ['atlas', /bonus foil/],
  ['remove', /perd /], ['gift', /reçoit/],
]
function effectOf(summary: string, effects: ChatEventEffect[]): ChatEventEffect {
  if (effects.length === 1) return effects[0]!
  return SAID.find(([effect, words]) => effects.includes(effect) && words.test(summary))?.[0] ?? effects[0] ?? 'gift'
}

// The chat's events of the season (the home page, and the Twitch tab of the panel of activity), each
// with what makes it recognizable: its name, its tone and the effect it had.
export default defineEventHandler(async (event): Promise<SeasonChatEvent[]> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar || !(await seasonSettings()).activity_visible) return []
  // The home page shows the last 8; the Twitch tab of the panel of activity asks for more (50 at most)
  const limit = Math.min(50, Math.max(1, Number(getQuery(event).limit) || 8))
  const { rows } = await seasonDb().query<{ id: string; scenario: string; summary: string; applied_at: string }>(`
    SELECT id,scenario,summary,applied_at FROM collector.chat_events
    ORDER BY applied_at DESC,id DESC LIMIT $1`, [limit])
  return rows.map(row => {
    const definition = (scenarios as Record<string, { title: string, group: boolean }>)[row.scenario]
    const identity = scenarioTone(row.scenario) as { tone: SeasonChatEvent['tone'], effects: ChatEventEffect[] } | null
    const group = Boolean(definition?.group)
    return {
      id: row.id, summary: row.summary, applied_at: row.applied_at, scenario: row.scenario,
      title: definition?.title ?? row.scenario, group,
      // The bot keeps a group event's parts apart with « ; » (twitch-bot/season-event-store.mjs)
      parts: group ? row.summary.split(' ; ') : [row.summary],
      people: new Set(row.summary.match(/@\w+/g) ?? []).size,
      tone: identity?.tone ?? 'mixed', effect: effectOf(row.summary, identity?.effects ?? []),
    }
  })
})
