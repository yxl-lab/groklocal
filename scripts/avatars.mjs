// Rebuild the local bot portraits with “node scripts/avatars.mjs”.
import { writeFileSync } from 'node:fs'

// Shell, shadow, trim, deep trim, light, expression
const palettes = [
  ['f8fcff', 'aab8d7', '757af1', '353b9e', '81ecff', 'bright'],
  ['9affe0', '38ad94', '1e9988', '115363', '99ffe4', 'glasses'],
  ['ffbb58', 'dc5f1a', 'f4732c', 'a9311a', 'ffce62', 'happy'],
  ['5daaff', '254cc4', '3574ee', '142c8b', '74eaff', 'focused'],
  ['ffb4d0', 'e35a86', 'ff77a6', 'a73570', 'ffb2db', 'cat'],
  ['c0a0ff', '8959e4', 'aa70f7', '5124a0', 'd6acff', 'wink'],
  ['505a77', '1a1f37', '434f69', '17182d', 'ffb854', 'spark'],
  ['ffde74', 'ec962b', 'ffb223', 'b95918', 'ffec80', 'sleepy']
]
const g = (id) => 'url(#' + id + ')'
const fill = (color) => (color.startsWith('$') ? g(color.slice(1)) : '#' + color)
const path = (d, color, opacity = 1) => `<path fill="${fill(color)}" d="${d}" opacity="${opacity}"/>`
const stroke = (d, color, width = 1, opacity = 1) =>
  `<path fill="none" d="${d}" stroke="${fill(color)}" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round"/>`
const ellipse = (x, y, rx, ry, color, opacity = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill(color)}" opacity="${opacity}"/>`
const rect = (x, y, w, h, r, color, opacity = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill(color)}" opacity="${opacity}"/>`
const both = (s) => s + `<g transform="translate(160 0) scale(-1 1)">${s}</g>`
const scale = (s, x, y = x) =>
  `<g transform="translate(80 85) scale(${x} ${y}) translate(-80 -85)">${s}</g>`
function paint(index) {
  const [shell, shadow, trim, deep, light, style] = palettes[index]
  let defs = ''
  function gradient(id, axis, ...colors) {
    const tag = axis ? 'radialGradient' : 'linearGradient'
    const props = axis ? `cx="${axis[0]}%" cy="${axis[1]}%" r="${axis[2]}%"` : 'x2="0" y2="1"'
    defs +=
      `<${tag} id="${id}" ${props}>` +
      colors
        .map(([at, c, o = 1]) => `<stop offset="${at}%" stop-color="#${c}" stop-opacity="${o}"/>`)
        .join('') +
      `</${tag}>`
  }
  gradient('shadow', [50, 50, 50], [0, deep, 0.28], [48, deep, 0.12], [100, deep, 0])
  gradient('glow', [50, 50, 50], [0, light, 0.65], [35, light, 0.25], [100, light, 0])
  gradient('shine', [50, 50, 50], [0, 'fff', 0.95], [75, 'fff', 0.24], [100, 'fff', 0])
  gradient(
    'shell',
    [37, 16, 87],
    [0, 'fff', style === 'spark' ? 0.55 : 1],
    [24, shell],
    [50, shell],
    [76, shadow],
    [89, shadow],
    [96, shell],
    [100, shadow]
  )
  gradient('pad', [33, 22, 82], [0, shell], [20, trim], [58, deep], [87, '24243a'], [99, trim])
  gradient('trim', [33, 14, 92], [0, 'fff'], [16, shell], [44, trim], [82, deep], [100, trim])
  gradient(
    'edge',
    null,
    [0, index === 0 ? 'd4def0' : 'ffffff', 0.96],
    [22, shell, 0.95],
    [54, shadow],
    [75, deep, 0.64],
    [100, shadow]
  )
  gradient('ear', null, [0, shell], [12, trim], [56, deep], [87, trim], [100, shell])
  gradient('dark', null, [0, '151b36'], [35, '20253e'], [78, shadow], [100, 'fff'])
  gradient(
    'glass',
    [54, 62, 69],
    [0, '101728'],
    [56, '0b1021'],
    [78, '151e34'],
    [90, '444d6e'],
    [99, '0e1020']
  )
  gradient('reflection', null, [0, 'ffffff', 0.3], [46, 'a5b5dc', 0.12], [100, 'aabaff', 0])
  gradient('eye', null, [0, 'fff'], [30, light], [74, light], [100, 'fff'])
  const helmet =
    'M80 27 C124 27 144 46 144 83 C144 126 123 139 80 139 C37 139 16 126 16 83 C16 46 36 27 80 27Z'
  const wide =
    'M80 26 C133 26 144 35 144 84 C144 126 130 139 80 139 C30 139 16 126 16 84 C16 35 27 26 80 26Z'
  const visor =
    'M80 46 C120 46 134 56 134 85 C134 114 118 123 80 123 C42 123 26 114 26 85 C26 56 40 46 80 46Z'
  const cap = ['focused', 'spark'].includes(style) ? wide : helmet
  let bg = ellipse(80, 150, 47, 6, '$shadow')
  const ball = (x, y, r) =>
    ellipse(x, y, r, r, '$trim') + ellipse(x - 2, y - 3, r * 0.52, r * 0.36, '$shine')
  const rod = (x, y, dx, dy) => {
    const base = 'M' + x + ' ' + y + ' L' + dx + ' ' + dy
    return stroke(base, deep, 5) + stroke(base, trim, 2.8) + ball(dx, dy, 8)
  }
  switch (style) {
    case 'bright':
      bg += rod(80, 32, 80, 14) + rect(70, 22, 20, 11, 5, '$pad')
      break
    case 'glasses':
      bg +=
        path('M80 34 Q50 32 51 8 Q80 7 81 31 Q85 11 106 12 Q107 32 80 34Z', '$trim') +
        stroke('M57 13 L81 32 L101 17', shell, 2, 0.75)
      break
    case 'happy':
      bg += path(
        'M64 35 Q63 26 54 16 Q64 12 75 20 Q72 13 71 7 Q85 7 90 19 Q94 14 107 13 Q99 21 99 36Z',
        '$trim'
      )
      break
    case 'focused':
      bg += both(path('M19 66 L10 20 Q9 14 15 16 L44 45Z', '$pad') + path('M18 28 L23 48 L31 42Z', light))
      break
    case 'cat':
      bg += both(
        path('M20 64 Q15 38 23 13 Q26 4 35 10 Q52 20 64 35Z', '$shell') +
          path('M28 47 Q23 34 30 17 Q40 21 50 35Z', '$ear')
      )
      break
    case 'wink':
      bg += both(rod(46, 42, 28, 19))
      break
    case 'spark':
      bg += both(rect(21, 15, 16, 42, 8, '$pad') + rect(24, 20, 4, 19, 2, light))
      break
    case 'sleepy':
      bg +=
        '<path fill="url(#trim)" fill-rule="evenodd" d="M50 22 a30 13 0 1 0 60 0 a30 13 0 1 0 -60 0 M59 22 a21 6 0 1 0 42 0 a21 6 0 1 0 -42 0"/>'
      break
  }
  bg += both(
    rect(6, 64, 32, 45, 14, '$pad') +
      rect(11, 57, 26, 58, 13, '$ear') +
      stroke('M18 60 Q11 63 12 82 L12 96', shell, 1.5, 0.78) +
      rect(7, 77, 2.6, 17, 1.3, light, 0.9)
  )
  let face =
    path(cap, '$edge') +
    scale(path(cap, '$shell'), 0.985, 0.98) +
    stroke('M33 44 Q46 30 76 30', 'fff', 2, 0.5) +
    stroke('M42 130 Q70 144 115 131', shell, 2, 0.3) +
    scale(path(visor, '$dark'), 1.055, 1.09) +
    scale(path(visor, '080f24'), 1.022, 1.045) +
    path(visor, '$glass') +
    path('M30 86 Q26 48 80 48 Q120 48 128 67 Q72 55 30 86Z', '$reflection') +
    stroke('M34 64 Q43 49 72 49', 'dadeff', 1.5, 0.5) +
    stroke('M72 121 Q119 125 129 103', shell, 1.5, 0.26)
  const eye = (x) =>
    rect(x - 8, 69, 16, 32, 8, light, 0.11) +
    rect(x - 6.7, 70, 13.4, 29.5, 6.7, '$eye') +
    ellipse(x - 1, 75, 5, 3.5, '$shine')
  const joy = 'M49 90 Q57 68 66 90'
  const smile = stroke('M74 98 Q80 105 86 98', light, 3.6)
  const blush = both(ellipse(44, 99, 6, 3, 'ff8d9d', 0.8))
  face += both(ellipse(58, 85, 24, 31, '$glow', 0.74))
  switch (style) {
    case 'bright':
      face += both(eye(58))
      break
    case 'glasses':
      face +=
        both(
          scale(eye(57), 1, 0.73) +
            ellipse(57, 84, 19.5, 20, light, 0.1) +
            stroke('M37 84 a20 20 0 1 1 40 0 a20 20 0 1 1 -40 0', light, 2, 0.94) +
            stroke('M39 77 Q41 68 51 66', 'fff', 1.5)
        ) + stroke('M77 82 Q80 80 83 82', light, 2.6)
      break
    case 'happy':
      face += both(stroke(joy, light, 8)) + blush + path('M70 95 L90 95 Q80 116 70 95Z', light)
      break
    case 'focused':
      face +=
        both(path('M49 74 Q48 67 55 70 L66 76 L66 92 A8.5 8.5 0 0 1 49 92Z', '$eye')) +
        path('M72 28 L88 28 L84 40 L76 40Z', deep, 0.6)
      break
    case 'cat':
      face +=
        both(scale(eye(58), 1, 0.85)) + blush + stroke('M70 97 Q75 105 80 98 Q85 105 90 97', light, 3.3)
      break
    case 'wink':
      face += eye(58) + stroke('M110 75 L95 85 L110 91', light, 7.5) + smile
      break
    case 'spark':
      face += both(path('M57 65 Q60 82 73 84 Q60 87 57 104 Q54 87 41 84 Q54 82 57 65Z', '$eye'))
      break
    case 'sleepy':
      face += both(stroke('M47 81 Q55 97 67 81', light, 7)) + blush + smile
      break
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs>${defs}</defs>${bg}${face}</svg>\n`
}

for (let i = 0; i < palettes.length; i++)
  writeFileSync(new URL(`../public/bots/${i}.svg`, import.meta.url), paint(i))
