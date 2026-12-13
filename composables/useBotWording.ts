// The words of the bot's state (utils/botView.ts), shared by its box in the sidebar and its banner.
import { botDuration, type BotView } from '~/utils/botView'

export function useBotWording(view: Ref<BotView>, now: Ref<number>, mode: Ref<'app' | 'legacy' | 'web'>) {
  const { t } = useI18n()
  const hour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeStyle: 'short' })
  const word = (seconds: number) => { const { key, params } = botDuration(seconds); return t(`seasonAdmin.botCockpit.duration.${key}`, params) }
  /** How long the bot has held the channel */
  const held = computed(() => view.value.since ? word((now.value - Date.parse(view.value.since)) / 1000) : null)
  const host = computed(() => view.value.host ?? '')

  const badge = computed(() => t(`seasonAdmin.botCockpit.badge.${view.value.state}`))
  const headline = computed(() => {
    const state = view.value.state
    if (state === 'elsewhere' && !host.value) return t('seasonAdmin.botCockpit.headline.elsewhereUnknown')
    return t(`seasonAdmin.botCockpit.headline.${state}`, { host: host.value })
  })
  const detail = computed(() => {
    const { state, since, silent } = view.value
    if ((state === 'here' || state === 'elsewhere') && since && held.value) {
      return t('seasonAdmin.botCockpit.detail.since', { time: hour.format(Date.parse(since)), duration: held.value })
    }
    if (state === 'silent') return t('seasonAdmin.botCockpit.detail.silent', { duration: word(silent ?? 0) })
    // Running, before its lease says since when (a bot that just started): nothing more to say yet
    if (state === 'elsewhere' || state === 'here') return ''
    return t(`seasonAdmin.botCockpit.detail.${state}`)
  })
  /** The short line of the sidebar's box */
  const where = computed(() => {
    const state = view.value.state
    if (state === 'elsewhere' && !host.value) return t('seasonAdmin.botCockpit.where.elsewhereUnknown')
    return t(`seasonAdmin.botCockpit.where.${state}`, { host: host.value, duration: held.value ?? '-' })
  })
  const actionLabel = computed(() => {
    const { action, state } = view.value
    if (action === 'wait') return t(`seasonAdmin.botCockpit.action.${state === 'stopping' ? 'stopping' : 'starting'}`)
    if (action === 'start' && state === 'failed') return t('seasonAdmin.botCockpit.action.retry')
    return action ? t(`seasonAdmin.botCockpit.action.${action}`) : ''
  })
  /** Why there is no button: another PC runs the bot, or this is the website */
  const note = computed(() => mode.value === 'app' ? t('seasonAdmin.botCockpit.note.elsewhere') : t(`seasonAdmin.botCockpit.note.${mode.value}`))
  const noteShort = computed(() => mode.value === 'app' ? t('seasonAdmin.botCockpit.noteShort.elsewhere') : t(`seasonAdmin.botCockpit.noteShort.${mode.value}`))

  return { badge, headline, detail, where, actionLabel, note, noteShort }
}
