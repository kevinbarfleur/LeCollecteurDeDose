export const seasonAdminNavigation = [
  { label: '', views: [
    { value: 'overview', label: 'Vue d’ensemble', icon: 'grid', description: '' },
  ] },
  { label: 'Saison', views: [
    { value: 'registry', label: 'Registre', icon: 'cards', description: '' },
    { value: 'altar', label: 'Autel de test', icon: 'altar', description: '' },
    { value: 'players', label: 'Joueurs', icon: 'users', description: 'Gère le coffre, les orbes, les quotas et l’ascendance d’un compte Twitch.' },
    { value: 'events', label: 'Événements Twitch', icon: 'bolt', description: 'Suis les déclenchements et retrouve les règles de chaque scénario.' },
    { value: 'lines', label: 'Répliques du bot', icon: 'twitch', description: 'Ce que le bot dit dans le chat pour le Temple et les ascendances. Une modification vaut dès la prochaine annonce.' },
    { value: 'balance', label: 'Équilibrage', icon: 'scale', description: 'Chaque chiffre du jeu. Une modification vaut pour les tirages suivants, jamais pour les résultats déjà enregistrés.' },
  ] },
  { label: 'Exploitation', views: [
    { value: 'bot', label: 'Bot et commandes', icon: 'twitch', description: '' },
    { value: 'system', label: 'Réglages du jeu', icon: 'sliders', description: '' },
    { value: 'backups', label: 'Sauvegardes', icon: 'archive', description: '' },
    { value: 'admins', label: 'Comptes admin', icon: 'shield', description: '' },
    { value: 'audit', label: 'Journal admin', icon: 'journal', description: '' },
  ] },
] as const

export type SeasonAdminTab = typeof seasonAdminNavigation[number]['views'][number]['value']

export function seasonAdminLink(tab: SeasonAdminTab) {
  return tab === 'overview' ? '/admin' : '/admin?tab=' + tab
}
