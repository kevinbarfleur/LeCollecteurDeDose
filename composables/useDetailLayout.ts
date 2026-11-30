/**
 * Vue détaillée des cartes : la fiche d'origine (« actuel ») ou une proposition
 * où la carte devient une carte détaillée (« classique », « pleine »). Choisie
 * avec `?detail=` ou depuis l'atelier, retenue dans le navigateur, posée sur
 * <html data-detail> ; GameCard la lit à l'ouverture.
 */
export type DetailLayoutChoice = 'actuel' | 'classique' | 'pleine'

export const DEFAULT_DETAIL_LAYOUT: DetailLayoutChoice = 'classique'
export const DETAIL_STORAGE_KEY = 'lc-detail'
export const DETAIL_LAYOUTS: readonly DetailLayoutChoice[] = ['actuel', 'classique', 'pleine']

export function isDetailLayout(value: unknown): value is DetailLayoutChoice {
  return DETAIL_LAYOUTS.some(layout => layout === value)
}

export function applyDetailLayout(value: DetailLayoutChoice) {
  if (!import.meta.client) return
  document.documentElement.dataset.detail = value
  try {
    localStorage.setItem(DETAIL_STORAGE_KEY, value)
  } catch {
    // stockage indisponible : le choix vaut pour la session
  }
}
