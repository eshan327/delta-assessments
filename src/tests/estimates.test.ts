import { expect, it } from 'vitest'
import { F, range, variants } from '../engine/core.ts'
import { intervals } from '../engine/intervals.ts'
import { likelihood } from '../engine/likelihood.ts'
import { orderbooks } from '../engine/orderbooks.ts'
import { generateQuestion, intervalScore, tradeTotals } from '../engine/questions.ts'

it('uses short, visible data sets with distinct rankings at practice and timed levels', () => {
  for (const d of [2, 3] as const) for (const f of likelihood) for (const v of variants) {
    const q = generateQuestion('likelihood-list', f, 'quick-ranks', v, d, new Set(), v)
    if (q.kind !== 'ranking' || !q.visual) throw new Error('Expected a visual ranking')
    expect(q.margin).toBeGreaterThanOrEqual(0.055)
    if (q.visual.type === 'table') expect(q.visual.rows.length).toBeLessThanOrEqual(10)
    expect(q.check()).toEqual(q.truth)
  }
})

it('derives the free-throw ranking from the visible makes and attempts', () => {
  const f = likelihood.find(f => f.id === 'basketball')!
  for (const v of variants) {
    const q = generateQuestion('likelihood-list', f, 'free-throws', v, 2, new Set(), v)
    if (q.kind !== 'ranking' || q.visual?.type !== 'table') throw new Error('Expected player statistics')
    const rates = q.visual.rows.map(([, made, total]) => Number(made) / Number(total))
    const order = range(3).sort((a, b) => v === 1 ? rates[a] - rates[b] : rates[b] - rates[a])
    expect(q.truth).toEqual(order.map(String))
  }
})

it('keeps interval grids small and counts product digits exactly', () => {
  for (const d of [2, 3] as const) for (const f of intervals) for (const v of variants) {
    const q = generateQuestion('intervals', f, 'quick-bounds', v, d, new Set(), v)
    if (q.kind !== 'interval') throw new Error('Expected a numerical target')
    const target = F(q.truth).valueOf()
    expect(intervalScore(q.truth, String(Math.floor(target)), String(Math.ceil(target)))).toBeGreaterThan(0)
    if (q.visual?.type === 'grid') expect(q.visual.cells.length).toBeLessThanOrEqual(36)
    if (f.id === 'product-digits') {
      const product = q.prompt.match(/\d+/g)!.reduce((p, n) => p * BigInt(n), 1n)
      expect(F(q.truth).valueOf()).toBe(String(product).length)
    }
    expect(q.check()).toBe(q.truth)
  }
})

it('keeps common boards to three to six active lots and small executable trades', () => {
  const common = ['crossed-quote', 'lot-size', 'single-bundle', 'bundle-single', 'weighted-assembly']
  for (const d of [2, 3] as const) for (const f of orderbooks.filter(f => common.includes(f.id))) for (const i of range(30)) {
    const q = generateQuestion('orderbooks', f, 'small-books', i, d, new Set())
    if (q.kind !== 'book') throw new Error('Expected a book')
    expect(q.cards.length).toBeGreaterThanOrEqual(3)
    expect(q.cards.length).toBeLessThanOrEqual(6)
    expect(q.cards.every(c => c && c.ask <= 110 && c.bid > 0 && c.bid < c.ask)).toBe(true)
    expect(Math.max(...q.truth.map(Math.abs))).toBeLessThanOrEqual(4)
    expect(tradeTotals(q.cards, q.truth).valid).toBe(true)
  }
})
