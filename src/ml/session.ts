import type { Point, Source } from '../input/stroke'
import { RUNES, type Rune } from '../runes'
import { evaluate, fit, predict, type Example, type Model } from './classifier'
import { featurize } from './features'

export type Round = 'train' | 'test'
export const QUOTAS: Record<Round, number> = { train: 5, test: 2 }

export type CastResult =
  | { kind: 'untrained' | 'stale' | 'invalid' | 'rejected' }
  | { kind: 'accepted'; label: Rune; score: number }

export class LabSession {
  #examples: Record<Round, Example[]> = { train: [], test: [] }
  #model: Model | null = null
  #stale = false

  get trainExamples(): readonly Example[] { return this.#examples.train }
  get testExamples(): readonly Example[] { return this.#examples.test }
  get modelState() {
    if (this.#stale) return 'stale'
    return this.#model ? 'ready' : 'untrained'
  }

  count(round: Round, label: Rune) {
    return this.#examples[round].filter((example) => example.label === label).length
  }

  ready(round: Round) {
    return RUNES.every(({ id }) => this.count(round, id) >= QUOTAS[round])
  }

  add(round: Round, label: Rune, trace: readonly Point[], source: Source) {
    if (round === 'test' && this.modelState !== 'ready') return 'unavailable'
    if (this.count(round, label) >= QUOTAS[round]) return 'full'
    const features = featurize(trace)
    if (!features) return 'invalid'
    this.#examples[round].push({ label, features, source })
    if (round === 'train' && this.#model) this.#stale = true
    return 'saved'
  }

  undo(round: Round) {
    const removed = this.#examples[round].pop()
    if (removed && round === 'train' && this.#model) this.#stale = true
    return removed
  }

  train() {
    if (!this.ready('train')) return null
    this.#model = fit(this.trainExamples)
    this.#stale = false
    this.#examples.test = []
    return this.#model
  }

  evaluate() {
    if (!this.#model || this.#stale || !this.ready('test')) return null
    return {
      ...evaluate(this.#model, this.testExamples),
      trainTotal: this.trainExamples.length,
      trainInputs: [...new Set(this.trainExamples.map(({ source }) => source))],
      testInputs: [...new Set(this.testExamples.map(({ source }) => source))],
    }
  }

  cast(trace: readonly Point[]): CastResult {
    if (!this.#model) return { kind: 'untrained' }
    if (this.#stale) return { kind: 'stale' }
    const features = featurize(trace)
    if (!features) return { kind: 'invalid' }
    const result = predict(this.#model, features)
    return result.accepted ? { kind: 'accepted', label: result.label, score: result.score } : { kind: 'rejected' }
  }

  reset() {
    this.#examples = { train: [], test: [] }
    this.#model = null
    this.#stale = false
  }
}
