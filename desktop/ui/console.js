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
const search = document.querySelector('#log-search')
const level = document.querySelector('#log-level')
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
let activity = []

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
  if (state.dataset.phase !== snapshot.phase) {
    state.dataset.phase = snapshot.phase
    phase.textContent = labels[snapshot.phase]
  }
  channel.textContent = snapshot.channel
    ? 'Chaîne Twitch #' + snapshot.channel
    : 'Configure le bot pour le démarrer sur ce PC.'
  configure.textContent = snapshot.channel ? 'Configuration' : 'Configurer le bot'
  renderButtons()
  const first = activity[0]?.id
  const trimmed = first !== undefined && first < (snapshot.oldest_id ?? first)
  const extra = snapshot.logs.filter(row => row.id > lastEntry)
  if (!trimmed && !extra.length) return
  if (trimmed) activity = activity.filter(row => row.id >= snapshot.oldest_id)
  for (const row of extra) activity.push({ ...row, time: time.format(row.at) })
  if (extra.length) lastEntry = extra.at(-1).id
  renderJournal()
}

const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

function renderJournal(filterChanged = false) {
  const query = normalize(search.value.trim())
  const selected = level.value
  const filtered = Boolean(query) || selected !== 'all'
  const stickToBottom = !filtered && (filterChanged || entries.scrollHeight - entries.clientHeight - entries.scrollTop < 36)
  const visible = activity.filter(row => (selected === 'all' || selected === row.level) &&
    (!query || normalize(row.time + ' ' + row.message).includes(query)))
  if (!visible.length) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = filtered ? 'Aucune entrée ne correspond.' : 'Le journal se remplit au démarrage.'
    entries.replaceChildren(empty)
    return
  }
  entries.replaceChildren(...visible.map(({ level, at, message, time }) => {
    const row = document.createElement('p')
    const stamp = document.createElement('time')
    const text = document.createElement('span')
    row.className = 'entry'
    row.dataset.level = level
    stamp.dateTime = new Date(at).toISOString()
    stamp.textContent = time
    text.textContent = message
    row.append(stamp, text)
    return row
  }))
  if (stickToBottom) entries.scrollTop = entries.scrollHeight
  else if (filterChanged) entries.scrollTop = 0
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
    render(await invoke('bot_snapshot', { after: lastEntry }))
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
    render(await invoke('bot_snapshot', { after: lastEntry }))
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
search.addEventListener('input', () => renderJournal(true))
level.addEventListener('change', () => renderJournal(true))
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
