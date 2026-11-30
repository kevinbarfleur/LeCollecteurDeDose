/**
 * Applique la matière choisie (`?materiau=` puis préférence enregistrée) sur <html>.
 */
import { applyMateriau, MATERIAU_STORAGE_KEY, type Materiau } from '~/composables/useMateriau'

export default defineNuxtPlugin(() => {
  const fromQuery = new URLSearchParams(window.location.search).get('materiau')
  let stored: string | null = null
  try {
    stored = localStorage.getItem(MATERIAU_STORAGE_KEY)
  } catch {
    stored = null
  }
  const value = [fromQuery, stored].find((v) => v === 'forge' || v === 'pierre') as Materiau | undefined
  applyMateriau(value ?? 'forge')
})
