import { choose, chooseByPascal, F, range, rational, sum } from './core.ts'
import type { Rational } from './core.ts'
import { family } from './questions.ts'
import type { Interval, Visual } from './questions.ts'

function interval(prompt: string, visual: Visual | undefined, semantic: unknown, value: Rational | number,
  check: () => Rational | number, explanation: string, percent = false): Interval | null {
  // With integer bounds, a target strictly between zero and one can only earn zero.
  if (value.valueOf() > 0 && value.valueOf() < 1) return null
  const truth = rational(F(value))
  return {
    kind: 'interval', prompt, visual, semantic, truth, check: () => rational(F(check())),
    explanation: [explanation, 'The target is ' + truth + (percent ? '%' : '') +
      (truth.includes('/') ? ' ≈ ' + Number(F(truth).valueOf().toFixed(2)) + (percent ? '%' : '') : '') + '.'],
    max: percent ? 100 : undefined,
  }
}

function compareDice(a: number, b: number, rule: (x: number, y: number) => boolean) {
  let count = 0
  for (let i = 1; i <= a; i++) for (let j = 1; j <= b; j++) if (rule(i, j)) count++
  return count
}

export const intervals = [
  family('product-digits', 'Digits in a product', (rng, d, v) => {
    const factors = range(2 + d + v).map(() => rng.int(11, d <= 2 ? 99 : 399))
    const product = factors.reduce((n, x) => n * BigInt(x), 1n)
    return interval('How many digits are in the result of ' + factors.join(' × ') + '?',
      undefined, [...factors].sort((a, b) => a - b), String(product).length,
      () => Math.floor(sum(factors.map(Math.log10))) + 1,
      'Round the factors and track powers of ten. The exact product is ' + product + '.')
  }),
  family('expected-value', 'Expected totals', (rng, d, v) => {
    const n = rng.int(6 + d, 28 + d * 10), sides = rng.int(4, 14 + 2 * d), rate = rng.int(2, 8)
    const payout = rng.int(2, 6 + d * 3)
    if (v === 0) {
      return interval('Roll a fair die numbered 1 to ' + sides + ' a total of ' + n + ' times. Estimate the expected sum of the rolls.',
        undefined, [v, n, sides], F(n * (sides + 1), 2),
        () => F(n * sum(range(sides).map(i => i + 1)), sides),
        'The average roll is halfway between 1 and ' + sides + '. Multiply that average by ' + n + '.')
    }
    if (v === 1) {
      return interval('Each of ' + n + ' draws has ' + (rate === 8 ? 'an ' : 'a ') + rate * 10 + '% chance of paying $' + payout + ' and pays $0 otherwise. Estimate the expected total payout in dollars.',
        undefined, [v, n, rate, payout], F(n * rate * payout, 10),
        () => F(rate, 10).mul(payout).mul(n),
        'The expected number of paying draws is ' + n * rate / 10 + '. Each pays $' + payout + '.')
    }
    const other = rng.int(1, payout - 1)
    return interval('Flip a fair coin ' + n + ' times. Each head is worth ' + payout + ' points and each tail is worth ' + other + '. Estimate the expected total score.',
      undefined, [v, n, payout, other], F(n * (payout + other), 2),
      () => F(n, 2).mul(payout).add(F(n, 2).mul(other)),
      'Each flip averages ' + (payout + other) / 2 + ' points. Multiply by ' + n + ' flips.')
  }),
  family('two-input-table', 'Two-input rule table', (rng, d, v) => {
    const a = rng.int(2, 2 + 2 * d), b = rng.int(2, 3 + 2 * d), offset = rng.int(1, 4 + 4 * d)
    const squared = d >= 4 && v === 2, interaction = d >= 3 && v === 1
    const value = (x: number, y: number) => offset + a * (squared ? x * x : x) + b * y * (interaction ? x : 1)
    const data = [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [3, 3]].map(([x, y]) => [x, y, value(x, y)])
    const x = rng.int(4, 4 + 2 * d), y = rng.int(3, 3 + 2 * d)
    return interval('Estimate the missing output. The table follows one rule using both inputs.',
      { type: 'table', headers: ['Input 1', 'Input 2', 'Output'], rows: [...data, [x, y, '?']], highlight: [data.length, 2] },
      [data, x, y], value(x, y), () => {
        const [o, p, q, r, s] = data.map(row => row[2])
        return o + (x - 1) * (p - o) + (x - 1) * (x - 2) * (q - 2 * p + o) / 2 +
          (y - 1) * (r - o + (x - 1) * (s - r - p + o))
      }, 'The output is ' + a + (squared ? ' × input 1 squared' : ' × input 1') + ' + ' + b +
      (interaction ? ' × input 1 × input 2' : ' × input 2') + ' + ' + offset + '.')
  }),
  family('percentiles', 'Percentiles in a score matrix', (rng, d, v) => {
    const columns = d <= 3 ? 5 : 10
    const length = d <= 3 ? (3 + d + v) * columns : [100, 150, 200][v]
    const data = range(length).map(() => rng.int(22 - d * 3, 95 + d))
    const position = rng.int(0, length - 1), target = data[position]
    const count = data.filter(n => n <= target).length
    const rows = range(length / columns).map(i => data.slice(i * columns, (i + 1) * columns))
    return interval('Estimate the percentile of the highlighted score. Count the percentage of entries at or below it, including ties and the highlighted entry.',
      { type: 'table', headers: range(columns).map(i => String(i + 1)), rows, highlight: [Math.floor(position / columns), position % columns] },
      [v, data, position], F(100 * count, length), () => F(100 * (length - data.filter(n => n > target).length), length),
      count + ' out of ' + length + ' scores are at or below ' + target + '.', true)
  }),
  family('scattered-sums', 'Scattered integers', (rng, d, v) => {
    const data = range(d <= 3 ? 4 + d * 2 : 10 + v * 2).map(() => rng.int(12, 54 + d * 8))
    const selected = (n: number) => v === 0 || (v === 1 ? n % 2 === 0 : n >= 50)
    const valid = data.filter(selected)
    if (valid.length < 2) return null
    return interval('Estimate the sum of ' + ['all the numbers', 'the even numbers', 'the numbers that are at least 50'][v] + '.',
      { type: 'grid', cells: data, columns: data.length / 2, style: 'numbers' }, [v, [...data].sort((a, b) => a - b)],
      sum(valid), () => data.reduce((acc, n) => selected(n) ? acc + n : acc, 0), 'Add ' + valid.join(' + ') + '.')
  }),
  family('polynomial-series', 'Polynomial extrapolation', (rng, d, v) => {
    const a = rng.int(1, 2 + 2 * d), b = rng.int(1, 8 + 2 * d), c = rng.int(2, 40), n = rng.int(5, 5 + d)
    const cubic = v === 2 && d >= 4
    const value = (t: number) => c + b * t + a * (cubic ? t ** 3 : v === 1 ? t * (t - 1) / 2 : t * t)
    const series = range(n).map(i => value(i + 1))
    return interval('Estimate the next output. The sequence has constant ' + (cubic ? 'third' : 'second') + ' differences.',
      { type: 'table', headers: ['Step', 'Output'], rows: [...series.map((x, i) => [i + 1, x]), [n + 1, '?']], highlight: [n, 1] },
      series, value(n + 1), () => {
        let terms = series
        let next = terms.at(-1)!
        for (let i = 0; i < (cubic ? 3 : 2); i++) {
          terms = terms.slice(1).map((x, j) => x - terms[j])
          next += terms.at(-1)!
        }
        return next
      }, 'Take successive differences, extend the constant row, then add back up through the rows.')
  }),
  family('coin-field', 'Counting heads and tails', (rng, d, v) => {
    const length = d <= 3 ? rng.pick([15, 20, 25]) + 5 * (d - 1) : rng.int(24 + d * 2, 44 + d * 2)
    const threshold = rng.int(23, 77)
    const data = range(length).map(() => rng.int(1, 100) <= threshold ? 'H' : 'T')
    const heads = data.filter(x => x === 'H').length
    const target = v === 1 ? length - heads : heads
    const prompt = ['What percentage of coins show heads?', 'What percentage of coins show tails?', 'What is the absolute difference between the counts of heads and tails?'][v]
    return interval(prompt,
      { type: 'grid', cells: data, columns: d <= 3 ? 5 : 9, style: 'coins', offsets: data.map(() => [rng.int(-6, 6), rng.int(-6, 6)]) },
      [v, data], v === 2 ? Math.abs(2 * heads - length) : F(100 * target, length), () => {
        const tails = data.reduce((n, face) => n + Number(face === 'T'), 0)
        return v === 2 ? Math.abs(length - 2 * tails) : F(100 * (v === 0 ? length - tails : tails), length)
      }, 'There are ' + heads + ' heads and ' + (length - heads) + ' tails in the display.', v !== 2)
  }),
  family('dice-comparison', 'Fair dice comparisons', (rng, d, v) => {
    const a = rng.int(4, 10 + 2 * d), b = rng.int(4, 10 + 2 * d), k = rng.int(0, Math.min(2 + d, a - 2))
    const relation = ['greater than', 'equal to', 'less than or equal to'][v]
    const favorable = compareDice(a, b, (x, y) => v === 0 ? x - y > k : v === 1 ? x - y === k : x - y <= k)
    return interval('Roll two fair dice numbered 1 to ' + a + ' and 1 to ' + b + '. What is the percentage chance that the first roll is ' + relation + ' the second roll' + (k ? ' plus ' + k : '') + '?',
      undefined, [v, a, b, k], F(100 * favorable, a * b), () => {
        const greater = sum(range(a).map(i => Math.max(0, Math.min(b, i - k))))
        const equal = Math.min(b, a - k)
        return F(100 * [greater, equal, a * b - greater][v], a * b)
      }, favorable + ' of the ' + a * b + ' equally likely pairs meet the requested relation.', true)
  }),
  family('order-statistics', 'Order statistics', (rng, d, v) => {
    const data = range(Math.min(25, 5 + 5 * d)).map(() => rng.int(2, 84 + d * 5))
    const k = rng.int(2, Math.min(5, d + 1)), m = rng.int(2, d + 1)
    const sorted = [...data].sort((a, b) => a - b)
    const largest = sorted[data.length - k], smallest = sorted[m - 1]
    const value = [largest - smallest, largest + smallest, largest][v]
    const ordinals = ['', '1st', '2nd', '3rd', '4th', '5th', '6th']
    return interval(['Find the difference between the ' + ordinals[k] + ' largest and the ' + ordinals[m] + ' smallest number.',
      'Find the sum of the ' + ordinals[k] + ' largest and the ' + ordinals[m] + ' smallest number.', 'Find the ' + ordinals[k] + ' largest number.'][v] + ' Count duplicates as separate entries.',
    { type: 'grid', cells: data, columns: 5, style: 'numbers' }, [v, sorted, k, v === 2 ? 0 : m], value, () => {
      const find = (index: number) => range(Math.max(...data) + 1).find(n => data.filter(x => x <= n).length > index)!
      const a = find(data.length - k), b = find(m - 1)
      return [a - b, a + b, a][v]
    }, 'In ascending order, the numbers are ' + sorted.join(', ') + '. ' +
      (v === 2 ? 'The ' + ordinals[k] + ' largest is ' + largest : 'The selected values are ' + largest + ' and ' + smallest) + '.')
  }),
  family('scaled-path', 'Scaled orthogonal paths', (rng, d, v) => {
    const count = rng.int(3 + d, 5 + d)
    const lengths = range(count).map(() => rng.int(2, 12 + d))
    const points: [number, number][] = [[0, 0]]
    for (const [i, size] of lengths.entries()) {
      const [x, y] = points.at(-1)!
      points.push(i % 2 === 0 ? [x + size * (i % 4 === 0 ? 1 : -1), y] : [x, y + size])
    }
    const scale = rng.pick(d <= 3 ? [1, 2, 5] : [2, 3, 4, 5, 8])
    const units = ['meters', 'centimeters', 'kilometers'][v]
    return interval('Use the ruler to estimate the ' + ['total', 'horizontal', 'vertical'][v] + ' distance along the marked route, in ' + units + '.',
      { type: 'path', points, scale, unit: units }, [v, lengths, scale],
      sum(lengths.filter((_, i) => v === 0 || i % 2 === v - 1)) * scale,
      () => sum(points.slice(1).map(([x, y], i) => (v === 2 ? 0 : Math.abs(x - points[i][0])) + (v === 1 ? 0 : Math.abs(y - points[i][1])))) * scale,
      'The scale bar spans ' + 4 * scale + ' ' + units + '. Add the included lengths in scale bars and multiply by ' + 4 * scale + '.')
  }),
  family('dice-grid', 'Filtered dice-pip grids', (rng, d, v) => {
    const count = [16, 25, 36, 64, 100][d - 1]
    const data = range(count).map(() => rng.int(1, 6))
    const faces = rng.shuffle([1, 2, 3, 4, 5, 6]).slice(0, d <= 2 ? 1 : d >= 4 && v === 2 ? 3 : 2).sort((a, b) => a - b)
    const dice = data.filter(n => faces.includes(n))
    if (!dice.length) return null
    const value = v === 1 ? dice.length : sum(dice)
    return interval((v === 1 ? 'Count the dice' : 'Sum the pips on the dice') + ' showing ' + faces.join(' or ') + '.',
      { type: 'grid', cells: data, columns: Math.sqrt(count), style: 'dice' }, [v === 1, faces, data], value,
      () => sum(faces.map(face => data.filter(x => x === face).length * (v === 1 ? 1 : face))),
      (v === 1 ? 'Add the counts for each face. ' : 'Multiply each face value by its count. ') +
        faces.map(face => (v === 1 ? '' : face + ' × ') + dice.filter(x => x === face).length).join(' + ') + ' = ' + value + '.')
  }),
  family('multiplicative-series', 'Multiplicative extrapolation', (rng, d, v) => {
    const initial = rng.int(2, 18 + d * 3), factor = rng.int(2, d <= 3 ? Math.max(3, d + 1) : 4 + d), offset = rng.int(1, 8 + 3 * d)
    const n = rng.int(5, d <= 3 ? 6 : 9)
    const rule = d <= 2 ? 0 : v
    const bias = (i: number) => rule === 0 ? offset : rule === 1 ? offset + i : offset * (i % 2 === 0 ? 2 : 1)
    const series = [initial]
    for (let i = 1; i <= n; i++) series.push(series.at(-1)! * factor + bias(i))
    const data = series.slice(0, -1)
    return interval('Estimate the next output. Each row multiplies the previous output by the same integer and adds ' +
      ['a fixed offset', 'an offset that rises by 1 per step', 'one of two alternating offsets'][rule] + '.',
    { type: 'table', headers: ['Step', 'Output'], rows: [...data.map((x, i) => [i + 1, x]), [n + 1, '?']], highlight: [n, 1] },
    [rule, data], series.at(-1)!, () => {
      const candidate = range(10).slice(2).find(f => {
        const b = data.slice(1).map((x, i) => x - f * data[i])
        return b.every((x, i) => x === (rule === 0 ? b[0] : rule === 1 ? b[0] + i : b[i % 2]))
      })!
      const b = data.slice(1).map((x, i) => x - candidate * data[i])
      return candidate * data.at(-1)! + (rule === 0 ? b[0] : rule === 1 ? b[0] + b.length : b[b.length % 2])
    }, 'Multiply by ' + factor + ' and add ' + bias(n) + ' at the next step.')
  }),
  family('shapes-without-replacement', 'Sampling from a shape grid', (rng, d, v) => {
    const shapes = ['circle', 'square', 'triangle']
    const length = [16, 25, 36, 64, 100][d - 1]
    const data = range(length).map(() => rng.pick(shapes))
    const selected = rng.pick(range(3))
    const count = shapes.map(shape => data.filter(x => x === shape).length)
    if (d <= 3) {
      const n = count[selected], pairs = Number(choose(length, 2))
      const favorable = [n * (length - n), Number(choose(n, 2)), sum(count.map(x => Number(choose(x, 2))))][v]
      if (favorable === 0) return null
      const event = ['exactly one ' + shapes[selected], 'two ' + shapes[selected] + 's', 'two matching shapes'][v]
      return interval('Draw two shapes at random without replacement. What is the percentage chance of drawing ' + event + '?',
        { type: 'grid', cells: data, columns: Math.sqrt(length), style: 'shapes' }, [v, data, v === 2 ? 0 : selected],
        F(100 * favorable, pairs), () => {
          const hits = sum(data.map((a, i) => data.slice(i + 1).filter(b => {
            const matches = Number(a === shapes[selected]) + Number(b === shapes[selected])
            return v === 2 ? a === b : matches === v + 1
          }).length))
          return F(100 * hits, pairs)
        }, 'The grid has ' + count.map((x, i) => x + ' ' + shapes[i] + 's').join(', ') +
          '. Of the ' + pairs + ' possible pairs, ' + favorable + ' meet the condition.', true)
    }
    const event = [
      'one of each shape',
      'exactly two ' + shapes[selected] + 's',
      'three of the same shape',
    ][v]
    const cases = [count[0] * count[1] * count[2], Number(choose(count[selected], 2)) * (length - count[selected]),
      sum(count.map(n => Number(choose(n, 3))))][v]
    return interval('Draw three shapes uniformly without replacement. Estimate the chance of drawing ' + event + ', as a percentage.',
      { type: 'grid', cells: data, columns: Math.sqrt(length), style: 'shapes' }, [v, data, v === 1 ? selected : 0],
      F(100 * cases, choose(length, 3)), () => {
        const [a, b, c] = count
        const favorable = v === 0 ? 6 * a * b * c : v === 1 ? 3 * count[selected] * (count[selected] - 1) * (length - count[selected]) :
          sum(count.map(n => n * (n - 1) * (n - 2)))
        return F(100 * favorable, 6n * chooseByPascal(length, 3))
      }, 'The grid has ' + count.map((n, i) => n + ' ' + shapes[i] + 's').join(', ') + '. Count favorable three-shape samples, then divide by all samples.', true)
  }),
]
