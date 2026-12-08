import { beginDesktopAuth, requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { desktopAuthPage } from '~/server/utils/desktopAuthPage'
import { seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  const flow = await beginDesktopAuth(event, callback)
  return desktopAuthPage(event, wording('auth.desktopStart.heading'), `
    <p>${wording('auth.desktopStart.text')}</p>
    <div class="actions">
      <a class="primary" id="browser" href="/auth/desktop/browser?flow=${flow}">${wording('auth.desktopStart.open')}</a>
      <a href="/admin" id="cancel">${wording('auth.desktopStart.cancel')}</a>
    </div>
    <p id="cancel-error" role="status" hidden>${wording('auth.desktopStart.cancelFailed')}</p>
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
