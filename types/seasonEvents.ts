export interface EventMessageSlot {
  key: string
  label: string
  text?: string
  tokens: string[]
  example: Record<string, string>
}

export interface SeasonEventDefinition {
  id: string
  title: string
  group: boolean
  needsPartner: boolean
  tone: 'bonus' | 'malus' | 'mixed'
  description: string
  slots: EventMessageSlot[]
  messages: Record<string, string[]>
}
