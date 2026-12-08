export const seasonAdminNavigation = [
  { labelKey: '', views: [
    { value: 'overview', labelKey: 'seasonAdmin.nav.views.overview.label', icon: 'grid', descriptionKey: '' },
  ] },
  { labelKey: 'seasonAdmin.nav.groups.season', views: [
    { value: 'registry', labelKey: 'seasonAdmin.nav.views.registry.label', icon: 'cards', descriptionKey: '' },
    { value: 'altar', labelKey: 'seasonAdmin.nav.views.altar.label', icon: 'altar', descriptionKey: '' },
    { value: 'players', labelKey: 'seasonAdmin.nav.views.players.label', icon: 'users', descriptionKey: 'seasonAdmin.nav.views.players.description' },
    { value: 'events', labelKey: 'seasonAdmin.nav.views.events.label', icon: 'bolt', descriptionKey: 'seasonAdmin.nav.views.events.description' },
    { value: 'lines', labelKey: 'seasonAdmin.nav.views.lines.label', icon: 'twitch', descriptionKey: 'seasonAdmin.nav.views.lines.description' },
    { value: 'balance', labelKey: 'seasonAdmin.nav.views.balance.label', icon: 'scale', descriptionKey: 'seasonAdmin.nav.views.balance.description' },
  ] },
  { labelKey: 'seasonAdmin.nav.groups.operations', views: [
    { value: 'bot', labelKey: 'seasonAdmin.nav.views.bot.label', icon: 'twitch', descriptionKey: '' },
    { value: 'system', labelKey: 'seasonAdmin.nav.views.system.label', icon: 'sliders', descriptionKey: '' },
    { value: 'backups', labelKey: 'seasonAdmin.nav.views.backups.label', icon: 'archive', descriptionKey: '' },
    { value: 'admins', labelKey: 'seasonAdmin.nav.views.admins.label', icon: 'shield', descriptionKey: '' },
    { value: 'audit', labelKey: 'seasonAdmin.nav.views.audit.label', icon: 'journal', descriptionKey: '' },
  ] },
] as const

export type SeasonAdminTab = typeof seasonAdminNavigation[number]['views'][number]['value']

export function seasonAdminLink(tab: SeasonAdminTab) {
  return tab === 'overview' ? '/admin' : '/admin?tab=' + tab
}
