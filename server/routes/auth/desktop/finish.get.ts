import { requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { desktopAuthPage, scriptTexts } from '~/server/utils/desktopAuthPage'
import { seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler((event) => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  const texts = scriptTexts({
    interrupted: wording('auth.page.interrupted'),
    failed: wording('auth.desktopFinish.failed'),
  })
  return desktopAuthPage(event, wording('auth.desktopFinish.heading'), `
    <p id="status" role="status">${wording('auth.page.checking')}</p>
    <div class="actions" id="retry" hidden>
      <a class="primary" href="/auth/desktop/start">${wording('auth.desktopFinish.retry')}</a>
      <a href="/admin">${wording('auth.desktopFinish.back')}</a>
    </div>
    <noscript>${wording('auth.page.noscript')}</noscript>
  `, `
    const texts = ${texts};
    const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
    history.replaceState(null, '', location.pathname);
    function showFailure() {
      document.querySelector('#heading').textContent = texts.interrupted;
      document.querySelector('#status').textContent = texts.failed;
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
