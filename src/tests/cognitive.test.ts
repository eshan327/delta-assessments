import { describe, expect, it } from 'vitest'
import { range } from '../engine/core.ts'
import type { Difficulty } from '../engine/core.ts'
import { defaultStage, stageSchema } from '../engine/session.ts'
import { digitAnswer, makeRound, playZap, roundAt, solveBox, startZap, visibleDigit, zapDeadline, zapIds } from '../engine/zap.ts'
import type { Round, ZapGame } from '../engine/zap.ts'

function trial<T extends ZapGame>(game: T, index: number, difficulty: Difficulty = 3) {
  return makeRound(game, 'progression', index, difficulty, 120_000) as Extract<Round, { game: T }>
}

describe('cognitive training progression', () => {
  it('loads every timed preset and allows all rapid trials their full response window', () => {
    for (const game of zapIds) {
      const stage = stageSchema.parse(defaultStage(game, 'timed'))
      if (stage.kind !== 'zap') throw new Error('Expected a cognitive stage')
      const config = { game, seed: 'budget', difficulty: stage.difficulty, duration: stage.seconds * 1000, roundLimit: stage.rounds }
      let state = startZap(config)
      expect(roundAt(config, state).game).toBe(game)
      for (const i of range(stage.rounds ?? 0)) {
        const round = roundAt(config, state)
        const deadline = state.onset + zapDeadline(round)
        if (!Number.isFinite(deadline)) break
        expect(deadline).toBeLessThanOrEqual(config.duration)
        if (round.game === 'digit') {
          // Perfect recall maximizes exposure time by earning longer sequences.
          state = playZap(config, state, deadline - 2, { type: 'digit', value: digitAnswer(round) })
          state = playZap(config, state, deadline - 1, { type: 'submit-digit' })
        } else if ('answer' in round) {
          state = playZap(config, state, deadline - 1, { type: 'answer', index: round.answer })
        }
        expect(state.entries[i].state).toBe('correct')
      }
    }
  })

  it('starts with short three-tower routes and adds moves later', () => {
    for (const d of [2, 3] as const) {
      const first = trial('skyscrapers', 0, d)
      expect(first.board).toHaveLength(3)
      expect(first.optimal.length).toBeLessThanOrEqual(d)
      expect(trial('skyscrapers', 9, d).optimal.length).toBeGreaterThan(first.optimal.length)
    }
  })

  it('switches balloon stakes once and keys cached rounds to the chosen run length', () => {
    const config = { game: 'balloon', seed: 'cash', difficulty: 3, duration: 120_000, roundLimit: 5 } as const
    const state = { index: 3, span: 0 }
    expect(roundAt(config, state)).toMatchObject({ reward: 4, penalty: 2 })
    expect(roundAt({ ...config, roundLimit: 50 }, state)).toMatchObject({ reward: 2, penalty: 0 })
  })

  it('staggers grill lanes and allows at least 900ms to react at normal speed', () => {
    const { items } = trial('grill-master', 0)
    expect(items.filter(item => item.spawn < 6000).every(item => item.lane === 0)).toBe(true)
    expect(items.every(item => item.burnt - item.ready >= 900)).toBe(true)
    expect(new Set(items.map(item => item.lane)).size).toBe(3)
  })

  it('begins with a smaller space of figures and introduces the border later', () => {
    expect(trial('figure-it-out', 0, 2).domains).toEqual([3, 3])
    expect(trial('figure-it-out', 0).domains).toEqual([3, 3, 2])
    expect(trial('figure-it-out', 4).domains).toEqual([3, 3, 3, 3])
  })

  it('keeps normal Number Box targets small and all four tiles usable', () => {
    for (const i of range(20)) {
      const round = trial('number-box', i)
      expect(Math.max(...round.values)).toBeLessThanOrEqual(10)
      expect(Number(round.target)).toBeLessThanOrEqual(60)
      expect(solveBox(round.values, round.target)).toHaveLength(3)
    }
  })

  it('narrows the seven-character matching window over thirty rounds', () => {
    const rounds = range(30).map(i => trial('code-compare', i))
    expect(rounds[0].limit).toBe(5000)
    expect(rounds[29].limit).toBe(3000)
    expect(rounds.every((r, i) => r.reference.length === 7 && (!i || r.limit < rounds[i - 1].limit))).toBe(true)
  })

  it('flashes one digit per beat, grows after two successes and resets for each new rule', () => {
    const config = { game: 'digit', seed: 'span', difficulty: 3, duration: 120_000, roundLimit: 12 } as const
    let state = startZap(config)
    for (const i of range(12)) {
      const round = roundAt(config, state)
      if (round.game !== 'digit') throw new Error('Expected Digit')
      expect(round.rule).toBe(['forward', 'reverse', 'ascending'][Math.floor(i / 4)])
      expect(round.digits.length).toBe(i % 4 < 2 ? 4 : 5)
      expect(visibleDigit(round, 0)).toBe('')
      for (const j of range(round.digits.length)) {
        expect(visibleDigit(round, 800 + j * 800)).toBe(round.digits[j])
        expect(visibleDigit(round, 1350 + j * 800)).toBe('')
      }
      const time = state.onset + round.exposure
      const enter = { type: 'digit', value: digitAnswer(round) } as const
      expect(playZap(config, state, time - 1, enter)).toBe(state)
      state = playZap(config, state, time, enter)
      state = playZap(config, state, time + 100, { type: 'submit-digit' })
      expect(state.entries[i].state).toBe('correct')
    }
  })

  it('maps Yes to odd sums or matching arrows and varies shape side independently', () => {
    const positions = new Set<string>()
    for (const i of range(40)) {
      const r = trial('the-switch', i)
      expect(r.answer === 1).toBe(r.rule === 'sum' ? (r.a + r.b) % 2 === 1 : r.arrows[0] === r.arrows[1])
      const shape = trial('shapeshift', i)
      expect(shape.answer).toBe(shape.shape === 'circle' ? 1 : 0)
      positions.add(shape.shape + shape.side)
    }
    expect(positions.size).toBe(4)
  })
})
