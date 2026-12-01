const { invoke } = window.__TAURI__.core
const phase = document.querySelector('#phase')
const state = document.querySelector('#state')
const start = document.querySelector('#start')
const stop = document.querySelector('#stop')
const config = document.querySelector('#config')
const file = document.querySelector('#file')
const entries = document.querySelector('#entries')
const error = document.querySelector('#error')
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'medium' })
const labels = {
  stopped: 'Bot arrêté',
  starting: 'Connexion à Twitch',
  online: 'En ligne sur Twitch',
  reconnecting: 'Reconnexion à Twitch',
  stopping: 'Arrêt en cours',
  failed: 'Bot hors ligne',
}

let working = false
let latest
let lastEntry = 0

function renderButtons() {
  const phase = latest?.phase
  const canStart = latest && !latest.running
  start.disabled = working || !canStart || !latest.configuration
  stop.disabled = working || !latest?.running || phase === 'stopping'
  config.disabled = working || !canStart
}

function render(snapshot) {
  latest = snapshot
  if (state.dataset.phase !== snapshot.phase) {
    state.dataset.phase = snapshot.phase
    phase.textContent = labels[snapshot.phase]
  }
  file.textContent = snapshot.configuration || 'Choisis le fichier .env du bot.'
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

async function refresh() {
  if (working || document.hidden) return
  try {
    render(await invoke('bot_snapshot'))
  } catch {
    showError('État du bot indisponible.')
  }
}

async function action(command) {
  if (working) return
  working = true
  renderButtons()
  showError('')
  try {
    await invoke(command)
    render(await invoke('bot_snapshot'))
  } catch (reason) {
    showError(typeof reason === 'string' ? reason : 'Action impossible.')
  } finally {
    working = false
    renderButtons()
  }
}

start.addEventListener('click', () => void action('start_bot'))
stop.addEventListener('click', () => void action('stop_bot'))
config.addEventListener('click', () => void action('choose_bot_config'))
document.querySelector('#admin').addEventListener('click', () => void action('show_admin'))
document.addEventListener('visibilitychange', () => void refresh())
setInterval(refresh, 1200)
void refresh()
