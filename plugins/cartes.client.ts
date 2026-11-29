/**
 * Applique le style de cartes choisi (`?cartes=` puis préférence enregistrée) sur <html>.
 */
import { applyCartes, CARTES_STORAGE_KEY, CARTES_STYLES, type CartesStyle } from '~/composables/useCartes'

export default defineNuxtPlugin(() => {
  const fromQuery = new URLSearchParams(window.location.search).get('cartes')
  let stored: string | null = null
  try {
    stored = localStorage.getItem(CARTES_STORAGE_KEY)
  } catch {
    stored = null
  }
  const value = [fromQuery, stored].find((v) => CARTES_STYLES.includes(v as CartesStyle)) as CartesStyle | undefined
  applyCartes(value ?? 'actuelles')
})
