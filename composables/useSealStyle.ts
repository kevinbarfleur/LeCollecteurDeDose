/**
 * Forme du cercle de progression du Registre : « globe », « rosace » ou « labyrinthe ».
 * Choisie avec `?cercle=` ou depuis la charte, retenue dans un cookie
 * pour que le serveur et le navigateur dessinent la même chose.
 */
export type SealStyle = 'globe' | 'rosace' | 'labyrinthe'

export const SEAL_STYLES: readonly SealStyle[] = ['globe', 'rosace', 'labyrinthe']

export function useSealStyle() {
  const style = useCookie<SealStyle>('lc-cercle', {
    default: () => 'globe',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  })
  const fromQuery = useRoute().query.cercle
  if (typeof fromQuery === 'string' && SEAL_STYLES.includes(fromQuery as SealStyle)) {
    style.value = fromQuery as SealStyle
  }
  if (!SEAL_STYLES.includes(style.value)) style.value = 'globe'
  return style
}
