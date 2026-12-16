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

const { games, interaction } = playtime

test('each playlist visits every new game before reshuffling, with no gag in the first round', () => {
  for (const random of [0, .4, .87, .999]) {
    const sample = createShow(() => random)
    const order = []
    let last
    for (let t = 0; t < 425000; t += 200) {
      const { name, round } = sample(t)
      if (Object.hasOwn(games, name) && last !== name) order.push(name)
      if (round === 0) assert.notEqual(name, 'poop')
      last = name
    }
    const keys = Object.keys(games)
    assert.ok(order.length >= 2 * keys.length)
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(order.slice(i * keys.length, (i + 1) * keys.length).sort(), keys.sort())
    }
  }
})

test('every interaction has two reachable dogs and yields to agent state without props', () => {
  for (const [name, { ms }] of Object.entries(games)) {
    for (let t = 0; t <= ms; t += 33) {
      const scene = interaction(name, t)
      assert.equal(scene.actors.map(a => a.id).join(), 'blue,yellow')
      for (const dog of scene.actors) {
        assert.ok(dog.x >= 58 && dog.x <= 242)
        assert.ok(dog.hx > 50 && dog.hx < 250 && dog.hy > 50 && dog.hy < 110)
        assert.ok(dog.jaw.x > 0 && dog.jaw.x < 300 && dog.jaw.y > 0 && dog.jaw.y < 148)
        assert.ok(dog.paws.every(value => value >= 0 && value <= 1))
        assert.ok(Number.isInteger(dog.face) && dog.face >= 0 && dog.face < 9)
      }
      const focused = focusScene(scene, 'thinking', 80)
      assert.equal(focused.name, 'thinking')
      assert.equal(focused.actors.length, 2)
      assert.ok(focused.actors.every(a => a.pose === 'thinking' && !a.milk && !a.bite))
      for (const key of ['duck', 'treat', 'cloud', 'effects', 'quilt']) assert.ok(!(key in focused))
    }
  }
})

test('only the yellow coat takes bites in the gag, both dogs drink from their bowls', () => {
  const sizes = new Set()
  let bites = 0, eating = false
  for (let t = 0; t < games.poop.ms; t += 16) {
    const { actors: [blue, yellow], treat } = interaction('poop', t)
    assert.equal(treat.eater, 'yellow')
    assert.equal(blue.bite, undefined)
    assert.notEqual(blue.face, 8)
    assert.ok(blue.x < treat.x - 80)
    if (yellow.face === 8) {
      assert.ok(blue.cover && blue.paws.every(v => v > .7))
      assert.ok(Math.abs(yellow.jaw.x - treat.x) < 1)
      if (!eating) bites++
    }
    eating = yellow.face === 8
    if (t >= 1000) sizes.add(Math.round(3 * treat.size))
  }
  assert.equal(bites, 3)
  assert.deepEqual([...sizes], [3, 2, 1, 0])
  assert.ok(interaction('milk', 2200).actors.every(dog => dog.milk.drink === 1))
  assert.ok(interaction('milk', 4000).actors.every(dog => dog.milk.moustache > .9))
})

test('both dogs meet at the kiss, grip opposite ends of the rope and fight over one duck', () => {
  const [a, b] = interaction('kiss', 1250).actors
  assert.equal(a.face, 6)
  assert.equal(b.face, 6)
  assert.ok(Math.abs(a.hx + 2 * 104 * .44 - b.hx) < 2)
  for (let t = 700; t < 4100; t += 33) {
    const [left, right] = interaction('tug', t).actors
    assert.ok(left.jaw.x < right.jaw.x - 45)
    assert.ok([left, right].every(d => [5, 7].includes(d.face)))
  }
  const { actors, duck } = interaction('duck', 3750)
  assert.ok(actors.every(dog => dog.paws[1] === 1 &&
    Math.abs(dog.x + dog.dir * dog.reach - duck.x) < 17))
})
