// An event of the chat, as the site shows it (server/api/sets/chat-events.get.ts).
export type ChatEventEffect = 'gain_orb' | 'lose_orb' | 'gift' | 'foil' | 'dull' | 'remove' | 'copy' | 'transfer' | 'swap' | 'atlas'
export type ChatEventTone = 'bonus' | 'malus' | 'mixed'

export interface SeasonChatEvent {
  id: string
  summary: string
  applied_at: string
  scenario: string
  /** The name of the event (« Heist Tax ») */
  title: string
  group: boolean
  /** A group event: one part per person; otherwise the summary alone */
  parts: string[]
  /** The people it fell on (their mentions in the summary) */
  people: number
  tone: ChatEventTone
  /** What it did, for its sigil */
  effect: ChatEventEffect
}
