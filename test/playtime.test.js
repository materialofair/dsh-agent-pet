import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const source = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
let playtime
runInNewContext(source, {
  window: { __ModuleLoader__: { load(spec) { playtime = spec.factory(() => ({})).playtime } } },
})
const { createShow, focusScene } = playtime

test('both coats take a solo turn and alternate ball games without changing pets', () => {
  for (const random of [.06, .39, .65, .93]) {
    const sample = createShow(() => random)
    const solos = new Set(), games = new Set()
    for (let time = 0; time < 100000; time += 50) {
      const scene = sample(time)
      assert.ok(scene.actors.length >= 1 && scene.actors.length <= 2)
      assert.equal(new Set(scene.actors.map(actor => actor.id)).size, scene.actors.length)
      if (scene.name === 'solo') {
        assert.equal(scene.actors.length, 1)
        solos.add(scene.actors[0].id)
      }
      if (scene.ball) {
        games.add(scene.name)
        assert.equal(scene.actors.length, 2)
        assert.ok(scene.ball.x - scene.ball.size >= 0 && scene.ball.x + scene.ball.size <= 300)
        assert.ok(scene.ball.y - scene.ball.size >= 0 && scene.ball.y + scene.ball.size <= 148)
      }
      for (const dog of scene.actors) {
        assert.ok(dog.x - dog.scale * 58 >= -.001 && dog.x + dog.scale * 58 <= 300.001)
        assert.ok(dog.scale >= 0 && dog.scale <= 1)
        assert.ok(dog.lift >= 0 && dog.lift <= 22)
      }
    }
    assert.deepEqual(solos, new Set(['yellow', 'blue']))
    assert.deepEqual(games, new Set(['pass', 'chase']))
  }
})

test('initial entrances can be solo or staggered pairs with either dog leading', () => {
  const start = (values) => createShow(() => values.shift() ?? .5)
  const pair = start([.9, .9, .1])
  assert.equal(pair(250).actors[0].id, 'yellow')
  assert.equal(pair(820).name, 'join')
  const solo = start([.1, .5, .7])
  assert.equal(solo(1200).name, 'solo')
  assert.equal(solo(1200).actors[0].id, 'blue')
})

test('agent poses preempt the ball and preserve the same participants', () => {
  const sample = createShow(() => .5, true)
  for (const instant of [10, 1200, 5800, 11200, 14800]) {
    const before = sample(instant)
    const focus = focusScene(before, 'waiting_approval', 400)
    assert.equal(focus.ball, undefined)
    assert.ok(focus.actors.length >= 1)
    assert.ok(focus.actors.every(a => a.pose === 'waiting_approval' && a.x >= 95 && a.x <= 205))
    assert.deepEqual(sample(instant), before)
  }
})
