/**
 * Applique le fond choisi (`?fond=` puis préférence enregistrée) sur <html>.
 */
import { applyFond, FOND_STORAGE_KEY, FONDS, type Fond } from '~/composables/useFond'

export default defineNuxtPlugin(() => {
  const fromQuery = new URLSearchParams(window.location.search).get('fond')
  let stored: string | null = null
  try {
    stored = localStorage.getItem(FOND_STORAGE_KEY)
  } catch {
    stored = null
  }
  const value = [fromQuery, stored].find((v) => FONDS.includes(v as Fond)) as Fond | undefined
  applyFond(value ?? 'chapelle')
})
