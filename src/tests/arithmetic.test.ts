import { describe, expect, it } from 'vitest'
import { planQuestions } from '../engine/catalog.ts'
import { F } from '../engine/core.ts'
import { defaultStage } from '../engine/session.ts'
import type { QuantGame } from '../engine/questions.ts'

function sample(game: QuantGame, mode: 'practice' | 'timed') {
  const stage = defaultStage(game, mode)
  if (stage.kind !== 'quant') throw new Error('Expected a quantitative section')
  return planQuestions(game, 'sample-' + mode, stage.difficulty, stage.count, stage.families, stage.typed)
}

describe('quantitative question formats', () => {
  it('offers a single closest estimate across the probability and payout families', () => {
    for (const d of [1, 2, 3, 4, 5] as const) {
      const questions = planQuestions('beat-the-odds', 'estimates', d, 40, [], false)
      for (const q of questions) {
        if (q.kind !== 'choice') throw new Error('Expected a choice')
        expect(q.options).toHaveLength(5)
        const exact = F(q.check())
        const options = q.options.map(o => ({
          ...o, distance: F(o.label.replace('−', '-').replace('$', '')).sub(exact).abs(),
        })).sort((a, b) => a.distance.compare(b.distance))
        expect(options[0].key).toBe(q.truth)
        expect(options[0].distance.compare(options[1].distance)).toBeLessThan(0)
        if (!options[0].label.includes('$')) {
          expect(options.every(o => /^0\.\d{1,3}$/.test(o.label))).toBe(true)
        }
      }
    }
  })

  for (const mode of ['practice', 'timed'] as const) {
    it('uses short next-term sequences in ' + mode, () => {
      for (const q of sample('numberlogic', mode)) {
        if (q.kind !== 'choice' || q.visual?.type !== 'grid') throw new Error('Expected a sequence')
        expect(q.visual.cells.length).toBeGreaterThanOrEqual(6)
        expect(q.visual.cells.length).toBeLessThanOrEqual(8)
        expect(q.visual.cells.at(-1)).toBe('?')
        expect(q.options).toHaveLength(5)
        expect(q.truth).toBe(q.check())
      }
    })

    it('keeps Classic to one arithmetic operation and four choices in ' + mode, () => {
      for (const q of sample('classic-80-in-8', mode)) {
        if (q.kind !== 'choice') throw new Error('Expected a calculation')
        const [left, op, right] = q.prompt.split(' ')
        const a = F(left.replace('%', '')), b = F(right)
        const result = { '+': a.add(b), '−': a.sub(b), '×': a.mul(b), '÷': a.div(b), of: a.mul(b).div(100) }[op]
        expect(q.prompt.split(' ')).toHaveLength(3)
        expect(result?.equals(F(q.truth))).toBe(true)
        expect(q.options).toHaveLength(4)
        for (const o of q.options) expect(F(o.label).equals(F(o.key))).toBe(true)
      }
    })
  }
})
