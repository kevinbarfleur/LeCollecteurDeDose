import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { desktopAuthPage, scriptTexts } from '~/server/utils/desktopAuthPage'
import { seasonTwitch, twitchCookie } from '~/server/utils/seasonTwitch'

const twitchLogin = defineOAuthTwitchEventHandler({
  config: {
    scope: ['user:read:email'],
  },
  async onSuccess(event, { user, tokens }) {
    // Link OAuth user with existing bot-created user (if any)
    if (!useRuntimeConfig(event).public.cardSets) {
      try {
        const config = useRuntimeConfig()
        const supabase = createClient(
          config.public.supabaseUrl,
          config.supabaseServiceKey
        )

        await supabase.rpc('link_oauth_user', {
          p_twitch_user_id: user.id,
          p_twitch_username: user.login,
          p_display_name: user.display_name,
          p_avatar_url: user.profile_image_url
        })
      } catch (error) {
        console.error('Failed to link OAuth user:', error)
        // Don't fail the login if linking fails
      }
    }

    await setUserSession(event, {
      user: {
        id: user.id,
        login: user.login,
        displayName: user.display_name,
        email: user.email,
        avatar: user.profile_image_url,
      },
      loggedInAt: Date.now(),
    })

    return sendRedirect(event, useRuntimeConfig(event).public.cardSets ? '/catalogue' : '/collection')
  },
  onError(event, error) {
    console.error('Twitch OAuth error:', error)
    return sendRedirect(event, '/?error=auth_failed')
  },
})

export default defineEventHandler((event) => {
  if (!useRuntimeConfig(event).public.cardSets) return twitchLogin(event)
  const { callback } = seasonTwitch(event)
  if (getCookie(event, twitchCookie(callback))?.split('.')[2]) {
    const texts = scriptTexts({
      interrupted: wording('auth.page.interrupted'),
      retry: wording('auth.appReturn.retry'),
      forbidden: wording('auth.appReturn.forbidden'),
      success: wording('auth.appReturn.success'),
      successText: wording('auth.appReturn.successText'),
    })
    return desktopAuthPage(event, wording('auth.appReturn.heading'), `
      <p id="status" role="status">${wording('auth.page.checking')}</p>
      <div class="actions">
        <a class="primary" id="application" hidden>${wording('auth.appReturn.back')}</a>
      </div>
      <noscript>${wording('auth.page.noscript')}</noscript>
    `, `
      const texts = ${texts};
      const result = new URLSearchParams(location.hash.slice(1));
      const token = result.get('id_token');
      const state = result.get('state');
      history.replaceState(null, '', location.pathname);
      function showFailure(message) {
        document.querySelector('#heading').textContent = texts.interrupted;
        document.querySelector('#status').textContent = message;
      }
      if (!token || !state) {
        showFailure(texts.retry);
      } else {
        fetch('/auth/twitch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, state })
        }).then(async response => {
          if (response.status === 403) {
            showFailure(texts.forbidden);
            return;
          }
          if (!response.ok) throw new Error();
          const { application } = await response.json();
          if (typeof application !== 'string' || !application.startsWith('collecteur-admin://session?ticket=')) throw new Error();
          const link = document.querySelector('#application');
          link.href = application;
          link.hidden = false;
          document.querySelector('#heading').textContent = texts.success;
          document.querySelector('#status').textContent = texts.successText;
        }).catch(() => showFailure(texts.retry));
      }
    `)
  }

  const nonce = randomBytes(18).toString('base64')
  setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  setResponseHeader(event, 'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`)
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${wording('auth.twitchReturn.title')}</title>
<p>${wording('auth.twitchReturn.text')}</p>
<noscript>${wording('auth.page.noscript')} <a href="/catalogue">${wording('auth.twitchReturn.back')}</a></noscript>
<script nonce="${nonce}">
  const result = new URLSearchParams(location.hash.slice(1));
  const cancelled = result.has('error') || new URLSearchParams(location.search).has('error');
  const token = result.get('id_token');
  const state = result.get('state');
  history.replaceState(null, '', location.pathname);
  if (cancelled) {
    location.replace('/catalogue?error=auth_failed');
  } else if (!token || !state) {
    location.replace('/auth/twitch/start');
  } else {
    fetch('/auth/twitch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, state })
    }).then(response => {
      location.replace(response.ok ? '/catalogue' : '/catalogue?error=auth_failed');
    }).catch(() => location.replace('/catalogue?error=auth_failed'));
  }
</script></html>`
})

