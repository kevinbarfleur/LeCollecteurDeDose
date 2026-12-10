// The frame of the site's panels for pages served without the site's bundle (the sign-in pages,
// lesdoseurs.com): the same plate as RunicBox (iron texture, engraved fillet) with the same carved
// corners and fleuron as RunicOrnament, drawn inline. Colours come from assets/css/materials.css.

const CORNER_LINES = `
  <path d="M4 66 V17 C4 9.5 9.5 4 17 4 H66" stroke-width="1.6"/>
  <path d="M11 42 V21 C11 15.5 15.5 11 21 11 H42"/>
  <circle cx="22.5" cy="22.5" r="8"/>
  <path d="M29.5 18.5 C 36 13.5, 45 13, 52 15.5 C 58 17.8, 62.5 16.2, 62 12.6 C 61.5 9.4, 57 9.6, 57.4 12.8" stroke-width="1.25"/>
  <path d="M18.5 29.5 C 13.5 36, 13 45, 15.5 52 C 17.8 58, 16.2 62.5, 12.6 62 C 9.4 61.5, 9.6 57, 12.8 57.4" stroke-width="1.25"/>
  <path d="M29 29 L 38.5 38.5"/>
  <path d="M36 15 C 35.5 19, 33 22, 30 24" stroke-width="0.9"/>
  <path d="M15 36 C 19 35.5, 22 33, 24 30" stroke-width="0.9"/>`
const CORNER_FILLS = `
  <path d="M41 13.9 C 43 9.8, 47 8.4, 50.5 8.8 C 47.5 10.2, 44.5 12, 41 13.9 Z"/>
  <path d="M45 15 C 47.5 19.2, 51.5 20.6, 54.5 20 C 51.5 18.8, 48.5 17.2, 45 15 Z"/>
  <path d="M13.9 41 C 9.8 43, 8.4 47, 8.8 50.5 C 10.2 47.5, 12 44.5, 13.9 41 Z"/>
  <path d="M15 45 C 19.2 47.5, 20.6 51.5, 20 54.5 C 18.8 51.5, 17.2 48.5, 15 45 Z"/>
  <path d="M40.5 38 L 43 40.5 L 40.5 43 L 38 40.5 Z"/>
  <circle cx="72" cy="4" r="1.3"/><circle cx="78" cy="4" r="0.9"/><circle cx="83" cy="4" r="0.55"/>
  <circle cx="4" cy="72" r="1.3"/><circle cx="4" cy="78" r="0.9"/><circle cx="4" cy="83" r="0.55"/>`

const corner = (position: 'tl' | 'tr' | 'bl' | 'br') => `<svg class="orn orn--${position}" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
  <g class="orn__shadow" transform="translate(0 1.4)"><g class="orn__lines">${CORNER_LINES}</g><g class="orn__fills">${CORNER_FILLS}</g></g>
  <g class="orn__metal"><g class="orn__lines">${CORNER_LINES}</g><g class="orn__fills">${CORNER_FILLS}</g></g>
  <path class="orn__gem" d="M22.5 17.5 L27.5 22.5 L22.5 27.5 L17.5 22.5 Z"/>
</svg>`

const FLEURON_LINES = `
  <circle cx="110" cy="14" r="7.5"/>
  <path d="M117.5 12 C 124 6, 134 5.5, 141 9.5 C 146 12.5, 151 11, 150.5 7.6 C 150 5, 146.4 5.4, 146.8 8.2" stroke-width="1.2"/>
  <path d="M117 16.5 C 125 21.5, 137 21.5, 146 17"/>
  <path d="M156 14 H 196" stroke-width="1.1"/>
  <path d="M102.5 12 C 96 6, 86 5.5, 79 9.5 C 74 12.5, 69 11, 69.5 7.6 C 70 5, 73.6 5.4, 73.2 8.2" stroke-width="1.2"/>
  <path d="M103 16.5 C 95 21.5, 83 21.5, 74 17"/>
  <path d="M64 14 H 24" stroke-width="1.1"/>`
const FLEURON_FILLS = `
  <path d="M128 8 C 131 4, 135.5 3, 139 3.6 C 135.5 4.8, 132 6.2, 128 8 Z"/>
  <path d="M92 8 C 89 4, 84.5 3, 81 3.6 C 84.5 4.8, 88 6.2, 92 8 Z"/>
  <path d="M152 14 L 155 11 L 158 14 L 155 17 Z"/><path d="M68 14 L 65 11 L 62 14 L 65 17 Z"/>
  <circle cx="201" cy="14" r="1.2"/><circle cx="207" cy="14" r="0.8"/><circle cx="212" cy="14" r="0.5"/>
  <circle cx="19" cy="14" r="1.2"/><circle cx="13" cy="14" r="0.8"/><circle cx="8" cy="14" r="0.5"/>`

/** The frieze under a title. */
export const fleuron = `<svg class="fleuron" viewBox="0 0 220 28" aria-hidden="true" focusable="false">
  <g class="orn__shadow" transform="translate(0 1.3)"><g class="orn__lines">${FLEURON_LINES}</g><g class="orn__fills">${FLEURON_FILLS}</g></g>
  <g class="orn__metal"><g class="orn__lines">${FLEURON_LINES}</g><g class="orn__fills">${FLEURON_FILLS}</g></g>
  <path class="orn__gem" d="M110 9.5 L114.5 14 L110 18.5 L105.5 14 Z"/>
</svg>`

/** The engraved fillet and the four carved corners, to put first inside the panel. */
export const panelFrame = `<span class="panel__frame" aria-hidden="true"></span>${corner('tl')}${corner('tr')}${corner('bl')}${corner('br')}`

/** The styles of the page body, the panel, its ornaments, the seal and the gilded button. */
export const ornateStyles = `
  :root { color-scheme: dark; --gold: #c8955a; --gold-bright: #f0c27e; --text: #ece0cc; --muted: #b9a68e;
    --orn-metal: #a8743f; --orn-shadow: rgba(0, 0, 0, .92); }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 72px 18px 32px;
    font: 1.12rem/1.5 "Crimson Text", Georgia, serif; color: var(--text); background: #0a0908;
    background-image:
      radial-gradient(ellipse 60% 45% at 50% 30%, rgba(175, 96, 37, .17), transparent 70%),
      radial-gradient(ellipse at 50% 115%, rgba(110, 20, 20, .22), transparent 60%);
  }
  .panel {
    position: relative; isolation: isolate; width: min(100%, 480px); text-align: center;
    padding: 72px clamp(26px, 6vw, 46px) 40px; border-radius: 6px;
    background: linear-gradient(180deg, rgba(24, 22, 19, .97), rgba(14, 13, 12, .98));
    border: 1px solid rgba(74, 62, 48, .6);
    box-shadow: inset 0 1px 0 rgba(255, 236, 212, .06), inset 0 0 40px rgba(0, 0, 0, .35), 0 30px 70px -20px rgba(0, 0, 0, .95);
  }
  .panel::before {
    content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
    background: url("/textures/iron.webp") 0 0 / 360px; mix-blend-mode: overlay; opacity: .14;
  }
  .panel__frame {
    position: absolute; inset: 6px; border: 1px solid rgba(0, 0, 0, .55); border-radius: 3px; pointer-events: none;
    box-shadow: 0 1px 0 rgba(255, 236, 212, .045), inset 0 1px 0 rgba(255, 236, 212, .045);
  }
  .orn { position: absolute; width: 56px; height: 56px; opacity: .9; pointer-events: none; overflow: visible; }
  .orn--tl { top: 3.5px; left: 3.5px; }
  .orn--tr { top: 3.5px; right: 3.5px; transform: scaleX(-1); }
  .orn--bl { bottom: 3.5px; left: 3.5px; transform: scaleY(-1); }
  .orn--br { bottom: 3.5px; right: 3.5px; transform: scale(-1, -1); }
  .orn__lines { fill: none; stroke-width: 1; stroke-linecap: round; stroke-linejoin: round; }
  .orn__shadow .orn__lines { stroke: var(--orn-shadow); } .orn__shadow .orn__fills { fill: var(--orn-shadow); }
  .orn__metal .orn__lines { stroke: var(--orn-metal); } .orn__metal .orn__fills { fill: var(--orn-metal); }
  .orn__gem { fill: #2a1210; stroke: var(--orn-metal); stroke-width: 1; }
  .fleuron { display: block; width: min(220px, 70%); height: auto; margin: 14px auto 0; overflow: visible; }
  .seal {
    position: absolute; top: -44px; left: 50%; width: 88px; height: 88px; margin-left: -44px; border-radius: 50%;
    display: grid; place-items: center; background: radial-gradient(circle at 35% 30%, #3a2a1c, #120e0b);
    box-shadow: 0 0 0 2px #0a0705, 0 0 0 4px var(--gold), 0 0 0 6px #0a0705, 0 0 0 7px rgba(168, 116, 63, .35), 0 12px 28px rgba(0, 0, 0, .75);
  }
  .seal img { width: 62px; height: 62px; border-radius: 50%; }
  h1 { margin: 0; font: 700 1.9rem/1.2 Cinzel, Georgia, serif; letter-spacing: .06em; color: var(--text); text-shadow: 0 2px 6px #000; }
  .button {
    display: inline-flex; align-items: center; gap: 10px; min-height: 42px; padding: 0 18px;
    border: 1px solid #9a6f47; border-radius: 3px; text-decoration: none; text-transform: uppercase;
    font: 700 .82rem/1 Cinzel, Georgia, serif; letter-spacing: .08em; color: #f6e3c4;
    background: linear-gradient(#6b4626, #3a2615); box-shadow: inset 0 1px 0 rgba(255, 226, 180, .25), 0 4px 14px rgba(0, 0, 0, .5);
  }
  .button::before, .button::after { content: "\\25C6"; font-size: .55rem; color: var(--gold-bright); }
  .button:hover { border-color: var(--gold-bright); background: linear-gradient(#7b5230, #452d19); }
  a:focus-visible { outline: 2px solid var(--gold-bright); outline-offset: 3px; }
  @media (max-width: 480px) { .orn { width: 42px; height: 42px; } .panel { padding-top: 66px; } }
`

/** The fonts of the site, for a page outside the site's bundle (allowed by its CSP). */
export const ornateFonts = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Crimson+Text:ital,wght@0,400;0,600;1,400&display=swap">`
