// Original Canvas artwork. Three compatible sheets plus the parts atlas for interactive scenes.
// Local space: y=0 is the forehead, body space: y=238 is the contact line.
export function drawYorkieFrame(ctx, variant, row, frame, part) {
  const c = ctx
  const tau = 2 * Math.PI
  const ink = '#492924'
  const coffee = '#67372a'
  const cream = '#fff2d3'
  const cocoa = '#2c191c'
  const silk = '#ffd997'
  const honey = '#d98442'
  const coat = '#aa512b'
  const blush = '#ff9682'
  const fur = '#f1ad61'
  const both = [-1, 1]
  c.lineCap = c.lineJoin = 'round'

  function at(x, y, angle, fn, sx = 1, sy = sx) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(sx, sy)
    fn()
    c.restore()
  }
  function paint(shape, fill, stroke, w) {
    if (fill) { c.fillStyle = fill; c.fill(shape) }
    if (stroke) { c.lineWidth = w; c.strokeStyle = stroke; c.stroke(shape) }
  }
  function path(d, fill, stroke = null, width = 3.5) {
    paint(new Path2D(d), fill, stroke, width)
  }
  function line(d, stroke, w = 3) { path(d, null, stroke, w) }
  function oval(x, y, rx, ry, color, stroke, w = 3, a = 0) {
    const shape = new Path2D()
    shape.ellipse(x, y, rx, ry, a, 0, tau)
    paint(shape, color, stroke, w)
  }
  function grad(y1, y2, ...colors) {
    const g = c.createLinearGradient(0, y1, 0, y2)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  function star(x, y, s, color = '#ffd55d') {
    at(x, y, 0, () => path('M0 -11 Q1.6 -1.7 9 0 Q1 2 0 11 Q-2 2 -9 0 Q-1.4 -2 0 -11Z', color, '#9c5529', 1.7), s)
  }

  function dog(blue, f, pair) {
    const t = f / 6 * tau
    const sw = Math.sin(t), up = Math.cos(t)
    const phase = blue ? -1 : 1
    const sleep = row === 6, run = row === 2, think = row === 1
    const yay = row === 4, wait = row === 3, sad = row === 5, hi = row === 7
    const main = blue ? '#b86332' : '#d3803d'
    const light = blue ? '#efa85b' : '#ffc677'
    const shade = blue ? '#74351f' : '#934421'
    const trim = blue ? '#99c7f8' : '#fff2ae'
    const jacket = blue ? '#385584' : '#ffcd39'
    const seam = blue ? '#192c55' : '#c4771d'
    const jacketFill = (y1, y2) => grad(y1, y2, trim, jacket, jacket, seam)
    const lift = yay ? [0, -5, 13, 28, 22, 3][f] : 0
    const u = f / 6
    const ease = z => { const v = Math.max(0, Math.min(1, z)); return v * v * (3 - 2 * v) }
    const hold = (a, b, c, d) => ease((u - a) / (b - a)) - ease((u - c) / (d - c))
    // Look up first, then tilt once around the base of the neck and settle.
    const listen = wait ? (blue ? hold(.04, .34, .59, .94) : hold(.17, .49, .70, .99)) : 0
    const glance = wait ? (blue ? hold(.0, .15, .60, .91) : hold(.08, .25, .74, .95)) : 0
    const hello = hi ? hold(.0, .23, .74, 1) : 0
    const focus = part === 5 ? 4 : run ? 4 : think ? phase * 4 : wait ? -phase * 5 * glance : pair ? -phase * 2.4 : 0
    const look = think ? -3 : wait ? -4 * glance : 0
    const tilt = phase * (think ? -.13 - .05 * sw : wait ? -.195 * listen : sleep ? -.17 : sad ? -.09 :
      hi ? -.095 * hello : yay ? -.07 * sw : .035 * sw - .03)
    const blink = part === 4 || part === 6 || sleep || (row === 0 && f === (blue ? 1 : 4)) ||
      (wait && Math.abs(u - (blue ? .81 : .12)) < .035)
    const smiling = part === 1 || (yay && f >= 2 && f <= 4) || (hi && u > .38 && u < .57)
    const flap = (sad ? .34 : sleep ? .32 : run ? .22 + .11 * Math.sin(t * 2 - .4) : 0) +
      (wait ? -.07 * glance + .03 * sw : .055 * sw)
    const wave = hi ? hello * Math.sin(t * 2 - .3) : 0

    // Two pet-specific silhouettes. The dark vest has longer, wind-swept ear tips.
    function ear(sign) {
      at(49 * sign, -33, sign * (flap + (blue ? .1 : -.04) + .05 * sign * up), () => {
        const contour = blue
          ? 'M-31 -3 C-26 -24 -4 -49 36 -65 L34 -58 Q48 -63 51 -57 Q39 -54 42 -37 Q50 -19 46 -11 L50 -13 Q49 -2 41 5 L48 2 Q45 13 34 20 L39 21 Q22 35 2 29Z'
          : 'M-31 -4 Q-26 -42 -5 -57 Q9 -68 30 -56 L29 -62 Q47 -48 43 -27 L48 -33 Q53 -16 43 -5 L50 -10 Q49 1 37 10 L46 8 Q37 29 11 33Z'
        path(contour, grad(-60, 15, light, main, shade), ink, 4)
        path('M-17 -10 Q-10 -40 21 -49 Q40 -24 27 1 L32 -3 Q28 12 8 18Z',
          grad(-46, 10, '#532826', '#81392a', '#e38258'), coffee, 2.6)
        path('M-7 -21 Q1 -37 17 -39 Q30 -23 22 -7 L20 -17 Q12 -10 7 4 L3 -15Z', '#df8365')
        path('M-3 -6 Q10 -28 19 -29 Q13 -20 12 -12 L23 -17 Q19 -2 10 3Z', '#f9af84')
        path(blue ? 'M-20 -28 Q1 -49 30 -58 Q11 -46 1 -36 L6 -45Z' :
          'M-16 -33 Q-1 -65 24 -55 Q1 -54 -9 -31 L-8 -43Z', silk)
        path('M33 -34 Q42 -16 30 -3 Q40 -13 42 -22 L39 -9 Q37 2 24 8Z', '#f5ac51')
        line('M-13 -28 Q-5 -46 7 -50', cream, 2.4)
      }, sign, 1)
    }

    function eye(sign) {
      const y = blue ? 10 : 9
      at(sign * (blue ? 34 : 33), y, sad ? -.19 * sign : 0, () => {
        if (part === 2 || part === 7) {
          at(0, 0, 0, () => line('M11 -9 L-8 0 L11 8', cocoa, 5.2), sign, 1)
          return
        }
        if (blink || smiling) {
          line(smiling ? 'M-12 3 Q-1 -13 12 3' : 'M-12 0 Q0 12 12 0', cocoa, 5)
          if (sleep) line('M9 2 l5 1', cocoa, 3.2)
          return
        }
        const r = blue ? 13.9 : 13.1
        oval(0, 1, r + 2.2, r + 2.6, '#7a3f29')
        oval(0, 1, r + .6, r + .7, '#fff4dc')
        oval(focus * .49, 0, r - .15, r + .35, grad(-12, 15, '#241820', '#422023', '#aa5c2c'), '#28191a', 2.5)
        oval(focus * .75, look - 1, r - 2.6, r - 1.7, '#20181d')
        oval(-4.2 + focus * .63, -5.2 + look, 4.4, 4.2, '#fffefb')
        oval(5 + focus * .46, 4.8 + look, 1.9, 1.9, '#ffe7b5')
        line('M-5 11 Q-1 13 3 11', '#f8b869', 1.5)
        if (sad) line('M-10 -19 Q-3 -16 8 -22', coffee, 3.5)
      })
    }

    function clip() {
      at(0, -31, -.16, () => {
        const shape = 'M-15 -7 C-24 -19 -34 -5 -26 0 C-32 10 -21 16 -14 6 L14 6 C22 16 33 9 26 0 C34 -8 22 -18 15 -7Z'
        at(0, 3, 0, () => path(shape, '#712d24aa', '#733f32', 2.5))
        path(shape, grad(-10, 8, '#fff1dd', '#ffb5bc', '#ff91a3'), '#772f35', 2.6)
        line('M-14 -3 L14 -3', '#fff4f0', 2)
        for (const x of [-21, 21]) {
          oval(x, -4.6, 2.5, 2.5, '#ef4862')
          oval(x, 4, 2.5, 2.5, '#258b71')
        }
        line('M-12 0 H12', '#ac5853', 2.8)
      })
    }

    function head() {
      ear(-1); ear(1)
      path('M-73 -8 Q-80 -48 -38 -53 Q-18 -62 -5 -53 Q10 -65 32 -54 Q76 -51 76 -8 Q85 5 82 21 L78 15 Q86 31 75 44 L72 37 Q65 55 45 58 L49 51 Q28 64 12 61 L16 65 Q-3 68 -19 61 L-19 65 Q-43 60 -51 51 L-49 57 Q-68 52 -74 37 L-79 43 Q-86 29 -78 14 L-84 20 Q-86 5 -73 -8Z',
        grad(-50, 63, light, main, shade), ink, 4.2)
      for (const s of both) at(0, 0, 0, () => {
        path('M16 -15 C41 -37 73 -20 75 11 Q67 3 64 4 Q82 23 73 32 L69 23 Q62 47 40 51 L17 43Z', grad(-25, 49, shade, '#a75527', light))
        path('M41 4 Q58 -5 71 10 Q59 4 54 10 Q73 12 75 24 Q64 16 55 21 L32 22Z', main)
        path('M46 21 Q60 14 70 23 Q64 22 61 26 L69 27 Q63 42 41 44Z', '#e48e46')
        path('M39 31 Q55 20 65 26 Q53 25 50 32 L61 31 Q56 40 36 44Z', light)
        path('M0 -30 Q14 -10 29 10 Q15 8 16 16 L0 28Z', grad(-30, 21, shade, main, silk))
        path('M25 -11 Q44 -19 52 -5 Q43 -10 30 0Z', light)
        oval(50, 25, 10, 4.8, '#ff9573be', null, 0, -.14)
        line('M49 23 l-2 4 M55 23 l-2 3', '#ffcb97', 1.6)
      }, s, 1)
      // Cream beard, whiskers and chin.
      path('M-39 40 Q-28 63 -9 59 L-13 63 Q2 68 15 60 L13 64 Q33 59 40 40Z', grad(38, 64, '#edac61', '#fff0c7'))
      for (const s of both) eye(s)
      for (const s of both) at(0, 0, 0, () => {
        path('M0 14 Q11 7 21 22 Q40 32 53 28 L45 35 L58 35 Q52 43 39 45 L44 48 Q29 56 16 51 L19 54 Q7 54 0 49Z',
          grad(13, 53, silk, blue ? '#f1b669' : '#ffe3af', '#d6823f'))
        path('M9 19 Q19 19 28 28 L20 26 Q30 35 41 34 Q24 39 14 31 L20 39 L5 34Z', blue ? '#ffd697' : cream)
        path('M17 40 Q31 42 47 37 Q38 45 22 45Z', silk)
      }, s, 1)
      const tongue = part === undefined ? (blue || hi || yay) && !sleep && !sad && !think : part === 1 || (part === 0 && blue)
      if (tongue) {
        at(0, 39, -.06, () => {
          path('M-11 0 Q-1 4 11 0 L10 6 C10 18 -9 19 -10 6Z',
            grad(0, 14, '#d34459', '#ff8e91'), cocoa, 2.8)
          line('M0 2 V8', '#bb3f52', 1.9)
          line('M3 11 l2 -1', '#ffcfbe', 1.8)
        }, 1, (blue ? .84 : 1) + .13 * sw)
      }
      if (part === 3 || part === 8) {
        oval(0, 44, part === 3 ? 6 : 15, part === 3 ? 7 : 12, '#542329', cocoa, 2.5)
        if (part === 8) oval(0, 50, 9, 4.8, blush)
      } else line(sad ? 'M-11 45 Q0 36 11 45 M0 32 V40' :
        'M0 32 V38 M-15 38 Q-9 45 0 38 Q8 45 15 38', cocoa, 3.1)
      path('M-12 25 C-12 17 12 17 12 25 Q10 34 0 35 Q-11 33 -12 25Z', '#2b2023', '#24161a', 2.3)
      oval(-3, 23.5, 5.5, 2, '#807777', null, 0, -.16)
      oval(-6, 23, 1.9, 1.35, '#efe3d7')
      // A centre part with staggered locks. The tips follow the ears with a delay.
      for (const s of both) at(0, -3, .018 * sw, () => {
        path('M-3 -46 C11 -67 37 -64 54 -48 Q79 -43 84 -12 L78 -17 Q85 -2 77 10 Q70 -4 53 -8 L59 -2 Q35 -11 22 -5 L28 -10 Q11 -7 5 6 L0 -12Z',
          grad(-57, -1, light, main, honey, shade), '#743b23', 2.1)
        path('M3 -26 Q9 -61 43 -51 Q32 -52 21 -45 Q51 -55 69 -29 Q54 -40 38 -37 Q21 -36 9 -16 L15 -34Z',
          grad(-55, -15, silk, light, main))
        path('M16 -15 Q31 -36 57 -30 L48 -30 Q68 -26 75 -12 Q53 -28 33 -18 L41 -23Z', light)
        path('M10 -34 Q15 -50 28 -51 Q18 -46 15 -40 L22 -44Z', cream)
        path('M26 -33 Q45 -46 57 -37 Q46 -40 34 -33 L40 -39Z', '#ffdfa3')
        line('M54 -43 Q74 -35 77 -20', '#ffcc7b', 2.4)
      }, s, 1)
      path('M-9 -41 Q-7 -56 -19 -62 Q-6 -62 0 -55 Q4 -68 18 -66 Q9 -59 12 -48 Q5 -28 0 -16Z', grad(-65, -18, silk, main, shade))
      path('M-4 -46 Q-3 -57 5 -60 Q1 -55 3 -44 L0 -36Z', silk)
      if (!blue) clip()
      else {
        path('M-18 -53 Q-9 -67 13 -57 L9 -61 Q21 -60 24 -50 Q8 -54 3 -31 L1 -40 Q-8 -25 -2 -10 Q-24 -22 -18 -41 L-25 -32Z',
          grad(-60, -12, silk, light, main), '#994e28', 1.9)
        path('M-14 -38 Q-9 -57 12 -54 Q0 -53 -5 -42 L-6 -47Z', cream)
      }
    }
    function paw(pads = false) {
      path('M-18 0 Q-17 -14 -8 -13 Q1 -20 9 -13 Q20 -12 19 2 Q22 14 1 14 Q-20 15 -18 0Z',
        grad(-15, 15, light, silk, '#fff3cd'), ink, 3.4)
      if (pads) {
        for (const [x, y] of [[-10, -4], [0, -8], [10, -4]]) oval(x, y, 3.3, 3.9, '#a95541')
        path('M-9 6 Q-8 1 0 -1 Q10 0 9 7 Q7 11 1 9 Q-10 11 -9 6Z', '#bf6052')
      } else {
        line('M-6 12 Q-8 8 -6 5 M6 12 Q4 7 6 5', '#a66238', 2.6)
      }
    }

    function tail() {
      path('M-2 0 Q14 -6 15 -28 L20 -23 Q21 -43 48 -54 L45 -44 Q52 -47 53 -52 Q57 -38 53 -30 L60 -35 Q60 -11 34 -5 L39 -3 Q14 13 0 12Z',
        grad(-52, 8, light, main, shade), ink, 3.7)
      path('M23 -26 Q26 -37 43 -48 L40 -39 L49 -43 Q49 -28 34 -23 L38 -29Z', silk)
      path('M7 4 Q30 -2 40 -16 L32 -11 Q40 -12 52 -23 Q45 -11 30 -9 L32 -7Z', light)
    }
    // The forelegs stay inside the padded coat. Draw a tapered sleeve and
    // cuff in local coordinates so only the very end of each paw is visible.
    function mitten(x, y, tx, ty, angle, pads, size = .93) {
      const reach = Math.hypot(tx - x, ty - y)
      const h = Math.max(4, reach - 10)
      at(x, y, Math.atan2(x - tx, ty - y), () => {
        const edge = 'M-18 2 C-19 -19 20 -19 18 2 L16 ' + h + ' q-16 6 -32 0Z'
        path(edge, jacketFill(-9, h + 5), ink, 3.4)
        line('M-15 ' + (h - 4) + ' q15 5 30 0', seam, 8)
        line('M-15 ' + (h - 4) + ' q15 5 30 0', trim, 4.6)
      })
      at(tx, ty, angle, () => paw(pads), size)
    }

    function coatFront(m) {
      at(0, 186 + m, 0, () => {
        path('M-40 -37 C-59 -34 -63 0 -55 17 Q-50 42 0 40 Q53 43 56 15 C62 -13 53 -38 36 -39Z',
          jacketFill(-22, 48), ink, 4)
        line('M-52 11 Q-3 29 54 9 M0 -9 V37', seam, 3)
        line('M-49 22 Q0 46 50 22', trim, 3.6)
        for (const s of both) at(0, 0, 0, () => {
          line('M32 -5 Q50 0 46 19', seam, 11)
          line('M32 -5 Q49 0 46 19', trim, 6)
        }, s, 1)
        path('M-29 -27 L25 -25 Q32 -9 21 3 L22 -4 Q16 7 7 10 L10 4 L0 14 L-13 4 L-12 10 Q-23 6 -29 -10Z',
          grad(-15, 10, '#d99856', cream), '#a66635', 2.2)
        oval(0, 20, 6.2, 6.2, blue ? '#ffce5a' : '#f9ae16', blue ? ink : '#a85a21', 2)
        oval(-1, 18, 2.6, 1.6, '#fff5ba')
      })
    }

    // Side view looks to the right. Nose (99,20) and jaw (85,40) are
    // shared with the kiss, rope and rubber duck contact points.
    function profile() {
      at(-7, -3, -.21, () => ear(1), .75, .93)
      path('M-81 -21 Q-65 -66 -20 -60 Q-6 -72 12 -61 Q64 -65 74 -8 L80 5 L75 2 Q82 13 97 19 Q107 23 94 38 Q90 51 67 53 Q38 69 7 62 L16 69 Q-22 71 -46 52 L-44 61 Q-69 53 -80 33 L-84 42 Q-95 20 -83 5 L-91 12 Q-92 -9 -81 -21Z',
        grad(-57, 62, light, main, shade), ink, 4)
      path('M-77 -3 Q-45 -48 18 -38 L65 -13 L74 19 L33 47 Q-24 59 -71 28 L-62 26 L-80 18Z',
        grad(-31, 46, shade, main, light))
      path('M21 18 Q41 5 63 12 Q80 16 98 24 Q94 47 66 50 Q42 68 6 55 L11 51 Q-12 50 -39 34 L-21 37 Q-1 32 21 18Z',
        grad(8, 57, silk, cream, light))
      path('M-18 12 Q3 1 28 19 Q10 14 -1 25 L12 24 Q-2 42 -27 36 L-17 32 L-51 30Z', light)
      path('M-26 11 Q-35 -6 -13 -25 Q-23 0 -18 6 L-9 -2 Q-5 10 6 19Z', silk)
      at(4, 1, 0, () => eye(1))
      oval(18, 26, 14, 6.8, '#f18f72')
      line('M10 27 l3 -5 M18 28 l3 -5 M25 28 l3 -5', '#ffcc9e', 2)
      path('M88 12 Q94 8 105 14 Q111 20 100 28 Q92 32 87 22Z', '#2e2025', cocoa, 2.6)
      oval(96, 16, 4.8, 2.2, '#a08576')
      if (run) {
        path('M65 32 Q78 40 95 32 Q88 49 76 45 Q69 42 65 32Z', cocoa, ink, 2.4)
        at(83, 39, -.08, () => {
          path('M-8 0 Q0 -4 8 -1 L8 6 Q1 18 -7 7Z', blush, ink, 2.4)
          line('M0 1 V6', '#c04a54', 1.5)
        }, 1, 1 + .17 * up)
      } else if (part === 6) {
        path('M79 34 Q90 38 99 35 C109 31 113 42 102 45 Q84 50 79 34Z', '#ff8794', '#712735', 2.6)
        line('M87 39 L100 39', '#ca4359', 1.8)
      } else if (part === 7) {
        path('M65 31 Q78 38 93 32 L87 44 Q71 47 65 31Z', '#54211e', ink, 2.2)
        path('M73 34 L77 41 L81 35', cream)
      } else line('M63 32 Q72 43 91 33', cocoa, 3.1)
      line('M91 34 L95 26', cocoa, 2.6)
      ear(-1)
      path('M-51 -15 Q-41 -58 4 -58 L-6 -63 Q23 -69 44 -54 L43 -61 Q75 -51 79 -28 L77 -18 L82 -19 Q79 -7 70 0 Q64 -16 47 -15 L51 -9 Q23 -17 9 -5 L13 -13 Q-2 -9 -10 8 L-11 -5 Q-25 7 -44 13 L-34 4 L-50 7Z',
        grad(-58, 7, light, main, shade), ink, 3)
      path('M-29 -16 Q-27 -43 13 -53 L11 -49 Q45 -57 61 -39 Q25 -50 3 -27 L11 -40 Q-23 -21 -26 -3Z', silk)
      path('M21 -21 Q44 -45 70 -26 Q50 -32 36 -23 L44 -20Z', light)
      path('M-38 -23 Q-27 -42 -15 -43 Q-30 -32 -36 -9Z', cream)
      if (!blue) at(22, -3, -.12, clip, .9)
      else path('M8 -51 Q32 -75 48 -54 Q24 -61 22 -40 L18 -49 L10 -31Z', silk)
    }

    if (part !== undefined) {
      if (part === 9) {
        at(-65, -45, 0, paw, 2.6)
        at(56, -45, 0, () => paw(true), 2.6)
        at(-80, 90, 0, tail, 2.5, 1.5)
      } else if (part >= 5 && part <= 7) profile()
      else head()
      return
    }

    if (run) {
      // A diagonal trot. Paw centres move backwards during support, then
      // trace a short recovery arc. The hem masks the top of all four paws.
      const bob = 4.5 * Math.cos(2 * t - .43)
      const pitch = .037 * Math.sin(t + .25)
      const contactY = 225
      function toe(front, far) {
        const q = (u + (front !== far ? 0 : .5)) % 1
        const swing = Math.max(0, Math.sin(tau * (q - .5)))
        const x = (front ? 24 : -49) + (far ? 7 : -4) + (front ? 20 : 18) * Math.cos(q * tau)
        const y = contactY - (far ? 4 : 0) - swing * 14
        at(x, y, -.22 * swing + .06 * Math.cos(tau * q), () => {
          oval(0, -7, 16, 12, far ? seam : jacket, ink, 3)
          at(0, 0, 0, () => paw(false), .84, .77)
          if (far) oval(0, -1, 15, 11, '#74371944')
        })
      }
      at(-67, 174 + bob, .22 + .23 * Math.sin(t - .8), tail, -.77, .86)
      toe(true, true); toe(false, true)
      toe(false, false); toe(true, false)
      at(-16, 178 + bob, pitch, () => {
        path('M-65 6 Q-68 -23 -49 -31 C-23 -44 15 -40 40 -46 Q67 -39 66 -8 Q71 33 46 39 Q8 45 -46 38 Q-66 36 -65 6Z',
          jacketFill(-38, 46), ink, 4)
        line('M-38 -34 Q-52 3 -36 39 M-3 -37 Q-11 1 -1 40 M30 -34 Q15 -12 30 39', seam, 2.7)
        line('M-60 21 Q-8 37 55 24 M-56 -14 Q-44 -30 -19 -30', trim, 4)
        star(-21, -1, 1, blue ? '#ffcf61' : '#fff4b4')
        path('M27 21 Q15 -10 29 -18 Q52 -29 56 0 Q59 13 52 25 Q39 30 27 21Z',
          jacketFill(-23, 32), seam, 2.6)
        line('M26 19 Q40 25 53 20', trim, 5)
      })
      // The face leads the stride. Ears and tail follow a fraction later.
      at(32 + 2 * sw, 125 + .7 * bob, -.045 + .04 * Math.sin(2 * t - 1.2), profile, .81, .84)
      for (const [x, y, dx] of [[-102, 211, 12], [-114, 199, 24], [-116, 225, 20]]) {
        line('M' + x + ' ' + y + ' h' + (dx + sw * 5), blue ? '#749acb' : '#df9a2a', 3.4)
      }
      return
    }

    if (sleep) {
      // Chin on paws, curled up, chest breathing behind the head.
      at(56, 193 - up * 2, .58 + .04 * sw, tail, .74)
      oval(35, 186 - 2 * up, 68, 42 + up * 2, jacketFill(136, 236), ink, 4)
      line('M45 147 Q67 178 58 208 M67 150 Q85 174 78 197', seam, 3.8)
      line('M73 158 Q95 177 87 193', trim, 5)
      at(48, 217, .06, () => paw(false), 1.1)
      at(-17, 171 - 2 * up, -.18, head, .81)
      at(-54, 226, -.07, paw)
      at(1, 225, .11, paw)
      at(30, 219, .65, tail, 1.03, .85)
      for (const [x, y, size] of [[53, 103, 1], [76, 70, 1.46]]) {
        at(x + sw * 3, y - up * 4, -.10, () => {
          line('M-7 -8 H7 L-7 8 H8', '#4d3a44', 6)
          line('M-7 -8 H7 L-7 8 H8', '#fff8dd', 2.8)
        }, size)
      }
      return
    }

    const body = (sad ? 6 : 0) - lift + (wait ? -1.5 * glance : 2 * up)
    const headY = 124 + body + (sad ? 10 + 4 * up : think ? -4 : 0) + (blue ? 4 : 0) - 3 * glance
    const feet = Math.min(225, 225 - lift)
    const air = yay && lift > 2
    at(42, 200 + body, -.15 + (wait ? .16 : .34) * sw, tail, .92)
    for (const s of both) {
      const x = s * (air ? 34 : 42)
      oval(x, 209 + body, 19, 18, jacketFill(185, 228), ink, 4)
      at(x, feet - 3, s * .14, () => paw(false), .8)
    }
    coatFront(body)
    const front = []
    for (const s of both) {
      if (hi && s === phase) {
        const x = s * (22 + 39 * hello + 7 * wave)
        const y = feet - 57 * hello + 4 * wave
        front.push(() => mitten(s * 31, 195 + body, x, y, s * (.14 + .28 * wave), hello > .54))
      } else if (think && s === -phase) {
        front.push(() => mitten(s * 30, 201 + body, s * (17 + 3 * sw), 181 - up * 3, s * .19, false))
      } else if (air) {
        front.push(() => mitten(s * 31, 193 + body, s * 56, 166 + body, s * .22, true))
      } else {
        mitten(s * 23, 194 + body, s * 21, feet, s * .04, false, .88)
      }
    }
    const scale = (blue ? .945 : 1) * (air ? .88 : 1)
    const pivot = wait ? 46 * Math.sin(tilt) : think ? -phase * 5 : 0
    at(pivot, headY, tilt, head, scale)
    front.forEach(fn => fn())
    if (yay || hi) {
      star(-94, 89 + body + 5 * up, .9 + .18 * sw)
      star(96, 116 + body - 5 * sw, 1.1 - .15 * up)
      if (yay) star(-80, 64 + body, .56)
    }
    if (sad) at(78, 119 + body - sw * 7, .28, () => path(
      'M0 -15 C-1 -10 -11 -2 -11 6 C-11 19 11 18 11 6 Q11 -1 0 -15Z',
      grad(-10, 15, '#ecfdff', '#75c9fe'), '#3e5975', 3))
  }

  if (part !== undefined) {
    at(128, 128, 0, () => dog(variant === 'blue', 0, false))
  } else if (variant === 'duo') {
    // In the photograph the yellow coat sits behind the smaller blue coat.
    // Stagger the gestures so their blinks and landings do not synchronize.
    const side = row === 2 ? 89 : row === 6 ? 88 : 79
    const scale = row === 2 || row === 6 ? .74 : .85
    const dy = 240 * (.89 - scale)
    at(192 + side, 5 + dy, 0, () => dog(false, frame, true), scale)
    at(192 - side, 29 + dy, 0, () => dog(true, row === 3 ? frame : (frame + 5) % 6, true), scale)
  } else {
    at(128, 12, 0, () => dog(variant === 'blue', frame, false), .95)
  }
}
