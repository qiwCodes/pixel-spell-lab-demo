import type { Rune } from '../../src/runes'

export function strokeFor(rune: Rune, variation = 0) {
  const scale = 0.68 + (variation % 5) * 0.035
  return Array.from({ length: 33 }, (_, i) => {
    const progress = i / 32
    const nudge = Math.sin(i + variation) * 0.008
    if (rune === 'sprout') {
      const angle = progress * 2 * Math.PI + variation * 0.02
      return { x: 0.5 + Math.sin(angle) * 0.45 * scale + nudge, y: 0.5 - Math.cos(angle) * 0.45 * scale }
    }
    const anchors = rune === 'rain' ? [0.2, 0.8, 0.2] : [0.22, 0.78, 0.26, 0.8]
    const index = Math.min(Math.floor(progress * (anchors.length - 1)), anchors.length - 2)
    const blend = progress * (anchors.length - 1) - index
    const y = anchors[index] * (1 - blend) + anchors[index + 1] * blend
    return { x: 0.5 + (progress - 0.5) * scale, y: 0.5 + (y - 0.5) * scale + nudge }
  })
}
