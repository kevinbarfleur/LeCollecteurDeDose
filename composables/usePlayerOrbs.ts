/**
 * Réserve de Vaal Orbs du joueur, partagée entre les pages et la barre de navigation.
 * Les pages qui chargent la collection (Coffre, Registre, Autel) la tiennent à jour ;
 * la barre ne fait aucune requête de son côté et masque le compteur tant qu'il est inconnu.
 */
export function usePlayerOrbs() {
  return useState<number | null>("player-vaal-orbs", () => null);
}
