export const seasonAdminNavigation = [
  { labelKey: '', views: [
    { value: 'overview', labelKey: 'seasonAdmin.nav.views.overview.label', icon: 'overview', descriptionKey: '' },
  ] },
  { labelKey: 'seasonAdmin.nav.groups.season', views: [
    { value: 'registry', labelKey: 'seasonAdmin.nav.views.registry.label', icon: 'registry', descriptionKey: '' },
    { value: 'altar', labelKey: 'seasonAdmin.nav.views.altar.label', icon: 'altar', descriptionKey: '' },
    { value: 'players', labelKey: 'seasonAdmin.nav.views.players.label', icon: 'players', descriptionKey: 'seasonAdmin.nav.views.players.description' },
    { value: 'temple', labelKey: 'seasonAdmin.nav.views.temple.label', icon: 'temple', descriptionKey: 'seasonAdmin.nav.views.temple.description' },
    { value: 'market', labelKey: 'seasonAdmin.nav.views.market.label', icon: 'market', descriptionKey: 'seasonAdmin.nav.views.market.description' },
    { value: 'gifts', labelKey: 'seasonAdmin.nav.views.gifts.label', icon: 'gifts', descriptionKey: 'seasonAdmin.nav.views.gifts.description' },
    { value: 'events', labelKey: 'seasonAdmin.nav.views.events.label', icon: 'events', descriptionKey: 'seasonAdmin.nav.views.events.description' },
    { value: 'lines', labelKey: 'seasonAdmin.nav.views.lines.label', icon: 'lines', descriptionKey: 'seasonAdmin.nav.views.lines.description' },
    { value: 'balance', labelKey: 'seasonAdmin.nav.views.balance.label', icon: 'balance', descriptionKey: 'seasonAdmin.nav.views.balance.description' },
  ] },
  { labelKey: 'seasonAdmin.nav.groups.operations', views: [
    { value: 'bot', labelKey: 'seasonAdmin.nav.views.bot.label', icon: 'bot', descriptionKey: '' },
    { value: 'system', labelKey: 'seasonAdmin.nav.views.system.label', icon: 'system', descriptionKey: '' },
    { value: 'backups', labelKey: 'seasonAdmin.nav.views.backups.label', icon: 'backups', descriptionKey: '' },
    { value: 'admins', labelKey: 'seasonAdmin.nav.views.admins.label', icon: 'admins', descriptionKey: '' },
    { value: 'audit', labelKey: 'seasonAdmin.nav.views.audit.label', icon: 'audit', descriptionKey: '' },
  ] },
] as const

export type SeasonAdminTab = typeof seasonAdminNavigation[number]['views'][number]['value']

export function seasonAdminLink(tab: SeasonAdminTab) {
  return tab === 'overview' ? '/admin' : '/admin?tab=' + tab
}
