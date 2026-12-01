const { invoke } = window.__TAURI__.core
const notice = document.querySelector('#app-update')
const status = document.querySelector('#app-update-status')
const action = document.querySelector('#app-update-action')
let timer
let busy = false

function render(update) {
  const { phase, percent, version, error } = update
  const messages = {
    available: error ?? 'Mise à jour disponible',
    downloading: percent === null ? 'Téléchargement…' : 'Téléchargement ' + percent + ' %',
    waiting: 'Installation à l’arrêt du bot',
    installing: 'Installation et redémarrage…',
  }
  const message = messages[phase] ?? ''
  notice.hidden = !message
  notice.dataset.phase = phase
  if (status.textContent !== message) status.textContent = message

  action.hidden = phase !== 'available' && phase !== 'waiting'
  action.textContent = phase === 'waiting' ? 'Annuler' : 'Installer ' + version
  action.onclick = () => void request(phase === 'waiting' ? 'cancel_app_update' : 'install_app_update')

  if (phase === 'downloading' || phase === 'waiting' || phase === 'installing') {
    timer = window.setTimeout(() => void request('app_update_status'), 400)
  }
}

async function request(command) {
  if (busy) return
  busy = true
  window.clearTimeout(timer)
  try {
    render(await invoke(command))
  } catch (error) {
    console.error(error)
  } finally {
    busy = false
  }
}

export function checkForUpdate() {
  return request('check_app_update')
}
