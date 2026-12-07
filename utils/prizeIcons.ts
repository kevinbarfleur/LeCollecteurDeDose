// The icons of the Perandus Gambler's prizes, one set for the wheel (painted into its ring) and for
// the table of the house (as small pictures): the same drawing in both places. They are made of
// what the players know: the site's Vaal Orb for orbs, a card of the site for cards, a sealed
// booster, the shine of a foil; a red badge marks what is taken.

export type PrizeKind = 'nothing' | 'orbs' | 'jackpot' | 'booster' | 'card' | 'foil' | 'loss' | 'burn' | 'burn_duplicate' | 'dull'

/** The kind of a line of the table, from its effect. The biggest orb prize is the jackpot. */
export function prizeKind(effect: string, amount: number, topOrbs: number): PrizeKind {
  if (effect === 'nothing') return 'nothing'
  if (effect === 'orbs') return amount === topOrbs && topOrbs >= 20 ? 'jackpot' : 'orbs'
  if (effect === 'lose_orbs') return 'loss'
  if (effect === 'booster') return 'booster'
  if (effect === 'foil_card') return 'foil'
  if (effect === 'destroy_card') return 'burn'
  if (effect === 'destroy_duplicate') return 'burn_duplicate'
  if (effect === 'dull_card') return 'dull'
  return 'card'
}

type Pictures = { orb: HTMLImageElement, logo: HTMLImageElement }
let pictures: Promise<Pictures> | undefined
function load(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}
/** The pictures the icons are made of, loaded once. */
export function prizePictures() {
  pictures ??= Promise.all([load('/images/vaal-risitas.png'), load('/images/orb.png')]).then(([orb, logo]) => ({ orb, logo }))
  return pictures
}

/**
 * Paints the icon of a kind, centred at (0, 0), `s` its half size, on a 2D context already placed
 * (translated, rotated) by the caller.
 */
export function paintPrizeIcon(g: CanvasRenderingContext2D, kind: PrizeKind, s: number, pics: Pictures) {
  const orb = (x: number, y: number, size: number, dim = false) => {
    const w = size * 2, h = w * pics.orb.height / pics.orb.width
    g.save()
    if (dim) g.filter = 'grayscale(.85) brightness(.72)'
    g.shadowColor = 'rgba(0, 0, 0, .7)'; g.shadowBlur = size * .25; g.shadowOffsetY = size * .08
    g.drawImage(pics.orb, x - w / 2, y - h / 2, w, h)
    g.restore()
  }
  const card = (x: number, y: number, size: number, tilt = 0, face: 'plain' | 'holo' | 'dull' = 'plain') => {
    const w = size * 1.24, h = size * 1.74
    g.save()
    g.translate(x, y); g.rotate(tilt)
    g.shadowColor = 'rgba(0, 0, 0, .75)'; g.shadowBlur = size * .2; g.shadowOffsetY = size * .08
    // The frame, gilded.
    const frame = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
    frame.addColorStop(0, face === 'dull' ? '#8a8078' : '#f0d49a'); frame.addColorStop(.5, face === 'dull' ? '#5e5650' : '#b8864a'); frame.addColorStop(1, face === 'dull' ? '#7a706a' : '#e6c27e')
    g.fillStyle = frame
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, size * .14); g.fill()
    g.shadowColor = 'transparent'
    // The face: dark, or the rainbow of a foil (faded when it lost its shine).
    const iw = w * .8, ih = h * .84
    let inside: CanvasGradient
    if (face === 'holo' || face === 'dull') {
      inside = g.createLinearGradient(-iw / 2, -ih / 2, iw / 2, ih / 2)
      const stops = face === 'holo' ? ['#ff9ad0', '#ffe27a', '#8ff0c8', '#7ab8ff', '#c89aff'] : ['#7a7070', '#8a8484', '#6e6a6a', '#807a7a', '#6a6464']
      stops.forEach((colour, i) => inside.addColorStop(i / (stops.length - 1), colour))
    } else {
      inside = g.createLinearGradient(0, -ih / 2, 0, ih / 2)
      inside.addColorStop(0, '#3a2a20'); inside.addColorStop(1, '#140e0a')
    }
    g.fillStyle = inside
    g.beginPath(); g.roundRect(-iw / 2, -ih / 2, iw, ih, size * .08); g.fill()
    // The mark of the site in the middle.
    const lw = iw * .62, lh = lw * pics.logo.height / pics.logo.width
    g.globalAlpha = face === 'plain' ? .95 : .55
    g.drawImage(pics.logo, -lw / 2, -lh / 2, lw, lh)
    g.globalAlpha = 1
    if (face === 'holo') {
      // A sheen across the face.
      const sheen = g.createLinearGradient(-iw / 2, -ih / 2, iw / 2, ih / 2)
      sheen.addColorStop(.35, 'rgba(255,255,255,0)'); sheen.addColorStop(.5, 'rgba(255,255,255,.55)'); sheen.addColorStop(.65, 'rgba(255,255,255,0)')
      g.fillStyle = sheen
      g.beginPath(); g.roundRect(-iw / 2, -ih / 2, iw, ih, size * .08); g.fill()
    }
    g.restore()
  }
  const sparkle = (x: number, y: number, size: number) => {
    g.save()
    g.translate(x, y)
    g.fillStyle = '#fffbe8'; g.shadowColor = '#ffe9a0'; g.shadowBlur = size * .8
    g.beginPath()
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? size * .22 : size; k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
    g.closePath(); g.fill()
    g.restore()
  }
  const badge = (x: number, y: number, size: number, sign: '−' | '×') => {
    g.save()
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = size * .4
    const disc = g.createRadialGradient(x - size * .3, y - size * .3, size * .1, x, y, size)
    disc.addColorStop(0, '#ff6a4a'); disc.addColorStop(1, '#8a1408')
    g.fillStyle = disc
    g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill()
    g.shadowColor = 'transparent'
    g.strokeStyle = '#2a0604'; g.lineWidth = size * .14; g.stroke()
    g.strokeStyle = '#fff2ea'; g.lineWidth = size * .26; g.lineCap = 'round'
    g.beginPath()
    if (sign === '−') { g.moveTo(x - size * .48, y); g.lineTo(x + size * .48, y) }
    else { g.moveTo(x - size * .4, y - size * .4); g.lineTo(x + size * .4, y + size * .4); g.moveTo(x + size * .4, y - size * .4); g.lineTo(x - size * .4, y + size * .4) }
    g.stroke()
    g.restore()
  }
  const flames = (x: number, y: number, size: number) => {
    // Tongues of fire licking up from below, a hot core in each.
    g.save()
    g.translate(x, y)
    g.globalCompositeOperation = 'lighter'
    const tongue = (dx: number, h: number, w: number, lean: number, core: boolean) => {
      const fire = g.createLinearGradient(0, size * .35, 0, -size * h)
      if (core) { fire.addColorStop(0, 'rgba(255, 250, 210, .95)'); fire.addColorStop(.5, 'rgba(255, 200, 80, .8)'); fire.addColorStop(1, 'rgba(255, 120, 20, 0)') }
      else { fire.addColorStop(0, 'rgba(255, 150, 40, .95)'); fire.addColorStop(.55, 'rgba(230, 60, 12, .75)'); fire.addColorStop(1, 'rgba(160, 20, 6, 0)') }
      g.fillStyle = fire
      g.beginPath()
      g.moveTo(size * (dx - w), size * .35)
      g.bezierCurveTo(size * (dx - w * 1.1), -size * h * .3, size * (dx + lean - w * .3), -size * h * .6, size * (dx + lean), -size * h)
      g.bezierCurveTo(size * (dx + lean * .4 + w * .5), -size * h * .55, size * (dx + w * 1.1), -size * h * .25, size * (dx + w), size * .35)
      g.closePath(); g.fill()
    }
    for (const [dx, h, w, lean] of [[-.62, .8, .3, -.12], [-.25, 1.25, .34, .08], [.2, 1.05, .32, -.1], [.6, .85, .28, .14]] as const) tongue(dx, h, w, lean, false)
    for (const [dx, h, w, lean] of [[-.3, .7, .17, .05], [.18, .6, .16, -.05]] as const) tongue(dx, h, w, lean, true)
    g.restore()
  }
  const charred = (x: number, y: number, size: number) => {
    // The lower half of a card burnt black, its edge glowing.
    const w = size * 1.24, h = size * 1.74
    g.save()
    g.translate(x, y)
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, size * .14); g.clip()
    const soot = g.createLinearGradient(0, -h * .1, 0, h / 2)
    soot.addColorStop(0, 'rgba(10, 6, 4, 0)'); soot.addColorStop(.35, 'rgba(10, 6, 4, .85)'); soot.addColorStop(1, 'rgba(4, 2, 1, 1)')
    g.fillStyle = soot
    g.fillRect(-w / 2, -h * .1, w, h * .6)
    g.restore()
  }

  switch (kind) {
    case 'orbs': orb(0, 0, s * .92); break
    case 'jackpot':
      // A heap of orbs in a burst of gold.
      g.save()
      const burst = g.createRadialGradient(0, 0, s * .1, 0, 0, s)
      burst.addColorStop(0, 'rgba(255, 220, 120, .75)'); burst.addColorStop(1, 'rgba(255, 200, 80, 0)')
      g.fillStyle = burst; g.beginPath(); g.arc(0, 0, s, 0, Math.PI * 2); g.fill()
      g.restore()
      orb(-s * .42, s * .25, s * .5); orb(s * .42, s * .25, s * .5); orb(0, -s * .22, s * .55)
      break
    case 'loss': orb(-s * .08, -s * .04, s * .84, true); badge(s * .55, s * .55, s * .36, '−'); break
    case 'card': card(0, 0, s * .82); break
    case 'booster': {
      // A sealed booster: a foil wrapper crimped at both ends, the site's mark on it.
      const w = s * 1.15, h = s * 1.75
      g.save()
      g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = s * .2
      const wrap = g.createLinearGradient(-w / 2, 0, w / 2, 0)
      wrap.addColorStop(0, '#5a1010'); wrap.addColorStop(.45, '#b02a20'); wrap.addColorStop(.55, '#d84a34'); wrap.addColorStop(1, '#4a0c0c')
      g.fillStyle = wrap
      g.beginPath()
      g.moveTo(-w / 2, -h / 2 + s * .12)
      for (let k = 0; k <= 8; k++) g.lineTo(-w / 2 + w * k / 8, -h / 2 + (k % 2 ? 0 : s * .12))
      g.lineTo(w / 2, h / 2 - s * .12)
      for (let k = 8; k >= 0; k--) g.lineTo(-w / 2 + w * k / 8, h / 2 - (k % 2 ? 0 : s * .12))
      g.closePath(); g.fill()
      g.shadowColor = 'transparent'
      g.fillStyle = 'rgba(255, 220, 160, .25)'
      g.fillRect(-w / 2, -h / 2 + s * .2, w, s * .08); g.fillRect(-w / 2, h / 2 - s * .28, w, s * .08)
      const lw = w * .72, lh = lw * pics.logo.height / pics.logo.width
      g.drawImage(pics.logo, -lw / 2, -lh / 2, lw, lh)
      g.restore()
      break
    }
    case 'foil': card(0, s * .05, s * .8, 0, 'holo'); sparkle(s * .5, -s * .62, s * .38); sparkle(-s * .55, s * .5, s * .22); break
    case 'dull': card(0, 0, s * .8, 0, 'dull'); badge(s * .55, s * .58, s * .34, '−'); break
    case 'burn': card(0, -s * .12, s * .74, 0); charred(0, -s * .12, s * .74); flames(0, s * .6, s * .62); break
    case 'burn_duplicate':
      card(-s * .26, -s * .06, s * .66, -.2); card(s * .26, s * .04, s * .66, .16)
      badge(s * .55, s * .58, s * .32, '×')
      break
    default: {
      // Nothing: where an orb would be, only its ghost in a broken ring.
      g.save()
      g.globalAlpha = .22
      orb(0, 0, s * .7, true)
      g.globalAlpha = 1
      g.strokeStyle = 'rgba(200, 186, 166, .75)'; g.lineWidth = s * .08; g.lineCap = 'round'
      g.setLineDash([s * .2, s * .17])
      g.beginPath(); g.arc(0, 0, s * .86, 0, Math.PI * 2); g.stroke()
      g.restore()
    }
  }
}

const urls = new Map<PrizeKind, string>()
/** The icon of a kind as a small picture (a data URL), for the page. */
export async function prizeIconUrl(kind: PrizeKind, size = 96) {
  const known = urls.get(kind)
  if (known) return known
  const pics = await prizePictures()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.translate(size / 2, size / 2)
  paintPrizeIcon(g, kind, size * .45, pics)
  const url = canvas.toDataURL('image/png')
  urls.set(kind, url)
  return url
}
