import { describe, expect, it } from 'vitest'
import { attributes, playZap, roundAt, startZap, tickZap, zapSummary } from '../engine/zap.ts'
import type { ZapConfig, ZapGame } from '../engine/zap.ts'

function config(game: ZapGame): ZapConfig {
  return { game, difficulty: 3, duration: 30_000, roundLimit: 10, seed: 'timeout' }
}

describe('Zap-N section deadlines', () => {
  it('requires a pump before banking a balloon and never credits uncollected cash', () => {
    const c = config('balloon')
    const state = startZap(c)
    expect(playZap(c, state, 100, { type: 'collect' })).toBe(state)
    const pumped = playZap(c, state, 200, { type: 'pump' })
    expect(playZap(c, pumped, 201, { type: 'collect' }).entries[0]).toMatchObject({ earned: 2, state: 'correct' })
    const expired = playZap(c, pumped, c.duration, { type: 'collect' })
    expect(zapSummary(expired.entries)).toMatchObject({ correct: 0, missed: 1, earnings: 0 })
  })

  it.each(['number-box', 'skyscrapers', 'figure-it-out'] as const)('records one missed %s and its solution on timeout', game => {
    const c = config(game)
    const state = startZap(c)
    const round = roundAt(c, state)
    expect(tickZap(c, state, c.duration - 1)).toBe(state)
    const expired = tickZap(c, state, c.duration)
    expect(expired.entries).toHaveLength(1)
    expect(expired.entries[0]).toMatchObject({ state: 'missed', round: 0 })
    const note = expired.entries[0].note
    if (round.game === 'number-box') {
      expect(note).toContain(' = ' + round.target)
      expect(note).not.toMatch(/[×÷]/)
      expect(note!.split(' = ')[0].match(/\d+/g)?.map(Number).sort()).toEqual([...round.values].sort())
    }
    if (round.game === 'skyscrapers') expect(note).toContain(round.optimal.map(([from, to]) => (from + 1) + ' → ' + (to + 1)).join(', '))
    if (round.game === 'figure-it-out') round.target.forEach((x, i) => expect(note).toContain(attributes[i].values[x]))
    expect(tickZap(c, expired, c.duration + 1)).toBe(expired)
  })

  it('counts only trials that actually began when a rapid trial and the section expire together', () => {
    const c = { ...config('the-switch'), duration: 6000 }
    expect(tickZap(c, startZap(c), c.duration).entries).toHaveLength(2)
  })
})
