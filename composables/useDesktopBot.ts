// The bot of this PC, when the admin's page runs in the desktop app (desktop/src-tauri/src/main.rs):
// its state, what its process said (the console of this PC), and the commands to start it, stop it and
// open its settings window. The settings themselves (tokens, database address) never reach the site.
//
// mode: 'app'    the app offers the commands (version 0.4.18 and after);
//       'legacy' an older app, which lays its own panel over the page (components/admin/SeasonDesktopBot.vue);
//       'web'    a browser: the bot is only seen, from its lease and its reports.

export type DesktopBotPhase = 'stopped' | 'starting' | 'online' | 'reconnecting' | 'stopping' | 'failed'
export type DesktopBotLine = { id: number, at: number, level: 'info' | 'warning' | 'error', message: string }
export type DesktopBotSnapshot = {
  phase: DesktopBotPhase
  channel: string | null
  running: boolean
  host: string
  oldest_id: number | null
  logs: DesktopBotLine[]
}
type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>
type DesktopWindow = Window & {
  __COLLECTEUR_BOT_PANEL__?: boolean
  __COLLECTEUR_BOT_CONTROLS__?: number
  __TAURI__?: { core: { invoke: Invoke } }
}

const KEEP_LINES = 400

export function useDesktopBot() {
  const mode = ref<'app' | 'legacy' | 'web'>('web')
  const snapshot = shallowRef<DesktopBotSnapshot | null>(null)
  const lines = shallowRef<DesktopBotLine[]>([])
  const busy = ref(false)
  const failure = ref('')
  // The last line before the bot's last start: what its run said comes after
  const runFrom = ref(0)
  let invoke: Invoke | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let asking = false

  async function refresh() {
    if (!invoke || asking || document.hidden) return
    asking = true
    try {
      const after = lines.value.at(-1)?.id
      const next = await invoke('desktop_bot', { after: after ?? null }) as DesktopBotSnapshot
      // Started from elsewhere (the tray): its run begins at this look
      if (next.phase === 'starting' && snapshot.value && snapshot.value.phase !== 'starting') runFrom.value = after ?? 0
      snapshot.value = next
      // The app keeps its last 500 lines: older ones it dropped are dropped here too
      const kept = next.oldest_id == null ? [] : lines.value.filter(line => line.id >= next.oldest_id!)
      lines.value = next.logs.length || kept.length !== lines.value.length ? [...kept, ...next.logs].slice(-KEEP_LINES) : lines.value
    } catch {
      // The page left the admin, or the app is closing: the next look says
    } finally {
      asking = false
    }
  }

  async function command(name: 'desktop_bot_start' | 'desktop_bot_stop' | 'desktop_bot_configure') {
    if (!invoke || busy.value) return
    if (name === 'desktop_bot_start') runFrom.value = lines.value.at(-1)?.id ?? 0
    busy.value = true
    failure.value = ''
    try {
      await invoke(name)
      await refresh()
    } catch (reason) {
      failure.value = typeof reason === 'string' ? reason : 'error'
    } finally {
      busy.value = false
    }
  }

  onMounted(() => {
    const desktop = window as DesktopWindow
    if (!desktop.__COLLECTEUR_BOT_PANEL__ || !desktop.__TAURI__?.core) return
    if ((desktop.__COLLECTEUR_BOT_CONTROLS__ ?? 0) < 2) {
      mode.value = 'legacy'
      return
    }
    mode.value = 'app'
    invoke = desktop.__TAURI__.core.invoke
    void refresh()
    // A local look, without the network: once a second while the page is in view
    timer = setInterval(() => void refresh(), 1000)
    document.addEventListener('visibilitychange', refresh)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
  })

  return {
    mode: readonly(mode),
    snapshot: readonly(snapshot),
    lines: readonly(lines),
    busy: readonly(busy),
    failure: readonly(failure),
    runFrom: readonly(runFrom),
    start: () => command('desktop_bot_start'),
    stop: () => command('desktop_bot_stop'),
    configure: () => command('desktop_bot_configure'),
  }
}

export type DesktopBot = ReturnType<typeof useDesktopBot>
