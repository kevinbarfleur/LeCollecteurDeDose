/**
 * Applique la vue détaillée choisie (`?detail=` puis préférence enregistrée) sur <html>.
 */
import { applyDetailLayout, DETAIL_LAYOUTS, DETAIL_STORAGE_KEY, type DetailLayoutChoice } from '~/composables/useDetailLayout'

export default defineNuxtPlugin(() => {
  const fromQuery = new URLSearchParams(window.location.search).get('detail')
  let stored: string | null = null
  try {
    stored = localStorage.getItem(DETAIL_STORAGE_KEY)
  } catch {
    stored = null
  }
  const value = [fromQuery, stored].find((v) => DETAIL_LAYOUTS.includes(v as DetailLayoutChoice)) as DetailLayoutChoice | undefined
  if (value) applyDetailLayout(value)
})
