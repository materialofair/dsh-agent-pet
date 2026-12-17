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
  // Heads, paws and tail are animated separately at runtime. The transparent
  // atlas is independent of the standard 6 × 8, importable PNG format.
  const atlas = await page.evaluate(() => {
    const sheet = document.createElement('canvas')
    sheet.width = 2560
    sheet.height = 512
    const target = sheet.getContext('2d', { willReadFrequently: true })
    target.imageSmoothingQuality = 'high'
    const cell = document.createElement('canvas')
    cell.width = cell.height = 768
    const g = cell.getContext('2d')
    g.scale(3, 3)
    for (const [i, id] of ['blue', 'yellow'].entries()) {
      for (let p = 0; p < 10; p++) {
        g.clearRect(0, 0, 256, 256)
        drawYorkieFrame(g, id, 0, 0, p)
        target.drawImage(cell, p * 256, i * 256, 256, 256)
        const rgba = target.getImageData(p * 256, i * 256, 256, 256).data
        for (let j = 3; j < rgba.length; j += 4) {
          const x = j >> 2 & 255, y = j >> 10
          if (rgba[j] && Math.min(x, y, 255 - x, 255 - y) < 2) throw Error('Clipped part ' + id + '/' + p)
        }
      }
    }
    return sheet.toDataURL().split(',')[1]
  })
  await writeFile(new URL('../pets/yorkies/parts.png', import.meta.url), Buffer.from(atlas, 'base64'))
  // 24 samples per cycle for the default canvas. The standard 6x8 sheets
  // above remain compatible with the original importer and with CSS poses.
  const motion = await page.evaluate(() => {
    const n = 224
    const grid = document.createElement('canvas')
    grid.width = grid.height = 12 * n
    const target = grid.getContext('2d', { willReadFrequently: true })
    target.imageSmoothingQuality = 'high'
    const cell = document.createElement('canvas')
    cell.width = cell.height = 512
    const g = cell.getContext('2d')
    g.scale(2, 2)
    for (const [i, id] of ['blue', 'yellow'].entries()) {
      for (const [j, row] of [2, 3, 7].entries()) {
        for (let k = 0; k < 24; k++) {
          const x = k % 12 * n, y = (i * 6 + j * 2 + Math.floor(k / 12)) * n
          g.clearRect(0, 0, 256, 256)
          drawYorkieFrame(g, id, row, k / 4)
          target.drawImage(cell, x, y, n, n)
          const rgba = target.getImageData(x, y, n, n).data
          for (let b = 3; b < rgba.length; b += 4) {
            if (!rgba[b]) continue
            const u = (b >> 2) % n, v = Math.floor((b >> 2) / n)
            if (Math.min(u, v, n - 1 - u, n - 1 - v) < 2)
              throw Error('Clipped ' + id + '/' + row + '/' + k)
          }
        }
      }
    }
    return grid.toDataURL().split(',')[1]
  })
  await writeFile(new URL('../pets/yorkies/motion.png', import.meta.url), Buffer.from(motion, 'base64'))
} finally {
  await browser.close()
}
