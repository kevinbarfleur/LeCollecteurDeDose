import { randomBytes } from 'node:crypto'
import { fleuron, ornateFonts, ornateStyles, panelFrame } from '~/server/utils/ornatePage'

// lesdoseurs.com: the channel's own address, one page that says where to find the Doseurs (Twitch,
// YouTube) and, below, leads to the game at collecteur.lesdoseurs.com. Served by this project for
// the bare domain and its www, before any other middleware (the file name sorts first); every other
// host is the game itself. No bundle of the site: one page, in the site's letters and frame.
// In development, lesdoseurs.localhost stands for it.
const HOSTS = new Set(['lesdoseurs.com', 'www.lesdoseurs.com', ...(import.meta.dev ? ['lesdoseurs.localhost'] : [])])
const GAME = 'https://collecteur.lesdoseurs.com'

// The brands' own marks (Simple Icons, CC0), drawn in their colours.
const ICONS = {
  twitch: '<path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>',
  youtube: '<path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>',
}

const escape = (text: string) => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!)

export default defineEventHandler(event => {
  const host = (getRequestHost(event, { xForwardedHost: true }) ?? '').toLowerCase().replace(/:\d+$/, '')
  if (!HOSTS.has(host)) return
  const path = getRequestURL(event).pathname
  // The logo, the iron texture and the favicon come from the same project; every other path is this page.
  if (path.startsWith('/images/') || path.startsWith('/textures/') || path === '/favicon.ico') return
  const t = (key: string) => escape(wording(key))
  const nonce = randomBytes(18).toString('base64')
  setResponseHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  })
  const link = (href: string, name: string, handle: string, kind: keyof typeof ICONS) => `<li>
        <a class="link link--${kind}" href="${href}" target="_blank" rel="noopener noreferrer">
          <span class="link__icon"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[kind]}</svg></span>
          <span class="link__text"><span class="link__name">${name}</span><span class="link__handle">${handle}</span></span>
          <span class="link__arrow" aria-hidden="true">&#x203A;</span>
        </a>
      </li>`
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t('app.doseurs.title')}</title>
  <meta name="description" content="${t('app.doseurs.tagline')}">
  <link rel="icon" href="/favicon.ico">
  ${ornateFonts.replace('<link rel="stylesheet"', `<link rel="stylesheet" nonce="${nonce}"`)}
  <style nonce="${nonce}">${ornateStyles}
    .tagline { margin: 12px 0 0; color: var(--muted); font-style: italic; }
    ul { list-style: none; margin: 30px 0 0; padding: 0; display: grid; gap: 12px; }
    .link {
      position: relative; display: flex; align-items: center; gap: 16px; padding: 12px 18px 12px 12px; text-align: left;
      text-decoration: none; color: var(--text); border: 1px solid rgba(74, 62, 48, .75); border-radius: 4px;
      background: linear-gradient(180deg, rgba(36, 31, 26, .9), rgba(18, 16, 14, .95));
      box-shadow: inset 0 1px 0 rgba(255, 236, 212, .06), 0 6px 18px -10px rgba(0, 0, 0, .9);
      transition: border-color .15s, transform .15s, box-shadow .15s;
    }
    .link__icon {
      flex: none; display: grid; place-items: center; width: 52px; height: 52px; border-radius: 3px;
      background: radial-gradient(circle at 50% 35%, rgba(255, 255, 255, .06), rgba(0, 0, 0, .35));
      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .6), inset 0 1px 0 rgba(255, 236, 212, .06);
    }
    .link__icon svg { width: 28px; height: 28px; filter: drop-shadow(0 2px 3px rgba(0, 0, 0, .6)); }
    .link--twitch .link__icon svg { fill: #9146ff; }
    .link--youtube .link__icon svg { fill: #ff0033; }
    .link__text { flex: 1; display: grid; gap: 2px; min-width: 0; }
    .link__name { font: 700 1rem/1.2 Cinzel, Georgia, serif; letter-spacing: .05em; }
    .link__handle { color: var(--muted); font-style: italic; overflow-wrap: anywhere; }
    .link__arrow { font-size: 1.6rem; line-height: 1; color: var(--orn-metal); transition: transform .15s, color .15s; }
    .link:hover { border-color: #8a6440; transform: translateY(-1px); box-shadow: inset 0 1px 0 rgba(255, 236, 212, .08), 0 10px 22px -10px rgba(0, 0, 0, .95); }
    .link--twitch:hover { box-shadow: inset 3px 0 0 #9146ff, 0 10px 22px -10px rgba(0, 0, 0, .95); }
    .link--youtube:hover { box-shadow: inset 3px 0 0 #ff0033, 0 10px 22px -10px rgba(0, 0, 0, .95); }
    .link:hover .link__arrow { transform: translateX(3px); color: var(--gold-bright); }
    .game { margin-top: 30px; padding-top: 22px; border-top: 1px solid rgba(74, 62, 48, .5); display: grid; gap: 6px; justify-items: center; }
    .game__label { font: 500 .7rem/1 Cinzel, Georgia, serif; letter-spacing: .2em; text-transform: uppercase; color: var(--orn-metal); }
    .game a { font: 700 .95rem/1.3 Cinzel, Georgia, serif; letter-spacing: .05em; color: var(--gold-bright); text-underline-offset: 4px; }
    .game p { margin: 0; color: var(--muted); font-size: .98rem; font-style: italic; }
    footer { margin-top: 22px; font-size: .82rem; color: #7d6a55; font-style: italic; }
    @media (prefers-reduced-motion: reduce) { .link, .link__arrow { transition: none; } }
  </style>
</head>
<body>
  <main class="panel">
    ${panelFrame}
    <span class="seal" aria-hidden="true"><img src="/images/logo.png" width="62" height="62" alt=""></span>
    <h1>${t('app.doseurs.title')}</h1>
    ${fleuron}
    <p class="tagline">${t('app.doseurs.tagline')}</p>
    <nav aria-label="${t('app.doseurs.links.title')}">
      <ul>
      ${link('https://www.twitch.tv/les_doseurs', t('app.doseurs.links.twitch'), t('app.doseurs.links.twitchHandle'), 'twitch')}
      ${link('https://www.youtube.com/@LesDoseurs', t('app.doseurs.links.youtube'), t('app.doseurs.links.youtubeHandle'), 'youtube')}
      ${link('https://www.youtube.com/@LesDoseursPOE', t('app.doseurs.links.youtubePoe'), t('app.doseurs.links.youtubePoeHandle'), 'youtube')}
      </ul>
    </nav>
    <section class="game" aria-label="${t('app.doseurs.game.name')}">
      <span class="game__label">${t('app.doseurs.game.label')}</span>
      <a href="${GAME}">${t('app.doseurs.game.name')}</a>
      <p>${t('app.doseurs.game.text')}</p>
    </section>
    <footer>${t('app.doseurs.footer')}</footer>
  </main>
</body>
</html>`
})
