import { describe, expect, test } from 'vitest'
import { Stroke } from '../../src/input/stroke'
import { featurize } from '../../src/ml/features'
import { fit, predict } from '../../src/ml/classifier'
import { LabSession } from '../../src/ml/session'
import { RUNES } from '../../src/runes'
import { strokeFor } from './fixtures'

describe('stroke and features', () => {
  test('rejects short and invalid traces and samples 32 coordinate pairs', () => {
    const origin = { x: 0.4, y: 0.4 }
    expect(featurize([origin, origin, { x: NaN, y: 0 }])).toBeNull()
    expect(featurize([origin, { x: 0.405, y: 0.405 }])).toBeNull()
    const trace = strokeFor('rain')
    const features = featurize([trace[0], { x: Infinity, y: 0 }, ...trace])!
    expect(features).toHaveLength(64)
    expect(features.every(Number.isFinite)).toBe(true)
    expect(features).toEqual(featurize(trace))
    const transformed = featurize(trace.map(({ x, y }) => ({ x: x * 2 + 5, y: y * 2 - 7 })))!
    features.forEach((value, index) => expect(transformed[index]).toBeCloseTo(value, 5))
  })

  test('owns the stroke by source and emits at most one completion', () => {
    const stroke = new Stroke()
    const point = { x: 0.5, y: 0.5 }
    expect(stroke.begin('pointer', point)).toBe(true)
    expect(stroke.begin('camera', point)).toBe(false)
    expect(stroke.finish('camera')).toBeNull()
    expect(stroke.finish('pointer')).toEqual([point])
    expect(stroke.finish('pointer')).toBeNull()
    stroke.begin('camera', point)
    stroke.cancel()
    expect(stroke.finish('camera')).toBeNull()
  })
})

const examples = RUNES.flatMap(({ id }) => Array.from({ length: 5 }, (_, i) => ({
  label: id, features: featurize(strokeFor(id, i))!, source: 'pointer' as const,
})))

describe('optimizer and lab rounds', () => {
  test('learns weights from labels with deterministic loss reduction and rejects a tie', () => {
    const model = fit(examples)
    expect(model.finalLoss).toBeLessThan(model.initialLoss / 4)
    expect(model.weights.some((value) => value !== 0)).toBe(true)
    expect(model.weights).toEqual(fit(examples).weights)
    const relabeled = fit(examples.map((ex) => ({
      ...ex, label: ex.label === 'sprout' ? 'rain' : ex.label === 'rain' ? 'sprout' : 'fireflies',
    })))
    const circle = featurize(strokeFor('sprout', 6))!
    expect(predict(model, circle)).toMatchObject({ label: 'sprout', accepted: true })
    expect(predict(relabeled, circle).label).toBe('rain')
    expect(predict(model, new Float32Array(64)).accepted).toBe(false)
  })

  test('requires a trained current model and keeps fresh holdout data outside fit', () => {
    const lab = new LabSession()
    const circle = strokeFor('sprout')
    expect(lab.cast(circle).kind).toBe('untrained')
    expect(lab.add('test', 'sprout', circle, 'pointer')).toBe('unavailable')
    expect(lab.train()).toBeNull()
    for (const { id } of RUNES) {
      for (let i = 0; i < 5; i++) expect(lab.add('train', id, strokeFor(id, i), 'pointer')).toBe('saved')
      expect(lab.add('train', id, strokeFor(id, 6), 'pointer')).toBe('full')
    }
    const model = lab.train()!
    expect(lab.evaluate()).toBeNull()
    for (const { id } of RUNES) {
      for (let i = 7; i < 9; i++) expect(lab.add('test', id, strokeFor(id, i), 'pointer')).toBe('saved')
      expect(lab.cast(strokeFor(id, 9))).toMatchObject({ kind: 'accepted', label: id })
    }
    expect(lab.evaluate()).toMatchObject({ total: 6, correct: 6, incorrect: 0, trainInputs: ['pointer'], testInputs: ['pointer'] })
    expect(lab.train()!.weights).toEqual(model.weights)
    expect(lab.evaluate()).toBeNull()
    lab.undo('train')
    expect(lab.cast(circle).kind).toBe('stale')
    lab.reset()
    expect(lab.cast(circle).kind).toBe('untrained')
    expect(lab.trainExamples).toHaveLength(0)
    expect(lab.testExamples).toHaveLength(0)
  })
})
