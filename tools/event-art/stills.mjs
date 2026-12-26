// The still pictures of the engraved event cards: what is shown without WebGL, and in the picture of a shared link.
// One moment of each puppet (utils/cardFinish/eventPuppet.ts), taken from the development server:
//   node tools/event-art/stills.mjs [address of the server]
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const site = process.argv[2] ?? 'http://127.0.0.1:3000'
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
  await page.goto(site + '/atelier-cadeau', { timeout: 90_000 })
  await page.locator('.event-scene canvas.is-shown').nth(1).waitFor({ timeout: 90_000 })
  for (const [name, kind, time] of [['closed', 'offering', 7], ['open', 'sacrifice', 10.2]]) {
    const picture = await page.evaluate(([kind, time]) => {
      const renderer = window.__finishRenderer, gl = renderer.gl, size = 1024
      const target = [...renderer.targets].find(target => target.scene?.puppet === kind)
      const { uSheet, uRelief, uLight } = target.layers
      renderer.puppet.pose({ kind, time, seed: 1, reach: 0, hand: [0, 0] }, { art: renderer.texture(uSheet), relief: renderer.texture(uRelief), light: renderer.texture(uLight) }, renderer.quad)
      const read = k => { const pixels = new Uint8Array(size * size * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, renderer.puppet.targets[k]); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return pixels }
      const art = read(0), light = read(2), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
      canvas.width = canvas.height = size
      const image = ctx.createImageData(size, size)
      for (let i = 0; i < art.length; i += 4) {
        const alpha = art[i + 3] / 255
        for (let c = 0; c < 3; c++) image.data[i + c] = alpha ? (art[i + c] * 1.15 + light[i + c] * .8) / alpha : 0
        image.data[i + 3] = art[i + 3]
      }
      ctx.putImageData(image, 0, 0)
      return canvas.toDataURL('image/webp', .92)
    }, [kind, time])
    writeFileSync(`public/images/event/engraved/merry-vaalmas-${name}.webp`, Buffer.from(picture.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
