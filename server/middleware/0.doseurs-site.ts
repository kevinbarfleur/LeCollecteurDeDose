import { randomBytes } from 'node:crypto'

// lesdoseurs.com: the channel's own address, one page that says where to find the Doseurs (Twitch,
// YouTube) and leads to the game, collecteur.lesdoseurs.com. Served by this project for the bare
// domain and its www, before any other middleware (the file name sorts first); every other host is
// the game itself. No bundle of the site: one page, in the site's letters and frame.
// In development, lesdoseurs.localhost stands for it.
const HOSTS = new Set(['lesdoseurs.com', 'www.lesdoseurs.com', ...(import.meta.dev ? ['lesdoseurs.localhost'] : [])])
const GAME = 'https://collecteur.lesdoseurs.com'

const escape = (text: string) => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!)

export default defineEventHandler(event => {
  const host = (getRequestHost(event, { xForwardedHost: true }) ?? '').toLowerCase().replace(/:\d+$/, '')
  if (!HOSTS.has(host)) return
  const path = getRequestURL(event).pathname
  // The logo and the favicon come from the same project; every other path is this one page.
  if (path.startsWith('/images/') || path === '/favicon.ico') return
  const t = (key: string) => escape(wording(key))
  const nonce = randomBytes(18).toString('base64')
  setResponseHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  })
  const link = (href: string, name: string, handle: string, kind: 'twitch' | 'youtube') =>
    `<li><a class="link link--${kind}" href="${href}" target="_blank" rel="noopener noreferrer"><span class="link__name">${name}</span><span class="link__handle">${handle}</span></a></li>`
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t('app.doseurs.title')}</title>
  <meta name="description" content="${t('app.doseurs.tagline')}">
  <link rel="icon" href="/favicon.ico">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Crimson+Text:ital,wght@0,400;0,600;1,400&display=swap">
  <style nonce="${nonce}">
    :root { color-scheme: dark; --gold: #c8955a; --gold-bright: #f0c27e; --text: #ece0cc; --muted: #b9a68e; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 64px 20px 32px;
      font: 1.12rem/1.5 "Crimson Text", Georgia, serif; color: var(--text); background: #0a0908;
      background-image:
        radial-gradient(ellipse 60% 45% at 50% 30%, rgba(175, 96, 37, .16), transparent 70%),
        radial-gradient(ellipse at 50% 115%, rgba(110, 20, 20, .2), transparent 60%),
        repeating-linear-gradient(45deg, rgba(255, 255, 255, .012) 0 2px, transparent 2px 9px);
    }
    main {
      position: relative; width: min(100%, 480px); padding: 68px clamp(24px, 6vw, 44px) 34px; text-align: center;
      border: 1px solid #5c4530; border-radius: 4px; background: linear-gradient(170deg, #1f1915, #13100e 72%);
      box-shadow: inset 0 0 0 4px #0f0c0a, inset 0 0 0 5px #3a2c20, 0 28px 70px rgba(0, 0, 0, .75);
    }
    main::before, main::after, .corners::before, .corners::after {
      content: ""; position: absolute; width: 22px; height: 22px; border: 2px solid var(--gold); opacity: .85;
    }
    main::before { top: 9px; left: 9px; border-right: 0; border-bottom: 0; }
    main::after { top: 9px; right: 9px; border-left: 0; border-bottom: 0; }
    .corners::before { bottom: 9px; left: 9px; border-right: 0; border-top: 0; }
    .corners::after { bottom: 9px; right: 9px; border-left: 0; border-top: 0; }
    .seal {
      position: absolute; top: -42px; left: 50%; width: 84px; height: 84px; margin-left: -42px; border-radius: 50%;
      display: grid; place-items: center; background: radial-gradient(circle at 35% 30%, #3a2a1c, #120e0b);
      box-shadow: 0 0 0 2px #0a0705, 0 0 0 4px var(--gold), 0 0 0 6px #0a0705, 0 10px 26px rgba(0, 0, 0, .7);
    }
    .seal img { width: 58px; height: 58px; border-radius: 50%; }
    h1 { margin: 0; font: 700 2rem/1.2 Cinzel, Georgia, serif; letter-spacing: .06em; text-shadow: 0 2px 6px #000; }
    .tagline { margin: 10px 0 0; color: var(--muted); font-style: italic; }
    .rule { display: flex; align-items: center; gap: 10px; margin: 22px auto; width: 70%; color: var(--gold); font-size: .7rem; }
    .rule::before, .rule::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, #6e5236, transparent); }
    .game {
      display: grid; gap: 10px; justify-items: center; padding: 20px 18px; border: 1px solid #4a3828; border-radius: 3px;
      background: rgba(0, 0, 0, .28); box-shadow: inset 0 0 22px rgba(175, 96, 37, .08);
    }
    .game h2 { margin: 0; font: 700 1.1rem/1.25 Cinzel, Georgia, serif; letter-spacing: .05em; color: var(--gold-bright); }
    .game p { margin: 0; color: var(--muted); font-size: 1.02rem; }
    .play {
      display: inline-flex; align-items: center; gap: 10px; min-height: 44px; margin-top: 4px; padding: 0 22px;
      border: 1px solid #9a6f47; border-radius: 3px; text-decoration: none; text-transform: uppercase;
      font: 700 .86rem/1 Cinzel, Georgia, serif; letter-spacing: .08em; color: #f6e3c4;
      background: linear-gradient(#6b4626, #3a2615); box-shadow: inset 0 1px 0 rgba(255, 226, 180, .25), 0 4px 14px rgba(0, 0, 0, .5);
    }
    .play::before, .play::after { content: "\\25C6"; font-size: .55rem; color: var(--gold-bright); }
    .play:hover { border-color: var(--gold-bright); background: linear-gradient(#7b5230, #452d19); }
    h3 { margin: 26px 0 12px; font: 500 .74rem/1 Cinzel, Georgia, serif; letter-spacing: .2em; text-transform: uppercase; color: var(--gold); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .link {
      display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 12px 16px; text-decoration: none;
      border: 1px solid #3f3023; border-left-width: 3px; border-radius: 3px; background: rgba(0, 0, 0, .25); color: var(--text);
      transition: border-color .15s, background .15s;
    }
    .link--twitch { border-left-color: #9146ff; }
    .link--youtube { border-left-color: #d33a2c; }
    .link:hover { border-color: #6e5236; background: rgba(175, 96, 37, .08); }
    .link__name { font: 700 .9rem/1.2 Cinzel, Georgia, serif; letter-spacing: .05em; text-align: left; }
    .link__handle { white-space: nowrap; }
    .link__handle { color: var(--muted); font-style: italic; }
    a:focus-visible { outline: 2px solid var(--gold-bright); outline-offset: 3px; }
    footer { margin-top: 26px; font-size: .85rem; color: #7d6a55; font-style: italic; }
  </style>
</head>
<body>
  <main>
    <span class="corners" aria-hidden="true"></span>
    <span class="seal" aria-hidden="true"><img src="/images/logo.png" width="58" height="58" alt=""></span>
    <h1>${t('app.doseurs.title')}</h1>
    <p class="tagline">${t('app.doseurs.tagline')}</p>
    <div class="rule" aria-hidden="true">◆</div>
    <section class="game" aria-labelledby="game">
      <h2 id="game">${t('app.doseurs.game.name')}</h2>
      <p>${t('app.doseurs.game.text')}</p>
      <a class="play" href="${GAME}">${t('app.doseurs.game.open')}</a>
    </section>
    <h3>${t('app.doseurs.links.title')}</h3>
    <ul>
      ${link('https://www.twitch.tv/les_doseurs', t('app.doseurs.links.twitch'), t('app.doseurs.links.twitchHandle'), 'twitch')}
      ${link('https://www.youtube.com/@LesDoseurs', t('app.doseurs.links.youtube'), t('app.doseurs.links.youtubeHandle'), 'youtube')}
      ${link('https://www.youtube.com/@LesDoseursPOE', t('app.doseurs.links.youtubePoe'), t('app.doseurs.links.youtubePoeHandle'), 'youtube')}
    </ul>
    <footer>${t('app.doseurs.footer')}</footer>
  </main>
</body>
</html>`
})
