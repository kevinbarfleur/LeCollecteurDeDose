/**
 * Applique la vue demandée, enregistrée ou par défaut sur <html>.
 */
import { applyDetailLayout, DEFAULT_DETAIL_LAYOUT, DETAIL_STORAGE_KEY, isDetailLayout } from '~/composables/useDetailLayout'

export default defineNuxtPlugin(() => {
  const fromQuery = new URLSearchParams(window.location.search).get('detail')
  let stored: string | null = null
  try {
    stored = localStorage.getItem(DETAIL_STORAGE_KEY)
  } catch {
    stored = null
  }
  const preference = [fromQuery, stored].find(isDetailLayout)
  if (preference) applyDetailLayout(preference)
  else document.documentElement.dataset.detail = DEFAULT_DETAIL_LAYOUT
})
