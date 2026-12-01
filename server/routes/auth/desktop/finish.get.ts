import { requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { desktopAuthPage } from '~/server/utils/desktopAuthPage'
import { seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler((event) => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  return desktopAuthPage(event, 'Ouverture de l’administration', `
    <p id="status" role="status">Vérification de ta connexion Twitch…</p>
    <div class="actions" id="retry" hidden>
      <a class="primary" href="/auth/desktop/start">Relancer la connexion</a>
      <a href="/admin">Retour</a>
    </div>
    <noscript>Active JavaScript pour terminer la connexion.</noscript>
  `, `
    const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
    history.replaceState(null, '', location.pathname);
    function showFailure() {
      document.querySelector('#heading').textContent = 'Connexion interrompue';
      document.querySelector('#status').textContent = 'Cette tentative a expiré, ou le compte Twitch ne peut plus accéder à l’administration.';
      document.querySelector('#retry').hidden = false;
    }
    if (!ticket) {
      showFailure();
    } else {
      fetch('/auth/desktop/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket })
      }).then(response => {
        if (response.ok) location.replace('/admin');
        else showFailure();
      }).catch(showFailure);
    }
  `)
})
