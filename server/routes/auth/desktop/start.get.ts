import { beginDesktopAuth, requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { desktopAuthPage } from '~/server/utils/desktopAuthPage'
import { seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  const flow = await beginDesktopAuth(event, callback)
  return desktopAuthPage(event, 'Connexion dans ton navigateur', `
    <p>Identifie-toi sur Twitch dans ton navigateur habituel, puis choisis « Revenir à l’application ».</p>
    <div class="actions">
      <a class="primary" id="browser" href="/auth/desktop/browser?flow=${flow}">Ouvrir mon navigateur</a>
      <a href="/admin" id="cancel">Annuler</a>
    </div>
    <p id="cancel-error" role="status" hidden>La connexion n’a pas pu être annulée. Réessaie.</p>
  `, `
    document.querySelector('#cancel').addEventListener('click', event => {
      event.preventDefault();
      fetch('/auth/desktop/start', { method: 'POST' }).then(response => {
        if (!response.ok) throw new Error();
        location.replace('/admin');
      }).catch(() => { document.querySelector('#cancel-error').hidden = false; });
    });
    location.assign(document.querySelector('#browser').href);
  `)
})
