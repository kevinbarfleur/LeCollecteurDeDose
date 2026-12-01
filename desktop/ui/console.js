const { invoke } = window.__TAURI__.core
const phase = document.querySelector('#phase')
const state = document.querySelector('#state')
const start = document.querySelector('#start')
const stop = document.querySelector('#stop')
const configure = document.querySelector('#configure')
const channel = document.querySelector('#channel')
const controls = document.querySelector('#controls')
const settings = document.querySelector('#settings')
const save = document.querySelector('#save')
const hint = document.querySelector('#hint')
const entries = document.querySelector('#entries')
const error = document.querySelector('#error')
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'medium' })
const labels = {
  stopped: 'Arrêté',
  starting: 'Connexion à Twitch',
  online: 'En ligne',
  reconnecting: 'Reconnexion à Twitch',
  stopping: 'Arrêt en cours',
  failed: 'Hors ligne',
}
let working = false
let latest
let lastEntry = 0

window.positionBotPanel = (width, height, trimX, trimY) => {
  const style = document.documentElement.style
  style.setProperty('--panel-width', width + 'px')
  style.setProperty('--panel-height', height + 'px')
  style.setProperty('--trim-x', -trimX + 'px')
  style.setProperty('--trim-y', -trimY + 'px')
}

function renderButtons() {
  start.disabled = working || !latest?.channel || latest.running
  stop.disabled = working || !latest?.running || latest.phase === 'stopping'
  configure.disabled = working || !latest || latest.running
  save.disabled = working
}

function render(snapshot) {
  latest = snapshot
  state.dataset.phase = snapshot.phase
  phase.textContent = labels[snapshot.phase]
  channel.textContent = snapshot.channel
    ? 'Chaîne Twitch #' + snapshot.channel
    : 'Configure le bot pour le démarrer sur ce PC.'
  configure.textContent = snapshot.channel ? 'Configuration' : 'Configurer le bot'
  renderButtons()
  if (!snapshot.logs.length || snapshot.logs.at(-1).id === lastEntry) return

  const stickToBottom = entries.scrollHeight - entries.clientHeight - entries.scrollTop < 36
  entries.replaceChildren(...snapshot.logs.map(({ level, at, message }) => {
    const row = document.createElement('p')
    const stamp = document.createElement('time')
    const text = document.createElement('span')
    row.className = 'entry'
    row.dataset.level = level
    stamp.dateTime = new Date(at).toISOString()
    stamp.textContent = time.format(at)
    text.textContent = message
    row.append(stamp, text)
    return row
  }))
  lastEntry = snapshot.logs.at(-1).id
  if (stickToBottom) entries.scrollTop = entries.scrollHeight
}

function showError(message) {
  error.textContent = message
  error.hidden = !message
}

function showSettings(open) {
  settings.reset()
  controls.hidden = open
  settings.hidden = !open
  showError('')
  if (!open) {
    configure.focus()
    return
  }
  const configured = Boolean(latest?.channel)
  hint.textContent = configured
    ? 'Les champs laissés vides gardent leur valeur actuelle.'
    : 'Les réglages sont enregistrés pour ce compte Windows.'
  for (const field of settings.querySelectorAll('input')) field.required = !configured
  settings.elements.username.focus()
}

async function refresh() {
  if (working || document.hidden) return
  try {
    render(await invoke('bot_snapshot'))
  } catch {
    if (!document.hidden) showError('État du bot indisponible.')
  }
}

async function action(command, args) {
  if (working) return
  working = true
  renderButtons()
  showError('')
  try {
    await invoke(command, args)
    render(await invoke('bot_snapshot'))
    if (command === 'save_bot_config') showSettings(false)
  } catch (reason) {
    showError(typeof reason === 'string' ? reason : 'Action impossible.')
  } finally {
    working = false
    renderButtons()
  }
}

start.addEventListener('click', () => void action('start_bot'))
stop.addEventListener('click', () => void action('stop_bot'))
configure.addEventListener('click', () => showSettings(true))
document.querySelector('#cancel').addEventListener('click', () => showSettings(false))
settings.addEventListener('submit', event => {
  event.preventDefault()
  void action('save_bot_config', { credentials: Object.fromEntries(new FormData(settings)) })
})

document.addEventListener('wheel', event => {
  if (event.ctrlKey || !event.deltaY) return
  const scrollingJournal = event.target instanceof Element && event.target.closest('#entries') &&
    (event.deltaY < 0 ? entries.scrollTop > 0 : entries.scrollTop + entries.clientHeight < entries.scrollHeight - 1)
  if (scrollingJournal) return
  const multiplier = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1
  event.preventDefault()
  void invoke('scroll_bot_dashboard', { delta: multiplier * event.deltaY }).catch(() => {})
}, { passive: false })

document.addEventListener('visibilitychange', () => void refresh())
setInterval(refresh, 1200)
void refresh()
