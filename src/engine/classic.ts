import { F, rational } from './core.ts'
import type { Difficulty, Rational, Rng, Variant } from './core.ts'
import { choice, family } from './questions.ts'

type Calculation = {
  text: string
  answer: Rational
  check: () => Rational
  explain: string
  wrong: Rational[]
}

type Template = (a: number, b: number, c: number, d: number, v: Variant) => Calculation

function math(text: string, answer: Rational | number, check: () => Rational | number, explain: string, wrong: (Rational | number)[]): Calculation {
  return { text, answer: F(answer), check: () => F(check()), explain, wrong: wrong.map(n => F(n)) }
}

const templates: [string, string, Template][] = [
  ['addition', 'Addition', (a, b, c, _, v) => {
    const sign = v === 0 ? 1 : -1, k = v === 2 ? -c : c
    return math(a + ' + (' + sign * b + ') + (' + k + ')', a + sign * b + k, () => sign * b + (a + k),
      'Group the positive and negative terms before adding.', [a + b + c, a - b + c, a + b - c, a - b - c, a + sign * b])
  }],
  ['subtraction', 'Subtraction', (a, b, c, _, v) => {
    const sign = v === 0 ? 1 : -1, z = v === 2 ? -a : a
    return math(z + ' − (' + b + (sign === 1 ? ' + ' : ' − ') + c + ')', z - (b + sign * c), () => z - b - sign * c,
      'Subtracting the bracket reverses both signs inside it.', [z - b + sign * c, z + b + sign * c, z + b - sign * c, z - b])
  }],
  ['products', 'Multiplication', (a, b, c, _, v) => {
    const x = v === 0 ? a : -a, y = v === 2 ? -b : b
    return math('(' + x + ') × (' + y + ') × ' + c, x * y * c, () => x * (y * c),
      'Multiply the magnitudes and then apply the product’s sign.', [-x * y * c, x * y, x * c, y * c, x * y + c])
  }],
  ['division', 'Exact quotients', (a, b, c, _, v) => {
    const x = v === 0 ? a : -a, y = v === 2 ? -b : b
    return math('(' + x * y * c + ') ÷ (' + y * c + ')', F(x * y * c, y * c), () => x,
      'Cancel the common factors in the dividend and divisor.', [-x, x * c, x * y, F(x, c), y])
  }],
  ['distribute', 'Distributive property', (a, b, c, _, v) => {
    const x = v === 0 ? a : -a, y = v === 2 ? -c : c
    return math('(' + x + ') × (' + b + ' + (' + y + '))', x * (b + y), () => x * b + x * y,
      'Multiply both terms inside the bracket.', [x * b + y, x * b - x * y, -x * (b + y), x * b, x + b + y])
  }],
  ['precedence', 'Order of operations', (a, b, c, d, v) => {
    const x = v === 0 ? a : -a, k = v === 2 ? -d : d
    return math(x + ' + ' + b + ' × ' + c + ' − (' + k + ')', x + b * c - k, () => x - k + b * c,
      'Do the multiplication first, then combine the signed terms.', [(x + b) * c - k, x + b * (c - k), x + b * c + k, b * c - k, x + b + c - k])
  }],
  ['frac-sum', 'Fraction sums and differences', (a, b, c, d, v) => {
    const x = v === 0 ? a : -a, y = v === 2 ? -c : c
    return math(rational(F(x, b)) + ' + (' + rational(F(y, d)) + ')', F(x, b).add(F(y, d)), () => F(x * d + y * b, b * d),
      'Convert to a common denominator, then add the numerators.', [F(x + y, b + d), F(x + y, b * d), F(x * d - y * b, b * d), F(x, b), F(y, d)])
  }],
  ['frac-product', 'Fraction products and quotients', (a, b, c, d, v) => {
    const x = v === 2 ? -a : a, division = v !== 0
    return math('(' + rational(F(x, b)) + ') ' + (division ? '÷' : '×') + ' ' + rational(F(c, d)),
      division ? F(x, b).div(F(c, d)) : F(x, b).mul(F(c, d)), () => division ? F(x * d, b * c) : F(x * c, b * d),
      division ? 'Multiply by the reciprocal of the divisor.' : 'Multiply numerators and denominators separately.',
      [F(x * c, b * d), F(x * d, b * c), F(x + c, b + d), F(x, b), F(c, d), F(-x * d, b * c)])
  }],
  ['decimal-sum', 'Decimal place values', (a, b, c, _, v) => {
    const x = v === 0 ? a : -a, k = v === 2 ? 1000 : 100
    return math(x / 10 + ' + ' + b / k + ' − ' + c / 100, F(x, 10).add(F(b, k)).sub(F(c, 100)), () => F(x * k / 10 + b - c * k / 100, k),
      'Align the decimal points or work in a common integer unit.',
      [F(x, 10).add(F(b + c, k)), F(x + b - c, 100), F(x + b - c, 10), F(x, 10), F(x, 10).add(F(b, k))])
  }],
  ['decimal-product', 'Scaling decimals', (a, b, c, _, v) => {
    const k = 10 ** (v + 1), x = v === 2 ? -a : a
    return math('(' + x / k + ') × ' + (b * c / 10), F(x, k).mul(F(b * c, 10)), () => F(x * b * c, k * 10),
      'Multiply the integers, then divide by the combined place-value scale.',
      [F(x * b * c, k), F(x * b * c, k * 100), F(x + b * c, k), F(-x * b * c, k * 10), F(x * b, k)])
  }],
  ['percent-of', 'Percent of a quantity', (a, b, c, _, v) => {
    const p = a + c + (v === 1 ? 50 : v === 2 ? 100 : 0), total = b * c
    return math(p + '% of ' + total, F(p * total, 100), () => F(total).mul(F(p, 100)),
      'Percent means per hundred.', [F(total, p), F(p * total, 10), F((100 - p) * total, 100), F(p, 100), F(total + p)])
  }],
  ['percent-change', 'Percent changes', (a, b, c, _, v) => {
    const p = a + b, total = b * c
    const sign = v === 1 ? -1 : 1
    const answer = v === 2 ? F(total * (100 + p) * (100 - p), 10_000) : F(total * (100 + sign * p), 100)
    return math(v === 2 ? total + ' increased by ' + p + '%, then decreased by ' + p + '%' : total + (sign > 0 ? ' increased by ' : ' decreased by ') + p + '%',
      answer, () => v === 2 ? F(total).sub(F(total * p * p, 10_000)) : F(total).add(F(total * sign * p, 100)),
      'Apply each percent change to the current amount.', [F(total), F(total * (100 - sign * p), 100), F(total + sign * p), F(total * p, 100), F(total * (100 + p), 100)])
  }],
  ['reverse-percent', 'Original value from a percentage', (a, b, c, _, v) => {
    const rate = v === 0 ? a + 5 : v === 1 ? 100 + a : 100 - a
    const total = b * c, observed = F(total * rate, 100)
    return math(rational(observed) + ' is ' + rate + '% of what number?', observed.div(F(rate, 100)), () => total,
      'Divide the observed value by the stated percent expressed as a fraction.', [observed, observed.mul(F(rate, 100)), F(total + rate), F(total - rate), F(total, 100)])
  }],
  ['missing-factor', 'Missing factors', (a, b, c, _, v) => {
    const x = v === 0 ? c : -c, k = v === 2 ? -a : a
    return math(k + ' × x + ' + b + ' = ' + (k * x + b), F(k * x + b - b, k), () => x,
      'Subtract the constant from both sides, then divide by the coefficient.', [-x, k * x, x + b, F(x, k), x - b])
  }],
  ['linear-equations', 'Two-sided linear equations', (a, b, c, d, v) => {
    const x = v === 0 ? d : -d, k = v === 2 ? -a : a, m = k + b
    const y = x * (k - m) + c
    return math(k + 'x + ' + c + ' = ' + m + 'x + (' + y + ')', F(y - c, k - m), () => x,
      'Move the variable terms to one side and the constants to the other.', [-x, x + b, F(y + c, k - m), F(y - c, k + m || 1), x * b])
  }],
  ['difference-squares', 'Difference of squares', (a, b, c, _, v) => {
    const x = a + b + c, delta = v === 0 ? c : v === 1 ? b : -b
    return math(x + '² − ' + (x + delta) + '²', x ** 2 - (x + delta) ** 2, () => -delta * (2 * x + delta),
      'Use (u−v)(u+v) instead of squaring both values.', [delta * (2 * x + delta), delta ** 2, -delta * x, 2 * x + delta, -delta])
  }],
  ['square-root', 'Exact roots', (a, b, c, _, v) => {
    const x = a + b + c
    const n = v === 1 ? 3 : 2
    const shift = v === 2 ? -b : b
    return math((n === 3 ? '∛' : '√') + (x ** n) + (shift < 0 ? ' − ' : ' + ') + b, x + shift, () => Math.round((x ** n) ** (1 / n)) + shift,
      'The root is ' + x + '. Apply the remaining change of ' + shift + '.', [x, x - shift, x - a, x - c, x * n, -x])
  }],
  ['rates', 'Rates and proportionality', (a, b, c, d, v) => {
    const total = a * b + c, minutes = b + d
    return math(total + ' units in ' + minutes + ' minutes at a constant rate. ' +
      ['How many units in ' + d + ' minutes?', 'How many minutes for ' + c + ' units?', 'How many units per hour?'][v],
    [F(total * d, minutes), F(c * minutes, total), F(total * 60, minutes)][v],
    () => { const rate = F(total, minutes); return [rate.mul(d), F(c).div(rate), rate.mul(60)][v] },
    'Compute units per minute, then convert the requested time or quantity.',
    [F(total, minutes), F(total, d), F(minutes * d, total), F(total * minutes, d), F(total * 60, minutes), F(c)])
  }],
  ['averages', 'Averages and missing values', (a, b, c, d, v) => {
    const x = v === 0 ? a : -a, fourth = v === 2 ? d : 0, n = v === 2 ? 4 : 3
    return math('Mean of ' + [x, b, c, ...(v === 2 ? [d] : [])].join(', '), F(x + b + c + fourth, n), () => F(x, n).add(F(b, n)).add(F(c + fourth, n)),
      'Add the values with their signs, then divide by the number of values.',
      [F(x + b + c + fourth, n - 1), F(a + b + c + fourth, n), F(x + b + c, n), F(x + b + c + fourth, n + 1), F(b)])
  }],
  ['remainders', 'Remainders and quotients', (a, b, c, d, v) => {
    const divisor = b + d, value = a * c + b, remainder = value % divisor, quotient = Math.floor(value / divisor)
    return math(['Find the remainder of ' + value + ' divided by ' + divisor, 'Find the integer quotient of ' + value + ' divided by ' + divisor,
      'What smallest positive integer must be added to ' + value + ' to make it a multiple of ' + divisor + '?'][v],
    [remainder, quotient, divisor - remainder][v],
    () => { const left = value - quotient * divisor; return [left, (value - left) / divisor, divisor - left][v] },
    'Write the number as a multiple of the divisor plus a remainder from zero to one less than the divisor.',
    [remainder, quotient, divisor - remainder, divisor, a, c, value - divisor])
  }],
]

const values = (rng: Rng, difficulty: Difficulty) => rng.int(2, 23 + 8 * difficulty)

// At six seconds per item, train a single calculation at a time.
function sprint(id: string, rng: Rng, d: Difficulty, v: Variant): Calculation | null {
  const whole = () => rng.int(11, d === 3 && v === 2 ? 299 : 99)
  const factor = () => rng.int(3, 35 + 12 * d)
  const small = () => rng.int(2, 7 + d * 2)
  switch (id) {
    case 'addition':
    case 'subtraction': {
      const a = whole(), b = whole()
      const x = Math.max(a, b), y = Math.min(a, b), k = id === 'addition' ? y : -y
      const tens = Math.round(k / 10) * 10
      return math(x + (k > 0 ? ' + ' : ' − ') + y, x + k, () => x + tens + (k - tens),
        'Split the change into tens and units. ' + x + ' + (' + tens + ') + (' + (k - tens) + ').',
        [x + k + 10, x + k - 10, x + k + 1, x + k - 1, x + tens])
    }
    case 'products':
    case 'division': {
      const x = factor(), y = small(), product = x * y
      const shift = id === 'division' && v === 2 ? rng.pick([10, 100]) : 1
      if (id === 'division') return math(product / shift + ' ÷ ' + y / shift, x, () => F(product, y),
        'Check by multiplying. ' + x + ' × ' + y + ' = ' + product + '.' + (shift === 1 ? '' : ' The same decimal shift cancels on both sides.'),
        [x + 1, x - 1, x + 2, x - 2, x * 10])
      return math((v === 1 ? y + ' × ' + x : x + ' × ' + y), product, () => (x - 1) * y + y,
        'One fewer group gives ' + (x - 1) * y + '. Add one more group of ' + y + '.',
        [product + y, product - y, product + 10, product - 10, product + x])
    }
    case 'frac-sum':
    case 'frac-product': {
      const b = rng.int(2, 8 + d * 2), a = rng.int(1, b - 1)
      const e = id === 'frac-sum' ? b * rng.pick([1, 2, 3]) : rng.int(2, 8 + 2 * d)
      const c = rng.int(1, e - 1)
      const x = F(a, b), y = F(c, e)
      const divide = id === 'frac-product' && v === 2, subtract = id === 'frac-sum' && v === 1
      const op = id === 'frac-sum' ? (subtract ? ' − ' : ' + ') : (divide ? ' ÷ ' : ' × ')
      const answer = id === 'frac-sum' ? (subtract ? x.sub(y) : x.add(y)) : (divide ? x.div(y) : x.mul(y))
      const numerator = id === 'frac-sum' ? a * (e / b) + (subtract ? -c : c) : a * (divide ? e : c)
      const denominator = id === 'frac-sum' ? e : b * (divide ? c : e)
      return math(a + '/' + b + op + c + '/' + e, answer, () => F(numerator, denominator),
        (id === 'frac-sum' ? 'Use a common denominator of ' + e : divide ? 'Multiply by the reciprocal' : 'Multiply across') +
          ' to get ' + numerator + '/' + denominator + '.',
        [F(numerator - 1, denominator), F(numerator + 1, denominator), F(a + c, b + e), F(a * c, b * e), F(c, b), F(a, e)])
    }
    case 'decimal-sum': {
      const x = rng.int(11, 299), y = rng.int(11, 99) * (v === 1 ? -1 : 1), scale = v === 0 ? 10 : 100
      return math(x / scale + (y < 0 ? ' − ' : ' + ') + Math.abs(y) / 100, F(x, scale).add(F(y, 100)), () => F(x * (100 / scale) + y, 100),
        'Work in hundredths. Combine ' + x * (100 / scale) + ' and ' + y + ', then divide by 100.',
        [F(x, scale).add(F(y, 10)), F(x, scale).sub(F(y, 100)), F(x + y, 10), F(x, scale).add(F(y + 10, 100))])
    }
    case 'decimal-product': {
      const x = factor(), y = small(), scale = 10 ** (v + 1)
      return math(x / 10 + ' × ' + y / (scale / 10), F(x, 10).mul(F(y, scale / 10)), () => F(x * y, scale),
        'Multiply ' + x + ' by ' + y + ', then divide by ' + scale + '.',
        [F(x * y, scale * 10), F(x * y, scale / 10), F(x * y + y, scale), F(x * y - y, scale)])
    }
    case 'percent-of': {
      const p = rng.pick([5, 10, 15, 20, 25, 30, 40, 50, 60, 75]), n = rng.int(2, 45 + 10 * d)
      const total = n * rng.pick([10, 20])
      const answer = F(total * p, 100)
      return math(p + '% of ' + total, answer, () => F(p, 100).mul(total),
        'Multiply ' + total + ' by ' + rational(F(p, 100)) + '.',
        [answer.add(n), answer.sub(n), answer.mul(2), F(total).sub(answer), answer.div(10)])
    }
    default: return null
  }
}

export const classic = templates.map(([id, label, solve]) => family(id, label, (rng, d, v) => {
  const quick = d <= 3 ? sprint(id, rng, d, v) : null
  const q = quick ?? solve(values(rng, d), values(rng, d), values(rng, d), values(rng, d), v)
  const decimal = quick && (id.startsWith('decimal-') || id === 'percent-of')
  const format = decimal ? (x: Rational) => x.valueOf().toString() : rational
  const unit = id.startsWith('decimal-') ? F(1, 10) : id.startsWith('frac-') ? F(1, q.answer.d) : F(1)
  const wrong = [...q.wrong, q.answer.add(unit), q.answer.sub(unit), q.answer.add(unit.mul(2)), q.answer.sub(unit.mul(2)), q.answer.add(unit.mul(3))]
    .filter(x => q.answer.compare(0) < 0 || x.compare(0) >= 0)
  const unique = new Map(rng.shuffle(wrong).map(x => [format(x), x]))
  unique.delete(format(q.answer))
  return choice(rng, {
    prompt: q.text,
    semantic: q.text.replace(/\s/g, ''),
    explanation: [q.explain, 'The answer is ' + format(q.answer) + '.'],
  }, q.answer, [...unique.values()].slice(0, 3), q.check, format)
}))
