import { glyph, line, randomFrom, rect } from './pixels'

export const WIDTH = 432
export const HEIGHT = 232
type Context = CanvasRenderingContext2D

function disk(ctx: Context, color: string, x: number, y: number, radius: number) {
  for (let dy = -radius; dy <= radius; dy++) {
    const dx = Math.floor(Math.sqrt(radius * radius - dy * dy))
    rect(ctx, color, x - dx, y + dy, dx * 2 + 1, 1)
  }
}

function silhouette(ctx: Context, color: string, ridge: number[][], bottom: number, step = 2) {
  for (let i = 1; i < ridge.length; i++) {
    const [x0, y0] = ridge[i - 1]
    const [x1, y1] = ridge[i]
    for (let x = x0; x < x1; x += step) {
      const y = Math.round((y0 + (y1 - y0) * (x - x0) / (x1 - x0)) / step) * step
      rect(ctx, color, x, y, Math.min(step, x1 - x), bottom - y)
    }
  }
}

export function star(ctx: Context, x: number, y: number, color: string, arm = 2) {
  rect(ctx, color, x - arm, y, arm * 2 + 1, 1)
  rect(ctx, color, x, y - arm, 1, arm * 2 + 1)
}

function sky(ctx: Context) {
  const skyColors = ['#24273d', '#282d46', '#30354e', '#3a3c56', '#47415d', '#564764',
    '#665070', '#795875', '#8e637c', '#9a6f7e', '#a87881', '#ba8586']
  skyColors.forEach((color, index) => rect(ctx, color, 0, index * 12, WIDTH, 12))
  const rng = randomFrom(52)
  for (let i = 0; i < 160; i++) {
    const x = rng() * WIDTH
    const y = rng() * 122
    rect(ctx, ['#535973', '#76768b', '#ba9eab', '#d9c9af'][i % 4], x, y, i % 11 === 0 ? 2 : 1, 1)
  }
  for (const [x, y] of [[112, 51], [181, 36], [367, 73], [85, 82], [278, 50], [319, 84]]) {
    star(ctx, x, y, '#e6c3aa', 2)
  }
  ctx.globalAlpha = 0.46
  glyph(ctx, 'rain', '#cdb6bb', 80, 58)
  glyph(ctx, 'fireflies', '#cdb6bb', 348, 45)
  ctx.globalAlpha = 1
  disk(ctx, '#5c5068', 216, 67, 33)
  disk(ctx, '#97758a', 216, 67, 27)
  disk(ctx, '#d4a89d', 216, 65, 21)
  disk(ctx, '#f1d8ae', 216, 63, 18)
  for (const [x, y, width] of [[208, 51, 5], [222, 59, 7], [212, 72, 8], [200, 63, 6], [219, 48, 3]]) {
    rect(ctx, '#e5bc9e', x, y, width, 2)
    rect(ctx, '#e5bc9e', x + 2, y + 2, width - 2, 1)
  }
  for (const [x, y, width] of [[139, 81, 37], [198, 82, 56], [242, 90, 29], [46, 91, 37], [306, 83, 32]]) {
    rect(ctx, '#a07486', x, y, width, 2)
    rect(ctx, '#a07486', x + 7, y + 2, width - 12, 2)
  }

  silhouette(ctx, '#6c536e', [[0, 123], [42, 98], [70, 100], [115, 77], [171, 119], [223, 120], [281, 87], [298, 95], [315, 90], [384, 110], [432, 85]], 145)
  silhouette(ctx, '#514059', [[0, 113], [31, 114], [64, 92], [127, 118], [170, 116], [198, 96], [225, 116], [265, 124], [329, 108], [353, 92], [385, 109], [407, 103], [432, 112]], 146)
  silhouette(ctx, '#37394f', [[0, 124], [28, 119], [65, 127], [114, 119], [159, 128], [202, 115], [227, 120], [269, 117], [301, 128], [345, 120], [375, 124], [432, 112]], 150)
  for (let i = 0; i < 38; i++) {
    const x = rng() * WIDTH
    const y = 124 + rng() * 14
    rect(ctx, i % 4 === 0 ? '#e1a274' : '#826577', x, y, 1, 1)
  }
}

function framework(ctx: Context) {
  const ribs = [[-4, 79], [35, 46], [78, 27], [134, 12], [190, 6], [242, 6], [298, 12], [354, 27], [397, 46], [436, 79]]
  for (let i = 1; i < ribs.length; i++) {
    const [a, b] = [ribs[i - 1], ribs[i]]
    line(ctx, '#14272c', a[0], a[1], b[0], b[1], 7)
    line(ctx, '#405756', a[0], a[1] - 2, b[0], b[1] - 2, 2)
    line(ctx, '#2f4647', a[0], a[1] + 1, b[0], b[1] + 1, 2)
  }
  for (const [x, top, width] of [[31, 46, 6], [76, 28, 4], [133, 14, 4], [215, 7, 4], [296, 14, 4], [352, 29, 4], [395, 47, 6]]) {
    rect(ctx, '#22363b', x, top, width, 151 - top)
    rect(ctx, '#46615e', x, top, 1, 151 - top)
    rect(ctx, '#6d776a', x, 105, 2, 2)
  }
  rect(ctx, '#263e44', 0, 101, WIDTH, 4)
  rect(ctx, '#5e6865', 0, 101, WIDTH, 1)
  rect(ctx, '#4b5155', 0, 133, WIDTH, 5)
  rect(ctx, '#182d32', 0, 137, WIDTH, 8)
  rect(ctx, '#66816f', 0, 138, WIDTH, 1)
}

function pot(ctx: Context, x: number, y: number, tint = 0) {
  const shades = tint === 0 ? ['#966966', '#714e54', '#bf8570'] : ['#6d8474', '#4c645f', '#8fa38a']
  rect(ctx, '#15292a', x - 8, y + 4, 18, 3)
  rect(ctx, shades[1], x - 5, y - 4, 11, 9)
  rect(ctx, shades[0], x - 5, y - 4, 7, 9)
  rect(ctx, shades[2], x - 6, y - 5, 13, 2)
  rect(ctx, '#151f25', x - 4, y - 6, 9, 1)
}

function leaves(ctx: Context, x: number, y: number, rng: () => number, count: number, height: number, light: boolean) {
  const colors = light ? ['#3e6b5b', '#537f60', '#709674', '#a2a978', '#92ab87'] : ['#193d38', '#234945', '#38594c', '#496650']
  for (let i = 0; i < count; i++) {
    const dx = Math.round((rng() - 0.5) * height * 1.1)
    const rise = Math.round(height * (0.32 + rng() * 0.68))
    const c = colors[i % colors.length]
    line(ctx, colors[0], x, y, x + dx, y - rise, 1)
    rect(ctx, c, x + dx - 2, y - rise, 6 + rng() * 4, 3)
    rect(ctx, c, x + dx, y - rise - 2, 3 + rng() * 3, 7)
    if (light && i % 3 === 0) rect(ctx, '#b5bd91', x + dx + 2, y - rise, 2, 1)
  }
}

function lantern(ctx: Context, x: number, y: number, top: number) {
  ctx.globalAlpha = 0.14
  disk(ctx, '#f7b685', x, y + 7, 19)
  disk(ctx, '#f7b685', x, y + 7, 13)
  ctx.globalAlpha = 1
  rect(ctx, '#44383a', x, top, 1, y - top)
  rect(ctx, '#282d32', x - 5, y, 11, 3)
  rect(ctx, '#573e40', x - 5, y + 3, 11, 10)
  rect(ctx, '#eaab70', x - 3, y + 3, 7, 8)
  rect(ctx, '#ffe2a6', x - 1, y + 4, 3, 6)
  rect(ctx, '#715951', x - 6, y + 12, 13, 2)
}

function bed(ctx: Context, x: number, y: number, length: number, seed: number) {
  const rng = randomFrom(seed)
  rect(ctx, '#172b2b', x + 2, y + 12, length, 12)
  for (let i = 0; i < 8; i++) {
    rect(ctx, '#705d56', x + i, y + i, length, 1)
    rect(ctx, '#34333b', x + 3 + i, y + 2 + i, length - 6, 1)
  }
  rect(ctx, '#9b7965', x + 7, y + 8, length, 2)
  rect(ctx, '#5c5151', x + 7, y + 10, length, 7)
  rect(ctx, '#4b484d', x + 7, y + 14, length, 4)
  rect(ctx, '#ac8771', x + 7, y + 10, 2, 6)
  rect(ctx, '#2b3437', x + length + 4, y + 11, 2, 6)
  for (let i = 8; i < length; i += 9) {
    const stem = x + i + 4
    const top = y + 6
    leaves(ctx, stem, top, rng, 4, 4 + rng() * 10, true)
    rect(ctx, ['#eca183', '#c8a3bd', '#e0c387', '#b8cba3'][i % 4], stem, top - 4 - rng() * 5, 2, 2)
  }
}

export function drawGreenhouse(ctx: Context) {
  sky(ctx)
  framework(ctx)
  const rng = randomFrom(8181)
  rect(ctx, '#344a46', 0, 143, WIDTH, HEIGHT - 143)
  for (let y = 145; y < HEIGHT; y++) {
    const spread = 11 + (y - 145) * 1.19
    rect(ctx, y % 8 < 2 ? '#5c6565' : '#696e6b', 216 - spread, y, 2 * spread, 1)
    if (y % 8 === 1) rect(ctx, '#81907b', 216 - spread, y, 2 * spread, 1)
  }
  line(ctx, '#243f3b', 204, 145, 100, 232, 2)
  line(ctx, '#243f3b', 228, 145, 332, 232, 2)
  for (let i = 0; i < 580; i++) {
    const x = rng() * WIDTH
    const y = 145 + rng() * 87
    const onPath = Math.abs(x - 216) < 10 + (y - 145) * 1.15
    const color = onPath ? ['#788075', '#596664', '#5b6664'] : ['#3f574d', '#30433d', '#4c6053']
    rect(ctx, color[i % 3], x, y, i % 3 + 1, 1)
  }
  for (const [x, y, width, seed] of [[56, 148, 107, 6], [258, 148, 110, 8], [25, 174, 126, 33], [277, 174, 124, 27], [1, 206, 114, 16], [306, 206, 122, 54]]) {
    bed(ctx, x, y, width, seed)
  }
  for (const [x, y, height] of [[16, 156, 34], [47, 155, 23], [397, 152, 29], [414, 174, 37], [10, 198, 33], [121, 217, 22], [301, 216, 19], [421, 216, 48], [187, 153, 20], [243, 153, 19]]) {
    pot(ctx, x, y, x % 2)
    leaves(ctx, x, y - 6, rng, 12, height, true)
  }
  lantern(ctx, 96, 103, 27)
  lantern(ctx, 337, 103, 27)
  lantern(ctx, 36, 128, 55)
  lantern(ctx, 396, 128, 55)
  for (const [x, y] of [[9, 240], [27, 239], [418, 241], [430, 233], [1, 85], [431, 94], [9, 21], [419, 23]]) {
    leaves(ctx, x, y, rng, 26, 32, false)
  }
  for (const side of [-1, 1]) {
    const x = side < 0 ? 46 : WIDTH - 46
    for (let i = 0; i < 14; i++) {
      const px = x + i * 3 * side
      const y = 47 + Math.floor(i * 1.8)
      rect(ctx, '#213f39', px, y, 2, 9)
      rect(ctx, ['#375b4d', '#456855', '#476957'][i % 3], px - 2, y + 2, 5, 3)
    }
  }
  rect(ctx, '#233c39', 0, HEIGHT - 3, WIDTH, 3)
}
