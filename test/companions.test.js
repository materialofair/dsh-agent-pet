import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../lib/index.js'
import { yorkies } from '../lib/companions.js'
import { readPngSize } from '../lib/pet-generation.js'
import { DEFAULT_PET_FILE } from '../lib/pet-config.js'
import { SHEET_POSES, cellForState } from '../lib/sprite-sheet.js'

async function fixture(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-yorkies-'))
  t.after(() => rm(dataDir, { recursive: true, force: true }))
  return (options = {}) => {
    const routes = new Map()
    const events = new Map()
    apply({
      on(name, handler) { events.set(name, handler) },
      credentials: { describe: async () => ({ configured: false }) },
      connection: { fetch: { register({ path, fetch }) {
        routes.set(path, fetch)
        return () => routes.delete(path)
      } } },
      effect(fn) { t.after(fn()) },
    }, { dataDir, ...options })
    const call = (path = '', body) => {
      const route = '/api/agent-pet' + path
      return routes.get(route.split('?')[0])(new Request('http://localhost' + route, body === undefined ? {} : {
        method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
      }))
    }
    return {
      call, events,
      status: async () => (await call()).json(),
      select: async key => (await call('/select', { key })).json(),
    }
  }
}

test('all three transparent animation sheets agree with the public metadata and eight poses', async t => {
  const open = await fixture(t)
  const ui = open()
  assert.equal((await ui.status()).pet.id, 'auto')
  for (const dog of yorkies) {
    const { pet } = await ui.select(dog.id)
    assert.ok(!('avatarPath' in pet))
    const avatar = await ui.call('/avatar')
    assert.equal(avatar.headers.get('content-type'), 'image/png')
    const png = Buffer.from(await avatar.arrayBuffer())
    assert.deepEqual(png, await readFile(dog.avatarPath))
    assert.equal(png[25], 6) // RGBA
    assert.deepEqual(readPngSize(png), { width: pet.sheet.width, height: pet.sheet.height })
    assert.equal(pet.sheet.columns, 6)
    assert.equal(pet.sheet.rows, 8)
    SHEET_POSES.forEach((pose, row) => {
      assert.deepEqual(cellForState(pose, pet.sheet), { column: 0, row, frames: 6 })
    })
  }
})

test('selection survives restarts, keeps active tool state and rejects unknown keys', async t => {
  const open = await fixture(t)
  const ui = open()
  ui.events.get('session/event')(null, { type: 'tool/call' })
  assert.equal((await ui.select('blue')).event.state, 'running_tool')
  for (const key of ['saved', '../index.js', 'constructor', ['yellow'], null]) {
    assert.equal((await ui.call('/select', { key })).status, 400)
  }
  await ui.call('/prefs', { reset: true })
  assert.equal((await open().status()).pet.id, 'blue')
  assert.equal((await ui.select('original')).pet.name, 'Momo')
  assert.match((await ui.call('/avatar')).headers.get('content-type'), /image\/svg/)
  assert.equal((await open().status()).pet.name, 'Momo')
})

test('a configured pet is honored and imports survive switching back and forth', async t => {
  const open = await fixture(t)
  const ui = open({ petFile: DEFAULT_PET_FILE })
  assert.equal((await ui.status()).pet.name, 'Momo')
  await ui.select('yellow')
  // Small PNG fixture from a local base64 literal, never call a remote service.
  const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII='
  const upload = async () => {
    const response = await ui.call('/import', {
      name: 'Test', description: 'a small local fixture', image, sheet: { columns: 1, rows: 1 },
    })
    assert.equal(response.status, 200)
    return (await response.json()).pet
  }
  const custom = await upload()
  assert.equal((await open().status()).pet.revision, custom.revision)
  await ui.select('duo')
  assert.equal((await open().status()).pet.id, 'duo')
  assert.equal((await ui.select('saved')).pet.revision, custom.revision)
  await ui.select('blue')
  const second = await upload()
  assert.equal((await open().status()).pet.revision, second.revision)
  assert.notEqual(second.revision, custom.revision)
  assert.equal((await ui.call('/reset', {})).status, 200)
  assert.equal((await ui.status()).pet.name, 'Momo')
  assert.equal((await ui.call('/select', { key: 'saved' })).status, 400)
})

test('auto keeps its selection while loading each solo actor independently', async t => {
  const open = await fixture(t)
  const ui = open()
  for (const key of ['blue', 'yellow']) {
    const response = await ui.call('/avatar?dog=' + key + '&v=1')
    const sheet = yorkies.find(item => item.id === key)
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(sheet.avatarPath))
  }
  for (const key of ['duo', 'saved', '../index.js', 'constructor', '']) {
    assert.equal((await ui.call('/avatar?dog=' + key)).status, 400)
  }
  assert.equal((await ui.status()).pet.id, 'auto')
  await ui.select('duo')
  assert.equal((await open().status()).pet.id, 'duo')
  await ui.select('auto')
  assert.equal((await open().status()).pet.id, 'auto')
})

test('the two-row parts atlas is a read-only resource, never a selectable pet', async t => {
  const open = await fixture(t)
  const ui = open()
  const result = await ui.call('/avatar?dog=parts&v=3')
  assert.equal(result.status, 200)
  const png = Buffer.from(await result.arrayBuffer())
  assert.equal(png[25], 6)
  assert.deepEqual(readPngSize(png), { width: 2560, height: 512 })
  assert.equal((await ui.call('/select', { key: 'parts' })).status, 400)
  assert.equal((await ui.status()).pet.id, 'auto')
})

test('old selection keys resolve to the correct names and motion is read-only', async t => {
  const open = await fixture(t)
  const ui = open()
  for (const [key, name] of [['yellow', '月饼'], ['blue', '布丁']]) {
    assert.equal((await ui.select(key)).pet.name, name)
    assert.equal((await open().status()).pet.name, name)
  }
  const atlas = await ui.call('/avatar?dog=motion&v=5')
  assert.equal(atlas.status, 200)
  assert.equal(atlas.headers.get('content-type'), 'image/png')
  const png = Buffer.from(await atlas.arrayBuffer())
  assert.deepEqual(readPngSize(png), { width: 12 * 224, height: 12 * 224 })
  assert.equal(png[25], 6)
  assert.equal((await ui.call('/select', { key: 'motion' })).status, 400)
  assert.equal((await ui.status()).pet.id, 'blue')
})

test('the guest is a transparent expression sheet, not a selectable pet', async t => {
  const open = await fixture(t)
  const ui = open()
  const res = await ui.call('/avatar?dog=guest&v=7')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/png')
  const sheet = Buffer.from(await res.arrayBuffer())
  assert.equal(sheet[25], 6)
  assert.deepEqual(readPngSize(sheet), { width: 1254, height: 1254 })
  assert.equal((await ui.call('/select', { key: 'guest' })).status, 400)
  assert.equal((await ui.status()).pet.id, 'auto')
})
