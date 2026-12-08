export const seasonLaunchDate = '2026-12-11'
// The date as people read it (« 11 décembre »), written by the calendar of the site's language.
export const seasonLaunchLabel = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(seasonLaunchDate))
