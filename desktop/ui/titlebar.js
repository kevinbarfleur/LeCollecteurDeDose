const { core, window: windowApi } = window.__TAURI__
const current = windowApi.getCurrentWindow()
const controls = document.querySelector('.window-controls')

function iconButton(name, label, action) {
  const button = document.createElement('button')
  const icon = document.createElement('span')
  button.type = 'button'
  button.className = 'window-control window-control--' + name
  button.setAttribute('aria-label', label)
  button.title = label
  icon.setAttribute('aria-hidden', 'true')
  button.append(icon)
  button.addEventListener('click', () => void action().catch(error => console.error(error)))
  return button
}

const minimize = iconButton('minimize', 'Réduire', () => current.minimize())
const maximize = iconButton('maximize', 'Agrandir', async () => {
  await current.toggleMaximize()
  await updateMaximized()
})
const hide = iconButton('hide', 'Replier près de l’horloge', () => current.hide())
controls.append(minimize, maximize, hide)

async function updateMaximized() {
  const expanded = await current.isMaximized()
  const label = expanded ? 'Restaurer la fenêtre' : 'Agrandir'
  maximize.classList.toggle('is-maximized', expanded)
  maximize.setAttribute('aria-label', label)
  maximize.title = label
}

window.addEventListener('resize', () => void updateMaximized().catch(error => console.error(error)))
void updateMaximized().catch(error => console.error(error))
document.querySelector('#open-console')?.addEventListener('click', () => {
  void core.invoke('show_bot_console').catch(error => console.error(error))
})
