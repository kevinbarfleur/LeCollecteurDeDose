/**
 * Fond de page : « chapelle » (remplage gothique et rais de lumière, par défaut),
 * « brume » (brouillard qui dérive) ou « grain » (l'ancien fond granuleux).
 */
export type Fond = 'chapelle' | 'brume' | 'grain'

export const FOND_STORAGE_KEY = 'lc-fond'
export const FONDS: readonly Fond[] = ['chapelle', 'brume', 'grain']

export function applyFond(value: Fond) {
  if (!import.meta.client) return
  document.documentElement.dataset.fond = value
  try {
    localStorage.setItem(FOND_STORAGE_KEY, value)
  } catch {
    // stockage indisponible : le fond reste celui de la session
  }
}
