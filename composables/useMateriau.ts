/**
 * Matière de l'interface : proposition A « forge » (fer forgé) ou B « pierre » (pierre runique).
 */
export type Materiau = 'forge' | 'pierre'

export const MATERIAU_STORAGE_KEY = 'lc-materiau'

export function applyMateriau(value: Materiau) {
  if (!import.meta.client) return
  document.documentElement.dataset.materiau = value
  try {
    localStorage.setItem(MATERIAU_STORAGE_KEY, value)
  } catch {
    // stockage indisponible : la matière reste celle de la session
  }
}
