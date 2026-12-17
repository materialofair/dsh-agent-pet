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
    // Each visit plays two games. Cover two full playlists at the longest visit duration.
    const keys = Object.keys(games)
    const visitMs = 27000 + 2 * playtime.choices.story.ms
    for (let t = 0; t < keys.length * visitMs; t += 200) {
      const { name, round } = sample(t)
      if (Object.hasOwn(games, name) && last !== name) order.push(name)
      if (round === 0) assert.notEqual(name, 'poop')
      last = name
    }
    assert.deepEqual(order.slice(0, 6), ['highFive', 'flutter', 'rally', 'encore', 'snuggle', 'fireworks'])
    assert.ok(order.length >= 2 * keys.length)
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(order.slice(i * keys.length, (i + 1) * keys.length).sort(), keys.sort())
    }
  }
})

test('every interaction has the intended dogs within reach and yields to agent state without props', () => {
  for (const [name, { ms }] of Object.entries(games)) {
    for (let t = 0; t <= ms; t += 33) {
      const scene = interaction(name, t)
      const cast = games[name].guest
      assert.equal(scene.actors.map(a => a.id).join(), !cast || cast === 'both' ? 'blue,yellow' : cast)
      for (const dog of scene.actors) {
        assert.ok(dog.x >= 58 && dog.x <= 242)
        assert.ok(dog.hx > 50 && dog.hx < 250 && dog.hy > 50 && dog.hy < 110)
        assert.ok(dog.jaw.x > 0 && dog.jaw.x < 300 && dog.jaw.y > 0 && dog.jaw.y < 148)
        assert.ok(dog.paws.every(value => value >= 0 && value <= 1))
        assert.ok(Number.isInteger(dog.face) && dog.face >= 0 && dog.face < 9)
      }
      const focused = focusScene(scene, 'thinking', 80)
      assert.equal(focused.name, 'thinking')
      assert.equal(focused.actors.length, scene.actors.length)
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

test('the Christmas present opens before the tree rises, then both dogs celebrate with the star', () => {
  const moment = p => interaction('christmas', p * games.christmas.ms)
  const closed = moment(.22)
  assert.equal(closed.gift.open, 0)
  assert.ok(closed.actors.every(d => d.christmas === 1 && d.paws[1] > .5))
  const tree = moment(.59)
  assert.equal(tree.gift.open, 1)
  assert.equal(tree.gift.tree, 1)
  assert.equal(tree.gift.lights, 0)
  assert.ok(tree.gift.star > 0 && tree.gift.star < 1)
  const lit = moment(.76)
  assert.equal(lit.gift.star, 1)
  assert.equal(lit.gift.lights, 1)
  assert.ok(lit.actors.every(d => d.lift > 0 && d.face === 1))
  assert.equal(moment(1).active, 0)
})

test('tap and completion get short celebrations while work, approval and naps clear effects', () => {
  for (const name of ['fireworks', 'christmas', 'meteor', 'snow', 'magic', 'party', 'spring']) {
    const scene = interaction(name, 2700)
    for (const pose of ['greeting', 'done']) {
      assert.equal(focusScene(scene, pose, 500).celebration, 500)
      assert.equal(focusScene(scene, pose, 1830).celebration, undefined)
    }
    for (const pose of ['thinking', 'running_tool', 'waiting_approval', 'error', 'resting']) {
      const focused = focusScene(scene, pose, 400)
      for (const prop of ['sky', 'gift', 'star', 'snowman', 'spell', 'celebration', 'effects']) {
        assert.equal(focused[prop], undefined)
      }
      assert.ok(focused.actors.every(d => !d.christmas && !d.wand && !d.party))
    }
    assert.deepEqual(scene, interaction(name, 2700))
  }
})

test('dogs take turns casting spells and the star lands in the middle', () => {
  const [left, right] = [.25, .75].map(p => interaction('magic', p * games.magic.ms))
  assert.ok(left.actors[0].wand && left.actors[1].scale < .7)
  assert.ok(right.actors[1].wand && right.actors[0].scale < .7)
  const { star, actors } = interaction('meteor', games.meteor.ms * .82)
  assert.equal(star.x, 150)
  assert.ok(actors.every(d => d.paws[1] === 1 && Math.abs(d.x + d.dir * d.reach - star.x) <= 14))
})

test('trot, approval and greeting read all 24 frames per dog with a six-frame fallback', () => {
  const samples = []
  const ctx = {
    setTransform() {}, clearRect() {}, save() {}, translate() {}, scale() {},
    beginPath() {}, ellipse() {}, fill() {}, restore() {},
    drawImage(image, x, y, w, h) { samples.push([image, x, y, w, h]) },
  }
  const canvas = { width: 300, height: 148, getContext: () => ctx }
  const motion = { width: 2688 }
  const poses = [['running_tool', 86, 2], ['waiting_approval', 330, 3], ['greeting', 180, 7]]
  for (const [i, id] of ['blue', 'yellow'].entries()) {
    for (const [j, [pose, ms, row]] of poses.entries()) {
      for (let k = 0; k <= 24; k++) {
        const scene = { name: pose, actors: [{ id, pose, clock: k * ms / 4, lift: 0, x: 150 }] }
        playtime.drawShow(canvas, { motion }, scene)
        const y = 6 * i + 2 * j + Math.floor((k % 24) / 12)
        assert.deepEqual(samples.pop(), [motion, k % 12 * 224, y * 224, 224, 224])
        playtime.drawShow(canvas, { [id]: id }, scene)
        assert.deepEqual(samples.pop(), [id, Math.floor(k / 4) % 6 * 256, row * 256, 256, 256])
      }
    }
  }
})

test('the complete story gives each dog nine seconds alone before they join for the finale', () => {
  assert.equal(playtime.choices.story.ms, 24000)
  const chapters = ['highFive', 'flutter', 'rally', 'encore', 'snuggle']
  assert.deepEqual(Object.keys(games).filter(key => games[key].guest), chapters)
  for (let t = 0; t < 24000; t += 25) {
    const scene = interaction('story', t)
    const index = [5000, 9000, 14000, 18000, 24000].findIndex(end => t < end)
    assert.equal(scene.name, chapters[index])
    assert.equal(scene.actors.map(a => a.id).join(), t < 9000 ? 'yellow' : t < 18000 ? 'blue' : 'blue,yellow')
    assert.equal(scene.guest.x, t < 18000 ? 92 : 150)
    if (t < 18000) assert.ok(scene.actors[0].x - scene.guest.x > 97)
  }
})

test('a tap produces a heart, while agent states hide the guest and keep the active dogs', () => {
  for (const [name, { ms, guest }] of Object.entries(games)) {
    const scene = interaction(name, ms / 2)
    assert.equal(Boolean(scene.guest), Boolean(guest))
    if (!guest) continue
    for (const pose of ['greeting', 'thinking', 'waiting_approval', 'resting', 'running_tool']) {
      const focus = focusScene(scene, pose, 130)
      assert.equal(focus.guest, undefined)
      assert.equal(focus.actors.length, scene.actors.length)
    }
    const wink = playtime.wink(scene, 120)
    assert.ok(wink.guest.wink)
    assert.equal(wink.effects.at(-1).kind, 'heart')
    assert.equal(playtime.wink(scene, 850), scene)
    assert.deepEqual(scene, interaction(name, ms / 2))
  }
})

test('each dog reaches the hand or toy at the right moment', () => {
  function tip(dog) {
    assert.equal(dog.paws[1], 1)
    return { x: dog.x + dog.dir * dog.reach * dog.scale, y: 135 - dog.lift - 46 * dog.scale }
  }
  for (const at of [.35, .614]) {
    const scene = interaction('highFive', at * games.highFive.ms)
    const { hand } = scene.guest, paw = tip(scene.actors[0])
    assert.equal(hand.kind, 'palm')
    assert.ok(Math.hypot(paw.x - hand.x, paw.y - hand.y) < 11)
  }
  const scene = interaction('rally', .48 * games.rally.ms)
  const paw = tip(scene.actors[0]), ball = scene.guest.ball
  assert.ok(Math.abs(ball.x - paw.x) < .01)
  assert.ok(paw.y > ball.y && paw.y - ball.y < 16)
  assert.equal(interaction('flutter', 2100).guest.butterfly.size, 1)
  assert.equal(interaction('encore', 1700).guest.light.size, 1)
})

test('both dogs reach opposite cheeks and stay there through the last frame', () => {
  for (const t of [21200, 23200, 23966, 23999, 24000]) {
    const { actors, guest } = interaction('story', t)
    assert.ok(guest.smile && guest.front)
    assert.ok(actors[0].jaw.x < guest.x && actors[1].jaw.x > guest.x)
    for (const { face, jaw, cheek } of actors) {
      assert.equal(face, 6)
      assert.ok(Math.hypot(jaw.x - cheek.x, jaw.y - cheek.y) < 1)
    }
  }
})
