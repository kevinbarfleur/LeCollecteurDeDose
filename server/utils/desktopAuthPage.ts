import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'

/** Texts for the inline script of a page, as a JavaScript object literal safe inside <script>. */
export function scriptTexts(texts: Record<string, string>) {
  return JSON.stringify(texts).replace(/</g, '\\u003c')
}

// The pages of the sign-in through Twitch (the desktop app's browser leg, an expired request): one
// small page without the site's bundle, in the site's own letters (Cinzel, Crimson Text) and frame
// (a dark plate, gilded corners, the seal), so that leaving for Twitch and coming back feels like
// one place. A ring of runes turns while the page works; `data-busy` on <main> shows it.
export function desktopAuthPage(event: H3Event, heading: string, content: string, script = '') {
  const nonce = randomBytes(18).toString('base64')
  setResponseHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  })
  const busy = /id="status"/.test(content)
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${wording('auth.page.title', { heading })}</title>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" nonce="${nonce}" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Crimson+Text:ital,wght@0,400;0,600;1,400&display=swap">
  <style nonce="${nonce}">
    :root { color-scheme: dark; --gold: #c8955a; --gold-bright: #f0c27e; --text: #ece0cc; --muted: #b9a68e; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
      font: 1.12rem/1.5 "Crimson Text", Georgia, serif; color: var(--text); background: #0a0908;
      background-image:
        radial-gradient(ellipse 60% 45% at 50% 38%, rgba(175, 96, 37, .16), transparent 70%),
        radial-gradient(ellipse at 50% 110%, rgba(110, 20, 20, .18), transparent 60%),
        repeating-linear-gradient(45deg, rgba(255, 255, 255, .012) 0 2px, transparent 2px 9px);
    }
    main {
      position: relative; width: min(100%, 460px); padding: 64px clamp(26px, 6vw, 44px) 36px; text-align: center;
      border: 1px solid #5c4530; border-radius: 4px;
      background: linear-gradient(170deg, #1f1915, #13100e 72%);
      box-shadow: inset 0 0 0 4px #0f0c0a, inset 0 0 0 5px #3a2c20, 0 28px 70px rgba(0, 0, 0, .75);
    }
    /* Gilded corners, as on the site's frames */
    main::before, main::after, .corners::before, .corners::after {
      content: ""; position: absolute; width: 22px; height: 22px; border: 2px solid var(--gold); opacity: .85;
    }
    main::before { top: 9px; left: 9px; border-right: 0; border-bottom: 0; }
    main::after { top: 9px; right: 9px; border-left: 0; border-bottom: 0; }
    .corners::before { bottom: 9px; left: 9px; border-right: 0; border-top: 0; }
    .corners::after { bottom: 9px; right: 9px; border-left: 0; border-top: 0; }
    /* The seal: the logo in a gilded ring, half out of the frame */
    .seal {
      position: absolute; top: -38px; left: 50%; width: 76px; height: 76px; margin-left: -38px; border-radius: 50%;
      display: grid; place-items: center; background: radial-gradient(circle at 35% 30%, #3a2a1c, #120e0b);
      box-shadow: 0 0 0 2px #0a0705, 0 0 0 4px var(--gold), 0 0 0 6px #0a0705, 0 10px 26px rgba(0, 0, 0, .7);
    }
    .seal img { width: 52px; height: 52px; border-radius: 50%; }
    .seal::after {
      content: ""; position: absolute; inset: -12px; border-radius: 50%; border: 1px dashed rgba(240, 194, 126, .55);
      opacity: 0; transition: opacity .3s;
    }
    main[data-busy] .seal::after { opacity: 1; animation: turn 6s linear infinite; }
    @keyframes turn { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { main[data-busy] .seal::after { animation: none; } }
    h1 {
      margin: 0; font: 700 1.55rem/1.25 Cinzel, Georgia, serif; letter-spacing: .04em; color: var(--text);
      text-shadow: 0 2px 6px #000;
    }
    .rule { display: flex; align-items: center; gap: 10px; margin: 14px auto 0; width: 70%; color: var(--gold); font-size: .7rem; }
    .rule::before, .rule::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, #6e5236, transparent); }
    p { margin: 16px 0 0; color: var(--muted); font-style: italic; }
    .actions { margin-top: 26px; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 12px 20px; }
    a { color: var(--gold-bright); text-underline-offset: 3px; font-family: Cinzel, Georgia, serif; font-size: .82rem; letter-spacing: .06em; }
    a.primary {
      display: inline-flex; align-items: center; gap: 10px; min-height: 42px; padding: 0 18px;
      border: 1px solid #9a6f47; border-radius: 3px; text-decoration: none; text-transform: uppercase; font-weight: 700;
      color: #f6e3c4; background: linear-gradient(#6b4626, #3a2615);
      box-shadow: inset 0 1px 0 rgba(255, 226, 180, .25), 0 4px 14px rgba(0, 0, 0, .5);
    }
    a.primary::before, a.primary::after { content: "\\25C6"; font-size: .55rem; color: var(--gold-bright); }
    a.primary:hover { border-color: var(--gold-bright); background: linear-gradient(#7b5230, #452d19); }
    a:focus-visible { outline: 2px solid var(--gold-bright); outline-offset: 4px; }
    footer { margin-top: 28px; font: .72rem/1 Cinzel, Georgia, serif; letter-spacing: .14em; text-transform: uppercase; color: #7d6a55; }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <main${busy ? ' data-busy' : ''}>
    <span class="corners" aria-hidden="true"></span>
    <span class="seal" aria-hidden="true"><img src="/images/logo.png" width="52" height="52" alt=""></span>
    <h1 id="heading">${heading}</h1>
    <div class="rule" aria-hidden="true">◆</div>
    ${content}
    <footer>${wording('auth.page.brand')}</footer>
  </main>
  ${script ? `<script nonce="${nonce}">${script}${busy ? `
    // The ring stops once the page has said its last word (success leaves the page, failure stays).
    const settle = () => { const retry = document.querySelector('#retry'); if (retry && !retry.hidden) document.querySelector('main')?.removeAttribute('data-busy') };
    settle();
    new MutationObserver(settle).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });` : ''}</script>` : ''}
</body>
</html>`
}
