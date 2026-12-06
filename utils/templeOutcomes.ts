/** Names and movements of the Temple outcomes, shared by the live room and its archive. */
export const templeOutcomeLabels: Record<string, string> = {
  nothing: 'Rien', foil: 'Devient foil', synthesised: 'Synthétisée', lose_foil: 'Perd sa brillance',
  destroyed: 'Détruite', transform: 'Transformée', duplicate: 'Dupliquée',
}

export const templeMovements: Record<string, { label: string, effect: string }> = {
  nothing: { label: 'Rien ne bouge', effect: 'Toutes les cartes posées restent telles quelles.' },
  foil: { label: 'Monte d’un cran', effect: 'Les cartes standard deviennent foil, les foils deviennent synthétisées.' },
  synthesised: { label: 'Monte d’un cran', effect: 'Les cartes standard deviennent foil, les foils deviennent synthétisées.' },
  lose_foil: { label: 'Descend d’un cran', effect: 'Les foils redeviennent standard ; les cartes standard n’ont rien à perdre.' },
  destroyed: { label: 'Tout brûle', effect: 'Toutes les cartes posées sont détruites. Aucune protection ne joue au Temple.' },
  transform: { label: 'Tout se transforme', effect: 'Chaque carte devient une autre carte du set, en gardant sa finition.' },
  duplicate: { label: 'Tout se double', effect: 'Chaque carte posée gagne un exemplaire de plus, dans sa finition.' },
}

export const templeStatusLabels: Record<string, string> = {
  open: 'Portes ouvertes', closed: 'Portes fermées', resolved: 'Verdict rendu', cancelled: 'Session annulée',
}

export function templeTime(value: string | null | undefined, withDate = false) {
  if (!value) return ''
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', ...(withDate ? { dateStyle: 'long' } : {}), timeStyle: 'short',
  }).format(new Date(value)).replace(':', ' h ')
}
