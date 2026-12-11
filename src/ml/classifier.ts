import { RUNES, type Rune } from '../runes'
import type { Source } from '../input/stroke'
import { FEATURE_COUNT } from './features'

export interface Example {
  label: Rune
  features: Float32Array
  source: Source
}

export interface Model {
  weights: Float64Array
  biases: Float64Array
  initialLoss: number
  finalLoss: number
}

const EPOCHS = 200
const LEARNING_RATE = 0.1
const L2 = 0.001

function probabilities(model: Model, features: Float32Array) {
  const logits = RUNES.map((_, index) => {
    let value = model.biases[index]
    for (let j = 0; j < FEATURE_COUNT; j++) value += model.weights[index * FEATURE_COUNT + j] * features[j]
    return value
  })
  const max = Math.max(...logits)
  const exponents = logits.map((value) => Math.exp(value - max))
  const sum = exponents.reduce((total, value) => total + value, 0)
  return exponents.map((value) => value / sum)
}

export function fit(examples: readonly Example[]): Model {
  const indexed = examples.map(({ label, features }) => ({
    index: RUNES.findIndex(({ id }) => id === label), features,
  }))
  if (indexed.some(({ index, features }) => index < 0 ||
    features.length !== FEATURE_COUNT || !features.every(Number.isFinite)) ||
    !RUNES.every((_, index) => indexed.some((example) => example.index === index))) {
    throw new Error('Training requires finite features for all three runes.')
  }

  const model: Model = {
    weights: new Float64Array(RUNES.length * FEATURE_COUNT),
    biases: new Float64Array(RUNES.length),
    initialLoss: Math.log(RUNES.length),
    finalLoss: 0,
  }
  let seed = 42019
  const order = indexed.map((_, index) => index)
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const j = seed % (i + 1)
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    for (const row of order) {
      const { features, index: target } = indexed[row]
      probabilities(model, features).forEach((score, index) => {
        const error = score - Number(index === target)
        model.biases[index] -= LEARNING_RATE * error
        for (let j = 0; j < FEATURE_COUNT; j++) {
          const offset = index * FEATURE_COUNT + j
          model.weights[offset] -= LEARNING_RATE * (error * features[j] + L2 * model.weights[offset])
        }
      })
    }
  }
  model.finalLoss = -indexed.reduce((sum, { index, features }) =>
    sum + Math.log(probabilities(model, features)[index]), 0) / indexed.length
  return model
}

export function predict(model: Model, features: Float32Array) {
  const ordered = probabilities(model, features)
    .map((score, index) => ({ score, label: RUNES[index].id }))
    .sort((a, b) => b.score - a.score)
  const [{ label, score }, runnerUp] = ordered
  const margin = score - runnerUp.score
  return { label, score, margin, accepted: score >= 0.65 && margin >= 0.18 }
}

export function evaluate(model: Model, test: readonly Example[]) {
  const outcomes = [...RUNES.map(({ id }) => id), 'rejected'] as const
  const rows = RUNES.map(({ id }) => ({
    label: id,
    counts: Object.fromEntries(outcomes.map((outcome) => [outcome, 0])) as Record<(typeof outcomes)[number], number>,
  }))
  let correct = 0
  for (const example of test) {
    const prediction = predict(model, example.features)
    const outcome = prediction.accepted ? prediction.label : 'rejected'
    rows.find(({ label }) => label === example.label)!.counts[outcome]++
    if (outcome === example.label) correct++
  }
  return { total: test.length, correct, incorrect: test.length - correct, rows }
}
