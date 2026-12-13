// What the wording check covers (npm run wording, docs/TEXTES.md).

/** The folders whose texts must all come from the dictionary. */
export const SCOPE = ['error.vue', 'app.vue', 'components', 'pages', 'layouts', 'composables', 'utils', 'constants', 'stores', 'server', 'middleware', 'plugins', 'twitch-bot']

/**
 * Files left out, each with its reason. Matched as a prefix of the path.
 * - legacy: the former site on Supabase, replaced by the season (task-027) and removed with it.
 *   (LegacyAltar.vue is not: despite its name, the season's Altar is built on it.)
 * - atelier: development pages, never served in production (`import.meta.dev`).
 * - lines: the default lines of the bot, edited in the admin and kept in the database (docs/TEXTES.md).
 */
export const EXEMPT = [
  // legacy
  ['components/admin/LegacyDashboard.vue', 'legacy'],
  ['components/admin/bot/', 'legacy'],
  ['components/admin/system/', 'legacy'],
  ['components/admin/CardEditPanel.vue', 'legacy'],
  ['components/admin/CardEditSidePanel.vue', 'legacy'],
  ['components/admin/DiagnosticPanel.vue', 'legacy'],
  ['components/admin/ErrorLogsPanel.vue', 'legacy'],
  ['components/ui/JsonEditorModal.vue', 'legacy'],
  ['components/ui/BoosterHistoryModal.vue', 'legacy'],
  ['components/ui/ActivityNotifications.vue', 'legacy'],
  ['components/GameOfflineMessage.vue', 'legacy'],
  ['pages/admin/errors.vue', 'legacy'],
  ['pages/admin/playground.vue', 'legacy'],
  ['pages/replay/', 'legacy'],
  ['layouts/replay.vue', 'legacy'],
  ['server/api/admin/', 'legacy'],
  ['composables/useApiStore.ts', 'legacy'],
  ['composables/useCollectionSyncStore.ts', 'legacy'],
  ['composables/useReplayRecorder.ts', 'legacy'],
  ['composables/useReplayPlayer.ts', 'legacy'],
  ['composables/useErrorLogger.ts', 'legacy'],
  ['stores/sync.store.ts', 'legacy'],
  ['utils/collectionLogger.ts', 'legacy'],
  ['plugins/error-handler.', 'legacy'],
  ['server/middleware/error-logger.ts', 'legacy'],
  ['twitch-bot/main.ts', 'legacy'],
  ['twitch-bot/dbMessages.ts', 'legacy'],
  ['twitch-bot/triggerMessages.ts', 'legacy'],
  ['twitch-bot/batchCommands/', 'legacy'],
  ['twitch-bot/batchEvents/', 'legacy'],
  ['twitch-bot/node_modules/', 'legacy'],
  // lines
  ['twitch-bot/season-temple.mjs', 'lines'],
  ['twitch-bot/opening-reactions.mjs', 'lines'],
  ['twitch-bot/season-event-messages.mjs', 'lines'],
  ['twitch-bot/season-scenarios.mjs', 'lines'],
  ['twitch-bot/season-event-store.mjs', 'lines'],
  // atelier
  ['pages/atelier-', 'atelier'],
  ['components/atelier/', 'atelier'],
  ['pages/boucles-autel.vue', 'atelier'],
  ['pages/charte.vue', 'atelier'],
  ['utils/altarAnimationCases.js', 'atelier'],
  ['server/routes/auth/dev.get.ts', 'atelier'],
  ['server/api/sets/atelier-balance.ts', 'atelier'],
  ['server/routes/atelier-autel-media/', 'atelier'],
  ['plugins/wording-reveal.ts', 'atelier'],
  ['pages/finitions.vue', 'atelier'],
  ['pages/autel-corrompue.vue', 'atelier'],
]

export const exemption = path => EXEMPT.find(([prefix]) => path.startsWith(prefix))?.[1]
