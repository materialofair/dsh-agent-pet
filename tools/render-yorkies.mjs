import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import { drawYorkieFrame } from './yorkies.js'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: drawYorkieFrame.toString() })
  for (const variant of ['yellow', 'blue', 'duo']) {
    const result = await page.evaluate(v => {
      const w = v === 'duo' ? 384 : 256
      const sheet = document.createElement('canvas')
      sheet.width = w * 6
      sheet.height = 256 * 8
      const target = sheet.getContext('2d', { willReadFrequently: true })
      const cell = document.createElement('canvas')
      cell.width = w * 3
      cell.height = 256 * 3
      const ctx = cell.getContext('2d')
      ctx.scale(3, 3)
      target.imageSmoothingQuality = 'high'
      const margins = []
      for (let y = 0; y < 8; y++) {
        const min = [w, 256, w, 256]
        for (let x = 0; x < 6; x++) {
          ctx.clearRect(0, 0, w, 256)
          drawYorkieFrame(ctx, v, y, x)
          target.drawImage(cell, x * w, y * 256, w, 256)
          const rgba = target.getImageData(x * w, y * 256, w, 256).data
          for (let j = 0; j < rgba.length; j += 4) {
            if (!rgba[j + 3]) continue
            const cx = j / 4 % w, cy = Math.floor(j / 4 / w)
            min[0] = Math.min(min[0], cx)
            min[1] = Math.min(min[1], cy)
            min[2] = Math.min(min[2], w - cx - 1)
            min[3] = Math.min(min[3], 255 - cy)
          }
        }
        margins.push(min)
      }
      return { png: sheet.toDataURL().split(',')[1], margins }
    }, variant)
    console.log(variant, JSON.stringify(result.margins))
    await writeFile(new URL('../pets/yorkies/' + variant + '.png', import.meta.url), Buffer.from(result.png, 'base64'))
    if (result.margins.flat().some(d => d < 2)) process.exitCode = 1
  }
} finally {
  await browser.close()
}
