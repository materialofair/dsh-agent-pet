import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeSheetLayout } from './sprite-sheet.js'

export const guestPath = fileURLToPath(new URL('../pets/yorkies/guest.png', import.meta.url))
export const motionPath = fileURLToPath(new URL('../pets/yorkies/motion.png', import.meta.url))
export const partsPath = fileURLToPath(new URL('../pets/yorkies/parts.png', import.meta.url))

const definitions = [
  ['duo', '双犬同框', '两只长毛小狗，布丁在左前方，月饼在右后方。'],
  ['yellow', '月饼', '黄马甲，圆耳朵，奶油色下巴，粉色骨头发夹。'],
  ['blue', '布丁', '深蓝马甲，蓬松的尖耳朵，棕色长毛，露出一点粉舌头。'],
]

export const yorkies = definitions.map(([id, name, description]) => ({
  id, name, description, version: '1.0.0', revision: 'yorkie-' + id + '-5',
  source: 'builtin', generated: false, style: 'sticker',
  avatarPath: fileURLToPath(new URL('../pets/yorkies/' + id + '.png', import.meta.url)),
  sheet: normalizeSheetLayout(undefined, { width: id === 'duo' ? 2304 : 1536, height: 2048 }),
  labels: {
    idle: '在这里陪你', thinking: '让我想想…', running_tool: '跑腿去啦',
    waiting_approval: '等你确认一下', done: '做好啦！', error: '遇到一点问题',
  },
}))

// The two independent tracks use solo sheets. The duo sheet is the still
// fallback for reduced motion and the eight individual pose thumbnails.
export const playtime = {
  ...yorkies.find(item => item.id === 'duo'),
  id: 'auto', name: '自动出场', revision: 'yorkie-auto-7',
  description: '布丁和月饼轮流来陪你，还会分别和女生击掌、接球，最后一起亲亲。',
}

// Bind the choice to the last import. Replacing that import activates it on
// restart, even if a builtin was previously selected. Never resolve user paths.
export function loadChoice(dataDir, stored) {
  try {
    const value = JSON.parse(readFileSync(join(dataDir, 'companion.json'), 'utf8'))
    if (value?.revision === (stored?.revision ?? null)) return value?.key
  } catch {
    // First launch or malformed choice. Use the configured default.
  }
}

export async function saveChoice(dataDir, key, stored) {
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  const temp = join(dataDir, '.companion-' + randomUUID() + '.tmp')
  try {
    await writeFile(temp, JSON.stringify({ key, revision: stored?.revision ?? null }), { mode: 0o600, flag: 'wx' })
    await rename(temp, join(dataDir, 'companion.json'))
  } finally {
    await rm(temp, { force: true }).catch(() => {})
  }
}
