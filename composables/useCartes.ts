/**
 * Style des cartes : « actuelles » (le dessin d'origine) ou « reliquaire » (la proposition).
 * Basculé depuis l'atelier des cartes ou avec `?cartes=` ; posé sur <html data-cartes>.
 */
export type CartesStyle = 'actuelles' | 'reliquaire'

export const CARTES_STORAGE_KEY = 'lc-cartes'
export const CARTES_STYLES: readonly CartesStyle[] = ['actuelles', 'reliquaire']

export function applyCartes(value: CartesStyle) {
  if (!import.meta.client) return
  document.documentElement.dataset.cartes = value
  try {
    localStorage.setItem(CARTES_STORAGE_KEY, value)
  } catch {
    // stockage indisponible : le choix reste celui de la session
  }
}
