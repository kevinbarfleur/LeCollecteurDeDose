import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'

/** Texts for the inline script of a page, as a JavaScript object literal safe inside <script>. */
export function scriptTexts(texts: Record<string, string>) {
  return JSON.stringify(texts).replace(/</g, '\\u003c')
}

export function desktopAuthPage(event: H3Event, heading: string, content: string, script = '') {
  const nonce = randomBytes(18).toString('base64')
  setResponseHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  })
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${wording('auth.page.title', { heading })}</title>
  <style nonce="${nonce}">
    :root { color-scheme: dark; font: 16px/1.55 system-ui, sans-serif; color: #ede2cf; background: #100e0d; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px; box-sizing: border-box;
      background: radial-gradient(ellipse at 50% 35%, #271e17, transparent 64%); }
    main { width: min(100%, 440px); box-sizing: border-box; padding: clamp(24px, 5vw, 40px); border: 1px solid #69503a;
      background: linear-gradient(155deg, #211a15, #14110f 73%); box-shadow: inset 0 0 0 3px #16120f, 0 22px 65px #0008;
      border-radius: 6px; }
    img { display: block; width: 42px; height: 42px; margin-bottom: 16px; }
    h1 { margin: 0; font: 600 27px/1.2 Georgia, serif; }
    p { margin: 12px 0 0; color: #c8b7a3; }
    .actions { margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; }
    a { color: #dfb584; text-underline-offset: 3px; }
    a.primary { display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; border: 1px solid #9a6f47; border-radius: 4px;
      background: linear-gradient(#513720, #2d2117); color: #f3ddbd; font-weight: 650; text-decoration: none; }
    a.primary:hover { border-color: #e6ad73; background: #513720; }
    a:focus-visible { outline: 2px solid #e6ad73; outline-offset: 4px; }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <main>
    <img src="/images/logo.png" width="42" height="42" alt="">
    <h1 id="heading">${heading}</h1>
    ${content}
  </main>
  ${script ? `<script nonce="${nonce}">${script}</script>` : ''}
</body>
</html>`
}
