import { expect, test } from 'vitest'
import { LabSession } from '../../src/ml/session'
import { RUNES, type Rune } from '../../src/runes'
import { strokeFor } from './fixtures'

// Each case represents a fresh, sparsely sampled and imperfect gesture.
const CASES = [
  { phase: 0.23, reverse: true, samples: 12, tilt: 0.13, skew: 0.90, trim: 0.06 },
  { phase: 0.48, reverse: false, samples: 17, tilt: -0.22, skew: 0.72, trim: 0.07 },
  { phase: 0.73, reverse: true, samples: 14, tilt: 0.18, skew: 1.18, trim: 0.08 },
  { phase: 0.39, reverse: true, samples: 11, tilt: -0.10, skew: 1.05, trim: 0.09 },
  { phase: 0.06, reverse: false, samples: 19, tilt: 0.24, skew: 1.25, trim: 0.08 },
  { phase: 0.56, reverse: true, samples: 16, tilt: -0.26, skew: 0.69, trim: 0.10 },
  { phase: 0.85, reverse: false, samples: 15, tilt: 0.03, skew: 0.82, trim: 0.12 },
  { phase: 0.32, reverse: false, samples: 11, tilt: -0.14, skew: 1.38, trim: 0.12 },
]

function gesture(rune: Rune, variant: number) {
  const { phase, reverse, samples, tilt, skew, trim } = CASES[variant]
  return Array.from({ length: samples }, (_, index) => {
    const t = (index / (samples - 1)) ** (variant % 2 ? 0.8 : 1.2)
    const progress = trim * 0.6 + (1 - trim) * (reverse ? 1 - t : t)
    let x: number
    let y: number
    if (rune === 'sprout') {
      const angle = 2 * Math.PI * (progress + phase)
      x = Math.sin(angle) * 0.26
      y = -Math.cos(angle) * 0.24 * skew
    } else {
      const knots = rune === 'rain'
        ? [[0, -0.19], [0.4 + 0.15 * phase, 0.20], [1, -0.16]]
        : [[0, -0.18], [0.25 + 0.13 * phase, 0.17], [0.63 + 0.1 * phase, -0.15], [1, 0.19]]
      const i = knots.findIndex(([time]) => time > progress)
      const [a, b] = [knots[i - 1], knots[i]]
      const blend = (progress - a[0]) / (b[0] - a[0])
      x = (progress - 0.5) * 0.58
      y = (a[1] * (1 - blend) + b[1] * blend) * skew
    }
    return {
      x: 0.5 + Math.cos(tilt) * x - Math.sin(tilt) * y + Math.sin(phase + index * 2.8) * 0.011,
      y: 0.5 + Math.sin(tilt) * x + Math.cos(tilt) * y + Math.cos(phase + index * 2.2) * 0.012,
    }
  })
}

test('recognizes camera-like variants after five labeled training strokes per rune', () => {
  const lab = new LabSession()
  for (const { id } of RUNES) {
    for (let i = 0; i < 5; i++) {
      const trace = strokeFor(id, i).filter((_, index) => index % 2 === 0)
      expect(lab.add('train', id, trace, 'camera')).toBe('saved')
    }
  }
  expect(lab.train()).not.toBeNull()

  const results = RUNES.map(({ id }) => {
    const outcomes = CASES.map((_, index) => {
      const result = lab.cast(gesture(id, index))
      return result.kind === 'accepted' ? result.label : result.kind
    })
    return { rune: id, correct: outcomes.filter((outcome) => outcome === id).length, outcomes }
  })
  console.info('Synthetic camera-like strokes', JSON.stringify(results))
  for (const { rune, outcomes } of results) expect(outcomes).toEqual(CASES.map(() => rune))
})
