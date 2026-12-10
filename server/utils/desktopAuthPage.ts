import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { fleuron, ornateFonts, ornateStyles, panelFrame } from '~/server/utils/ornatePage'

/** Texts for the inline script of a page, as a JavaScript object literal safe inside <script>. */
export function scriptTexts(texts: Record<string, string>) {
  return JSON.stringify(texts).replace(/</g, '\\u003c')
}

// The pages of the sign-in through Twitch (the desktop app's browser leg, an expired request): one
// small page without the site's bundle, in the site's own letters and panel (server/utils/ornatePage.ts),
// so that leaving for Twitch and coming back feels like one place. A ring turns around the seal
// while the page works; `data-busy` on the panel shows it.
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
  ${ornateFonts.replace('<link rel="stylesheet"', `<link rel="stylesheet" nonce="${nonce}"`)}
  <style nonce="${nonce}">${ornateStyles}
    h1 { font-size: 1.55rem; }
    .seal::after {
      content: ""; position: absolute; inset: -13px; border-radius: 50%; border: 1px dashed rgba(240, 194, 126, .55);
      opacity: 0; transition: opacity .3s;
    }
    .panel[data-busy] .seal::after { opacity: 1; animation: turn 6s linear infinite; }
    @keyframes turn { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .panel[data-busy] .seal::after { animation: none; } }
    p { margin: 18px 0 0; color: var(--muted); font-style: italic; }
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
    footer { margin-top: 28px; font: .72rem/1 Cinzel, Georgia, serif; letter-spacing: .14em; text-transform: uppercase; color: #7d6a55; }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <main class="panel"${busy ? ' data-busy' : ''}>
    ${panelFrame}
    <span class="seal" aria-hidden="true"><img src="/images/logo.png" width="62" height="62" alt=""></span>
    <h1 id="heading">${heading}</h1>
    ${fleuron}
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
