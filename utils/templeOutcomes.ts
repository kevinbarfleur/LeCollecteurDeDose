// Names and movements of the Temple outcomes, shared by the live room and its archive. The texts
// are in the dictionary (temple.outcomes.<outcome>, temple.movements.<movement>, temple.status.<status>):
// the functions take `t` from the component.
type Translate = (key: string) => string

/** The movement of every card placed, for each outcome of the streamer's card. */
const movements: Record<string, string> = {
  nothing: 'still', foil: 'rise', synthesised: 'rise', lose_foil: 'fall', destroyed: 'burn', transform: 'change', duplicate: 'double',
}

/** The name of an outcome, or undefined for one the Temple does not know. */
export function templeOutcomeName(t: Translate, outcome: string | null | undefined) {
  return outcome && Object.hasOwn(movements, outcome) ? t(`temple.outcomes.${outcome}`) : undefined
}

/** What the outcome does to every card placed. */
export function templeMovement(t: Translate, outcome: string | null | undefined) {
  const movement = outcome ? movements[outcome] : undefined
  return movement ? { label: t(`temple.movements.${movement}.label`), effect: t(`temple.movements.${movement}.effect`) } : undefined
}

/** The name of a state of the session (open, closed, resolved, cancelled). */
export const templeStatusName = (t: Translate, status: string) => t(`temple.status.${status}`)

export function templeTime(value: string | null | undefined, withDate = false) {
  if (!value) return ''
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', ...(withDate ? { dateStyle: 'long' } : {}), timeStyle: 'short',
  }).format(new Date(value)).replace(':', ' h ')
}
