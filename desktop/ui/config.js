// The bot's settings, in a window of their own (opened from the admin's bot tab). The tokens and the
// database address are typed here, in the app, and never pass through the website.
const { invoke } = window.__TAURI__.core
const settings = document.querySelector('#settings')
const save = document.querySelector('#save')
const hint = document.querySelector('#hint')
const error = document.querySelector('#error')

function showError(message) {
  error.textContent = message
  error.hidden = !message
}

async function load() {
  try {
    const snapshot = await invoke('bot_snapshot', {})
    const configured = Boolean(snapshot.channel)
    hint.textContent = configured
      ? 'Bot configuré pour la chaîne #' + snapshot.channel + '. Les champs laissés vides gardent leur valeur actuelle.'
      : 'Les réglages sont enregistrés pour ce compte Windows.'
    for (const field of settings.querySelectorAll('input')) field.required = !configured
    if (snapshot.running) showError('Arrête le bot avant de changer sa configuration.')
  } catch {
    showError('Configuration indisponible.')
  }
  settings.elements.username.focus()
}

settings.addEventListener('submit', async event => {
  event.preventDefault()
  save.disabled = true
  showError('')
  try {
    await invoke('save_bot_config', { credentials: Object.fromEntries(new FormData(settings)) })
    await invoke('close_bot_config')
  } catch (reason) {
    showError(typeof reason === 'string' ? reason : 'Enregistrement impossible.')
  } finally {
    save.disabled = false
  }
})
document.querySelector('#cancel').addEventListener('click', () => void invoke('close_bot_config'))
document.addEventListener('keydown', event => { if (event.key === 'Escape') void invoke('close_bot_config') })
void load()
