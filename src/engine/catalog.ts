import { beat } from './beat.ts'
import { classic } from './classic.ts'
import { intervals } from './intervals.ts'
import { likelihood } from './likelihood.ts'
import { numberlogic } from './numberlogic.ts'
import { orderbooks } from './orderbooks.ts'
import { newSeed, Rng } from './core.ts'
import type { Difficulty } from './core.ts'
import { generateQuestion } from './questions.ts'
import type { Family, QuantGame, Question } from './questions.ts'

export const catalog = {
  'beat-the-odds': beat,
  numberlogic,
  'likelihood-list': likelihood,
  intervals,
  orderbooks,
  'classic-80-in-8': classic,
} satisfies Record<QuantGame, Family[]>

export function planQuestions(game: QuantGame, seed: string, difficulty: Difficulty, count: number, selected: string[], typed: boolean) {
  const rng = new Rng(seed + '/' + game + '/schedule')
  const all = catalog[game]
  const ordered = selected.length ? selected.map(id => all.find(f => f.id === id)).filter(f => !!f) : all
  if (!ordered.length) throw new Error('This question set is unavailable.')
  const questions: Question[] = [], seen = new Set<string>()
  // Presets list easier families first. Trade boards progress from crosses to
  // bundles, with overlapping pools so the round number doesn't give away the trade.
  const queue: Family[] = []
  for (let i = 0; i < count; i++) {
    if (!queue.length) {
      if (game === 'orderbooks' && selected.length) {
        const first = Math.floor(i / count * Math.max(0, ordered.length - 2))
        queue.push(...rng.shuffle(ordered.slice(first, first + 3)))
        if (i === 0 && ordered[0].id === 'crossed-quote') queue.unshift(...queue.splice(queue.indexOf(ordered[0]), 1))
      } else if (i === 0 && selected.length) {
        queue.push(...rng.shuffle(ordered.slice(0, 3)), ...rng.shuffle(ordered.slice(3)))
      } else queue.push(...rng.shuffle(ordered))
      if (i && queue.length > 1 && queue[0].id === questions[i - 1].family) queue.push(queue.shift()!)
    }
    const level = difficulty === 3 && i < Math.ceil(count / 3) ? 2 : difficulty
    const q = generateQuestion(game, queue.shift()!, seed, i, level, seen)
    if (q.kind === 'choice' && game === 'numberlogic') q.typed = typed
    questions.push(q)
  }
  return questions
}

export function freshQuestions<T>(plan: (seed: string) => T, signatures: (result: T) => string[], recent: Set<string>) {
  let best: { seed: string; result: T } | undefined
  let fewest = Infinity
  for (let retry = 0; retry < 24; retry++) {
    const seed = newSeed()
    const result = plan(seed)
    const repeats = signatures(result).filter(signature => recent.has(signature)).length
    if (!repeats) return { seed, result }
    if (repeats < fewest) {
      best = { seed, result }
      fewest = repeats
    }
  }
  // Small introductory pools can eventually exhaust all unseen items.
  return best!
}
