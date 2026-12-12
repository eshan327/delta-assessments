import { choose, F, mean, range, sum } from './core.ts'
import type { Rng } from './core.ts'
import { family } from './questions.ts'
import type { PlotSeries, Ranking, Visual } from './questions.ts'

const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
const rounded = (x: number, digits = 2) => Number(x.toFixed(digits))

function ranking(rng: Rng, prompt: string, visual: Visual | undefined, labels: string[], scores: number[], reference: number[],
  description: string, semantic: unknown, minimum = 0.055): Ranking | null {
  const indices = range(3).sort((a, b) => scores[b] - scores[a])
  const margin = Math.min(scores[indices[0]] - scores[indices[1]], scores[indices[1]] - scores[indices[2]])
  if (!Number.isFinite(margin) || margin < minimum || scores.some((x, i) => Math.abs(x - reference[i]) > 1e-5)) return null
  const options = labels.map((label, i) => ({ key: String(i), label }))
  return {
    kind: 'ranking', prompt, visual, semantic,
    options: rng.shuffle(options), truth: indices.map(String),
    check: () => range(3).sort((a, b) => reference[b] - reference[a]).map(String),
    margin, explanation: [description, ...indices.map(i => labels[i] + ' — ' + rounded(100 * scores[i], 1) + '%')],
  }
}

function table(headers: string[], rows: (string | number)[][]): Visual {
  return { type: 'table', headers, rows }
}

function empirical<T>(values: T[], event: (x: T) => boolean) {
  const matches = values.filter(event).length
  const rejected = values.reduce((count, x) => count + Number(!event(x)), 0)
  return [matches / values.length, 1 - rejected / values.length]
}

function split(values: number[][]) {
  return [values.map(x => x[0]), values.map(x => x[1])] as const
}

function cdf(z: number) {
  const abs = Math.abs(z), t = 1 / (1 + 0.2316419 * abs)
  const tail = Math.exp(-abs * abs / 2) / Math.sqrt(2 * Math.PI) * t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z < 0 ? tail : 1 - tail
}

function cdfIntegral(z: number) {
  if (z <= -9) return 0
  if (z >= 9) return 1
  const n = 128, h = (z + 9) / n
  const pdf = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI)
  return h / 3 * (pdf(-9) + pdf(z) + sum(range(n - 1).map(j => (j % 2 === 0 ? 4 : 2) * pdf(-9 + (j + 1) * h))))
}

function normal(rng: Rng) {
  return Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next())
}

function plot(x: string, y: string, series: PlotSeries[]): Extract<Visual, { type: 'plot' }> {
  return { type: 'plot', x, y, series }
}

function leastSquares(points: [number, number][], logarithmic = false) {
  const y = (n: number) => logarithmic ? Math.log1p(n) : n
  const mx = mean(points.map(p => p[0])), my = mean(points.map(p => y(p[1])))
  const slope = sum(points.map(([x, value]) => (x - mx) * (y(value) - my))) / sum(points.map(([x]) => (x - mx) ** 2))
  const intercept = my - mx * slope
  return (x: number) => logarithmic ? Math.expm1(intercept + slope * x) : intercept + slope * x
}

function independentLine(points: [number, number][], log = false) {
  const n = points.length, x = sum(points.map(p => p[0]))
  const transform = (v: number) => log ? Math.log1p(v) : v
  const y = sum(points.map(p => transform(p[1])))
  const slope = (n * sum(points.map(p => p[0] * transform(p[1]))) - x * y) /
    (n * sum(points.map(p => p[0] ** 2)) - x * x)
  return (v: number) => log ? Math.expm1((y + slope * (n * v - x)) / n) : (y + slope * (n * v - x)) / n
}

function poisson(lambda: number, k: number) {
  return Math.exp(-lambda) * range(k).reduce((p, i) => p * lambda / (i + 1), 1)
}

// On a timed question, make the order visible from a few counts or a clear trend.
// The advanced variants below keep more involved statistical models available.
function observedRanking(rng: Rng, d: number, prompt: string, visual: Visual, labels: string[], samples: number[][],
  event: (value: number, index: number, row: number) => boolean, explanation: string) {
  const counts = samples.map((values, i) => values.filter((value, j) => event(value, i, j)).length)
  const scores = counts.map((count, i) => count / samples[i].length)
  const checks = samples.map((values, i) => 1 - values.reduce((n, x, j) => n + Number(!event(x, i, j)), 0) / values.length)
  return ranking(rng, prompt, visual, labels, scores, checks, explanation + ' In the order shown below, the counts are ' +
    [...counts].sort((a, b) => b - a).join(', ') + ' out of ' + samples[0].length + '.', [labels, visual], 0.22 - 0.04 * d)
}

function trendRanking(rng: Rng, d: number, v: number) {
  const count = 4 + d * 2
  const threshold = rng.int(30, 70)
  const trends = rng.shuffle([-1, 0, 1])
  const samples = trends.map(trend => range(count).map(i => threshold + trend * (i + 2) + rng.int(-4, 4)))
  const visual = plot('Week', 'Index',
    samples.map((series, i) => ({ label: letters[i], points: series.map((x, j) => [j + 1, x]) })))
  if (v < 2) visual.series.push({ label: String(threshold), points: [[1, threshold], [count, threshold]] })
  const labels = trends.map((_, i) => letters[i] + [' is above ' + threshold, ' is below ' + threshold, ' is strictly highest'][v])
  return observedRanking(rng, d, 'Pick one week at random. Rank these events for that week.', visual, labels, samples,
    (x, i, j) => v === 0 ? x > threshold : v === 1 ? x < threshold : samples.every((s, k) => i === k || x > s[j]),
    v === 2 ? 'Count the times each line is strictly above both others.' : 'Count the observations on the requested side of ' + threshold + '.')
}

function forecastRanking(rng: Rng, d: number, v: number, insurance: boolean) {
  const count = 3 + d
  const errors = rng.shuffle([-1, 0, 1]).map(bias => range(count).map(() => 5 * bias + rng.int(-6, 6)))
  const samples = errors.map((row, i) => row.map((error, j) => error + 15 + 3 * j + i))
  const series: PlotSeries[] = samples.map((row, i) => ({
    label: letters[i], scatter: true, points: row.map((y, j) => [15 + 3 * j + i, y]),
  }))
  series.push({ label: 'Actual = forecast', points: [[12, 12], [16 + 3 * count, 16 + 3 * count]] })
  const label = ['higher than forecast', 'lower than forecast', 'within ' + (insurance ? '$4k' : '4 points') + ' of the forecast'][v]
  return observedRanking(rng, d, 'Choose one ' + (insurance ? 'claim' : 'result') + ' at random from each group. The line marks a perfect forecast.',
    plot(insurance ? 'Predicted claim ($k)' : 'Predicted score', insurance ? 'Actual claim ($k)' : 'Actual score', series),
    samples.map((_, i) => letters[i] + ' is ' + label), errors, e => v === 0 ? e > 0 : v === 1 ? e < 0 : Math.abs(e) <= 4,
    ['Count points above the diagonal.', 'Count points below the diagonal.', 'Count points no more than 4 units above or below the diagonal.'][v])
}

export const likelihood = [
  family('linear-mixtures', 'Comparing time series', (rng, d, v) => {
    if (d <= 3) return trendRanking(rng, d, v)
    const count = 18 + 4 * d
    const alpha = rng.pick([-2, -1, 1, 2]), beta = rng.pick([-2, -1, 1, 2])
    const b = range(count).map(i => rng.int(-3, 3) + (i > count / 2 ? rng.int(7, 9) : 0) + i)
    const c = range(count).map(i => rng.int(-3, 3) + (i % 8 < 4 ? 8 : -4) - i / 2)
    const a = b.map((x, i) => alpha * x + beta * c[i] + rng.int(-4, 4))
    const candidates = [[alpha + (v === 0 ? 0 : 1), beta], [alpha - 1, beta + 1], [alpha + 3, beta + 2 + v]]
    const window = range(count).filter(i => v === 0 || (v === 1 ? i < count / 2 : i >= count / 2))
    const losses = candidates.map(([p, q]) => sum(window.map(i => (a[i] - p * b[i] - q * c[i]) ** 2)))
    const moments = (x: number[], y: number[]) => sum(window.map(i => x[i] * y[i]))
    const aa = moments(a, a), bb = moments(b, b), cc = moments(c, c), ab = moments(a, b), ac = moments(a, c), bc = moments(b, c)
    const alt = candidates.map(([p, q]) => aa + p * p * bb + q * q * cc - 2 * p * ab - 2 * q * ac + 2 * p * q * bc)
    const scale = Math.max(...losses)
    return ranking(rng, 'Use the chart to rank the formulas by how closely they match A. Compare the sum of squared errors over ' + ['the entire series', 'the first half of the series', 'the second half of the series'][v] + '.',
      plot('Time', 'Value', [a, b, c].map((data, i) => ({ label: letters[i], points: data.map((x, j) => [j + 1, x]) }))),
      candidates.map(([p, q]) => 'A = ' + p + 'B ' + (q >= 0 ? '+ ' : '− ') + Math.abs(q) + 'C'),
      losses.map(x => 1 - x / scale), alt.map(x => 1 - x / scale),
      'At each included time, square the difference between A and the proposed mixture. The percentages below show relative fit against the largest error.',
      [v, a, b, c, candidates])
  }),
  family('housing', 'Housing data with missing values', (rng, d, v) => {
    if (d <= 3) {
      const target = rng.int(25, 65) * 10
      const samples = range(3).map(i => range(3 + d).map(() => target + 30 * (i - 1) + 5 * rng.int(-9, 9)))
      return observedRanking(rng, d, 'Each missing price is equally likely to be any sale price in its column. Prices are in thousands of dollars.',
        table(['Sale', '1 bed', '2 beds', '3 beds'], [...range(3 + d).map(j => [j + 1, ...samples.map(s => s[j])]), ['Next', 'A', 'B', 'C']]),
        samples.map((_, i) => letters[i] + [' is above $', ' is below $', ' is within $25k of $'][v] + target + 'k'), samples,
        x => v === 0 ? x > target : v === 1 ? x < target : Math.abs(x - target) <= 25,
        'Compare each column with the target of $' + target + 'k.')
    }
    const residual = () => rng.int(-42 - d * 3, 42 + d * 3)
    const base = (r: number[]) => 80 + r[0] / 5 + 24 * r[1] + 18 * r[2] - 3 * r[3] + (r[4] - 1990)
    const features = range(30).map(() => [rng.int(30, 130) * 5, rng.int(2, 6), rng.int(1, 3), rng.int(2, 25), rng.int(1970, 2025)])
    const data = features.map(r => [...r, base(r) + residual()])
    const missing = [6, 17, 24], thresholds = missing.map(i => base(features[i]) + rng.int(-40, 40))
    const seen = data.flatMap((r, i) => missing.includes(i) ? [] : [r[5] - base(r)])
    const events = missing.map((i, j) => (e: number) => v === 0 ? base(features[i]) + e >= thresholds[j] :
      v === 1 ? base(features[i]) + e <= thresholds[j] : Math.abs(base(features[i]) + e - thresholds[j]) <= 16)
    const [values, checks] = split(events.map(e => empirical(seen, e)))
    return ranking(rng, 'Estimate missing prices using a baseline of 80 + area/5 + 24×beds + 18×baths − 3×distance + (year−1990), in thousands. For each missing price, add a uniformly sampled error from the complete rows.',
      table(['Home', 'Area', 'Beds', 'Baths', 'Distance', 'Year', 'Price ($k)'], data.map((r, i) => [i + 1, ...r.slice(0, 5), missing.includes(i) ? letters[missing.indexOf(i)] : r[5]])),
      thresholds.map((k, i) => 'Price ' + letters[i] + [' is at least $', ' is at most $', ' is within $16k of $'][v] + k + 'k'),
      values, checks, 'Subtract the stated baseline from complete prices. Each residual is equally likely; count the residuals satisfying each statement.',
      [v, data.map((r, i) => missing.includes(i) ? r.slice(0, 5) : r), thresholds])
  }),
  family('basketball', 'Basketball free throws', (rng, d, v) => {
    if (d <= 3) {
      const attempts = rng.shuffle([10, 20, 30, 40, 50, 60]).slice(0, 3)
      const makes = attempts.map(n => rng.int(Math.ceil(n / 5), n - 1))
      const p = makes.map((x, i) => x / attempts[i])
      const chances = p.map(x => [x, 1 - x, x ** 2][v])
      const checks = makes.map((x, i) => [x, attempts[i] - x, x * x][v] / (v === 2 ? attempts[i] ** 2 : attempts[i]))
      return ranking(rng, 'Three players take independent free throws. Assume each keeps the success rate shown.',
        table(['Player', 'Made', 'Attempts'], makes.map((n, i) => [letters[i], n, attempts[i]])),
        p.map((_, i) => letters[i] + [' makes the next shot', ' misses the next shot', ' makes both of the next two shots'][v]),
        chances, checks, 'Divide makes by attempts. ' + ['Rank the success rates.', 'The lowest success rate gives the highest chance of a miss.',
          'Squaring each rate preserves the order.'][v], [v, attempts, makes], 0.18 - 0.03 * d)
    }
    const attempts = rng.int(52, 115), makes = Math.round(attempts * rng.int(36, 78) / 100)
    const extra = rng.int(22 + 2 * d, 48 + 2 * d), p = makes / attempts
    const pivot = Math.round(extra * p)
    const stops = [pivot + rng.int(-6, -2), pivot + rng.int(-2, 2), pivot + rng.int(2, 6)]
    const width = rng.int(1, 4), events = stops.map(k => (x: number) => v === 0 ? x >= k : v === 1 ? x <= k : Math.abs(x - k) <= width)
    const pmf = range(extra + 1).map(k => Number(choose(extra, k)) * p ** k * (1 - p) ** (extra - k))
    let dp = [1]
    for (let i = 0; i < extra; i++) dp = range(dp.length + 1).map(k => (dp[k] ?? 0) * (1 - p) + (dp[k - 1] ?? 0) * p)
    const labels = stops.map(k => v === 2 ? 'Ends with ' + (makes + k - width) + '–' + (makes + k + width) + ' made shots, inclusive' :
      'Ends with ' + (v === 0 ? 'at least ' : 'at most ') + (makes + k) + ' made shots')
    return ranking(rng, 'A player made ' + makes + ' of ' + attempts + ' free throws and takes ' + extra + ' more. Model future shots as independent with success probability equal to their observed rate.',
      undefined, labels, events.map(e => sum(pmf.filter((_, k) => e(k)))), events.map(e => sum(dp.filter((_, k) => e(k)))),
      'Future makes follow a binomial distribution. Add the makes already recorded before comparing the three events.', [v, attempts, makes, extra, stops, v === 2 ? width : 0])
  }),
  family('outliers', 'Scatter plots and forecasts', (rng, d, v) => {
    if (d <= 3) return forecastRanking(rng, d, v, false)
    const points: [number, number][] = range(22 + d).map(i => [i + 1, rounded(2 + i * 1.2 + normal(rng) * 2)])
    const extras: [number, number][] = range(3).map(i => [points.length + i + 1, rounded(32 + i * 9 + rng.int(3, 17))])
    const combined = [...points, ...extras]
    const tests = (v === 0 ? range(5).map(i => i * 4 + 2) : v === 1 ? range(4).map(i => i * 4 + points.length - 7) : range(8).map(i => i * 5 + 1))
    const fits = [combined, points, combined.slice(4)]
    const labels = ['Fit using all points', 'Fit using only the main cloud', 'Fit excluding the first four main-cloud points']
    const score = (fit: (pts: [number, number][]) => (x: number) => number) => fits.map(pts => {
      const predict = fit(pts)
      return 1 / (1 + mean(tests.map(x => Math.abs(predict(x) - (0.8 + 1.2 * x)))) / 2)
    })
    return ranking(rng, 'The long-run benchmark is y = 0.8 + 1.2x. Rank the least-squares fits by closest to the benchmark, using mean absolute error at x = ' + tests.join(', ') + '.',
      plot('Input', 'Observed response', [
        { label: 'Main cloud', points, scatter: true }, { label: 'Outliers', points: extras, scatter: true },
        ...fits.map((pts, i) => ({ label: labels[i], points: [1, 39].map(x => [x, rounded(leastSquares(pts)(x))] as [number, number]) })),
      ]), labels, score(leastSquares), score(independentLine),
      'Fit the requested observations, then average the absolute prediction errors at the listed test inputs. Higher displayed percentages indicate smaller error.',
      [v, combined, tests], 0.018)
  }),
  family('score-distributions', 'Overlapping score distributions', (rng, d, v) => {
    const a = rng.int(49, 68), b = a + rng.int(-6, 9), sa = rng.int(4, 9), sb = rng.int(10, 18 + d)
    const k = rng.int(a - 6, a + 10), w = rng.int(3, 8)
    const visual = plot('Score', 'Density', [[a, sa], [b, sb]].map(([m, s], i) => ({
      label: letters[i], points: range(91).map(j => [j + 15, Math.exp(-(((j + 15 - m) / s) ** 2) / 2) / (s * Math.sqrt(2 * Math.PI))] as [number, number]),
    })))
    if (d <= 3) {
      const thresholds = [k, k, k + (v === 1 ? -2 : 2) * w]
      for (const x of new Set(thresholds)) visual.series.push({ label: String(x), points: [[x, 0], [x, 0.4 / sa]] })
      const groups = [[a, sa], [b, sb], [a, sa]]
      const chances = (norm: typeof cdf) => groups.map(([m, s], i) => {
        const below = norm((thresholds[i] - m) / s)
        return v === 1 || (v === 2 && i === 2) ? below : 1 - below
      })
      return ranking(rng, 'The curves show test scores for groups A and B. Pick a student at random from the group named in each statement.',
        visual, thresholds.map((t, i) => (i === 1 ? 'B' : 'A') + ' scores ' + (v === 1 || (v === 2 && i === 2) ? 'below ' : 'above ') + t),
        chances(cdf), chances(cdfIntegral), 'Compare the area under each curve on the requested side of the cutoff.',
        [v, a, b, sa, sb, thresholds], 0.15 - 0.02 * d)
    }
    const values = (norm: (z: number) => number) => {
      const A = (x: number) => norm((x - a) / sa), B = (x: number) => norm((x - b) / sb)
      return v === 0 ? [1 - A(k), 1 - B(k), norm((b - a) / Math.hypot(sa, sb))] :
        v === 1 ? [A(k + w) - A(k - w), B(k + w) - B(k - w), A(k) * B(k)] :
          [A(k - w) / A(k + w), B(k - w) / B(k + w), A(k - w) * B(k - w) / (A(k + w) * B(k + w))]
    }
    const labels = v === 0 ? ['A scores above ' + k, 'B scores above ' + k, 'B outscores A'] :
      v === 1 ? ['A scores within ' + w + ' of ' + k, 'B scores within ' + w + ' of ' + k, 'Both score below ' + k] :
        ['A scores below ' + (k - w) + ' given A scored below ' + (k + w), 'B scores below ' + (k - w) + ' given B scored below ' + (k + w),
          'Both score below ' + (k - w) + ' given both scored below ' + (k + w)]
    return ranking(rng, 'A and B are independent normal scores. A has mean ' + a + ' and standard deviation ' + sa + '; B has mean ' + b + ' and standard deviation ' + sb + '. Rank these events.',
      visual, labels, values(cdf), values(cdfIntegral),
      'Convert thresholds to z-scores. For two independent scores, use their product for joint events or add variances for the difference.',
      [v, a, b, sa, sb, k, v === 0 ? 0 : w])
  }),
  family('random-walk-particles', 'Two particles on a lattice', (rng, d, v) => {
    const n = d <= 3 ? rng.int(5, 7 + 3 * d) : rng.int(45 + d * 4, 80 + d * 5), a = rng.int(-6, 1), b = rng.int(2, 9)
    const thresholds = d <= 3 ? [a, b, a].map(x => x + rng.int(1, 5)) : [rng.int(3, 8), rng.int(9, 13), rng.int(4, 13)]
    const distances = [thresholds[0] - a, thresholds[1] - b, thresholds[2] - a]
    if (distances.some(k => k <= 0)) return null
    const hits = d <= 3 ? range(3).map(() => v === 1) : [v !== 1, v !== 0, v === 2]
    const diagonal = v === 2 && d >= 4
    const dp = (bound: number, ever: boolean) => {
      let row = new Map([[0, 1]])
      const moves: [number, number][] = diagonal ? [[1, 0.5], [-1, 0.5]] : [[1, 0.25], [0, 0.5], [-1, 0.25]]
      for (let i = 0; i < n; i++) {
        const next = new Map<number, number>()
        for (const [x, w] of row) for (const [step, p] of ever && x === bound ? [[0, 1]] as [number, number][] : moves) {
          const y = x + step
          next.set(y, (next.get(y) ?? 0) + w * p)
        }
        row = next
      }
      return sum([...row].filter(([x]) => x >= bound).map(([, p]) => p))
    }
    const exact = (bound: number, ever: boolean) => {
      const size = diagonal ? n : 2 * n
      const ways = range(size + 1).reduce((a, i) => {
        const x = (diagonal ? 2 : 1) * i - n
        return a + BigInt(Number(x >= bound) + Number(ever && x > bound)) * choose(size, i)
      }, 0n)
      return F(ways, 2n ** BigInt(size)).valueOf()
    }
    const axis = diagonal ? 'x + y' : 'x'
    const left = d <= 3 && v === 2
    return ranking(rng, 'Particles A and B start at (' + a + ', 0) and (' + b + ', 0). Each of ' + n + ' independent steps is equally likely to go north, east, south or west.',
      plot('x', 'y', [{ label: 'A', scatter: true, points: [[a, 0]] }, { label: 'B', scatter: true, points: [[b, 0]] }]),
      thresholds.map((k, i) => (i === 1 ? 'B' : 'A') + (hits[i] ? ' ever reaches ' : ' ends with ') + axis + (left ? ' ≤ ' + (k - 2 * distances[i]) : ' ≥ ' + k)),
      distances.map((k, i) => dp(k, hits[i])), distances.map((k, i) => exact(k, hits[i])),
      d <= 3 ? 'Both particles follow the same rule. The nearer the target is to its own starting point, the more likely the event.' :
        'Propagate step probabilities over the requested coordinate. For an ever-reaches event, keep a path in the absorbing state once it reaches the boundary.',
      [v, n, a, b, thresholds])
  }),
  family('information-network', 'Directed information network', (rng, d, v) => {
    const count = d <= 3 ? 4 + Math.min(1, d - 1) : 8
    const edges = range(count).map(i => rng.shuffle(range(count).filter(j => j !== i)).slice(0, rng.int(1, d <= 3 ? 2 : 3)).sort((a, b) => a - b))
    const start = rng.int(0, count - 1), t = rng.int(2, d <= 3 ? Math.max(2, d) : 5 + d)
    const labels = letters.slice(0, count)
    const targets = rng.shuffle(range(count)).slice(0, 3)
    const sets = targets.map((j, i) => v === 0 ? [j] : v === 1 ? [j, (j + 1) % count] : [j, (j + 2 + i) % count].filter((x, k, a) => a.indexOf(x) === k))
    let row = range(count).map(i => Number(i === start))
    for (let s = 0; s < t; s++) row = range(count).map(j => sum(row.map((p, i) => edges[i].includes(j) ? p / edges[i].length : 0)))
    const back = (set: number[]) => {
      let p = range(count).map(i => Number(set.includes(i)))
      for (let s = 0; s < t; s++) p = edges.map(next => mean(next.map(j => p[j])))
      return p[start]
    }
    return ranking(rng, 'A message starts at ' + letters[start] + '. At each step it picks uniformly among outgoing arrows. Rank its possible locations after ' + t + ' steps.',
      { type: 'graph', nodes: labels, edges },
      sets.map(s => 'At ' + s.map(i => labels[i]).join(' or ')),
      sets.map(s => sum(s.map(i => row[i]))), sets.map(back),
      'Split probability equally over outgoing edges at each step, then add the terminal probabilities for each event.', [v, edges, start, t, sets], 0.045)
  }),
  family('fund-returns', 'Investment fund return history', (rng, d, v) => {
    const drift = range(4).map(() => rng.int(-3, 12)), spreads = range(4).map(() => rng.int(5, 13 + d))
    const data = range(10).map(() => drift.map((m, i) => m + rng.int(-spreads[i], spreads[i])))
    if (d <= 3) {
      const target = rng.int(0, 8)
      const years = data.slice(0, 4 + 2 * d)
      const columns = v === 0 ? ['A', 'B', 'C', 'Index'] : ['A', 'B', 'C']
      return observedRanking(rng, d, 'Suppose next year repeats one of the years below, each equally likely.',
        table(['Year', ...columns], years.map((row, i) => [i + 1, ...columns.map((_, j) => row[j] + '%')])),
        range(3).map(i => 'Fund ' + letters[i] + [' beats the index', ' returns more than ' + target + '%', ' returns less than ' + target + '%'][v]),
        range(3).map(i => years.map(row => row[i])), (x, _, j) => v === 0 ? x > years[j][3] : v === 1 ? x > target : x < target,
        v === 0 ? 'Compare the fund to the index in the same row.' : 'Count the years each fund met the condition.')
    }
    const a = rng.shuffle(range(4)).slice(0, 3), threshold = rng.int(-6, 9)
    const years = v === 1 ? data.flatMap(x => data.map(y => [x, y])) : data.map(x => [x])
    const events = a.map(i => (rows: number[][]) => v === 0 ? rows[0][i] > rows[0][3] :
      v === 1 ? (100 + rows[0][i]) * (100 + rows[1][i]) >= (100 + threshold) * 100 : rows[0][i] < threshold)
    if (v === 0 && a.includes(3)) return null
    const [values, checks] = split(events.map(e => empirical(years, e)))
    return ranking(rng, 'Model each future year by sampling a whole historical row uniformly. For multiple future years, sample rows independently.',
      table(['Year', ...letters.slice(0, 4)], data.map((r, i) => [i + 1, ...r.map(x => x + '%')])),
      a.map(i => 'Fund ' + letters[i] + [' outperforms Fund D next year', ' compounds to at least ' + threshold + '% over two years', ' returns less than ' + threshold + '% next year'][v]),
      values, checks, 'Keep the four funds paired in each sampled year. For two-year returns, multiply the two gross returns and compare against the target.',
      [v, data, a, v === 0 ? 0 : threshold], 0.045)
  }),
  family('observed-dice', 'Nonstandard dice from sample rolls', (rng, d, v) => {
    const faces = range(3).map((i) => range(6).map(() => rng.int(1 + i, 4 + d + i)))
    const data = range(20).map(() => faces.map(die => rng.pick(die)))
    const k = rng.int(2, 7)
    if (d <= 3) {
      const rolls = data.slice(0, 4 + d * 2)
      return observedRanking(rng, d, 'Each die repeats one of its past rolls at random. Rank the chances on the next roll.',
        table(['Roll', 'A', 'B', 'C'], rolls.map((row, j) => [j + 1, ...row])),
        range(3).map(i => 'Die ' + letters[i] + ' shows ' + ['at least ' + k, 'less than ' + k, 'an even number'][v]),
        range(3).map(i => rolls.map(row => row[i])), x => v === 0 ? x >= k : v === 1 ? x < k : x % 2 === 0,
        'Count matching rolls in each column.')
    }
    const event = (i: number, x: number, y: number) => v === 0 ? x >= k : v === 1 ? x + y >= k + i + 4 : x > y
    const tallies = faces.map((_, i) => {
      const die = data.map(row => row[i]), other = v === 0 ? [0] : data.map(row => row[(i + 1) % 3])
      const all = die.flatMap(x => other.map(y => [x, y]))
      const [value] = empirical(all, ([x, y]) => event(i, x, y))
      const check = sum(range(12).map(x => die.filter(n => n === x).length * other.filter(y => event(i, x, y)).length)) / all.length
      return [value, check]
    })
    return ranking(rng, 'For each future die roll, draw uniformly from its recorded observations. Draw independently when an event compares two dice.',
      table(['Roll', ...letters.slice(0, 3)], data.map((r, i) => [i + 1, ...r])),
      range(3).map(i => ['Die ' + letters[i] + ' rolls at least ' + k, letters[i] + ' plus ' + letters[(i + 1) % 3] + ' totals at least ' + (k + i + 4),
        'Die ' + letters[i] + ' exceeds die ' + letters[(i + 1) % 3]][v]),
      ...split(tallies), 'Each recorded value is equally likely. Count qualifying outcomes in the resulting single-roll or two-roll sample space.',
      [v, data, v === 2 ? 0 : k])
  }),
  family('used-cars', 'Used-car price and model year', (rng, d, v) => {
    if (d <= 3) {
      const count = 4 + d
      const cut = rng.int(14, 23)
      const offsets = rng.shuffle([-6, 0, 6])
      const years = offsets.map(() => rng.shuffle(range(13)).slice(0, count).map(x => 2012 + x))
      const prices = years.map((row, i) => row.map(year => Math.max(1, cut + offsets[i] + (year - 2018) + rng.int(-4, 4))))
      const points = prices.map((row, i) => row.map((p, j): [number, number] => [years[i][j], p]))
      if (new Set(points.flat().map(p => p.join(','))).size < count * 3) return null
      return observedRanking(rng, d, 'Pick a listed car at random from each brand.',
        plot('Model year', 'Price ($k)', points.map((row, i) => ({ label: letters[i], points: row, scatter: true }))),
        range(3).map(i => 'Brand ' + letters[i] + [' costs over $' + cut + 'k', ' costs under $' + cut + 'k', ' is newer than 2018'][v]),
        v === 2 ? years : prices, x => v === 0 ? x > cut : v === 1 ? x < cut : x > 2018,
        'Each brand has the same number of listings. Count qualifying points of each color.')
    }
    const data = range(3).map((brand): [number, number][] => range(18 + d).map(() => {
      const year = rng.int(2008 + brand * 2, 2024)
      return [year, Math.max(1, 3 + (year - 2008) * (brand + 1) + rng.int(-5, 8))]
    }))
    const year = rng.int(2012, 2019), price = rng.int(12, 32)
    const all = data.flatMap((rows, brand) => rows.map(([x, y]) => ({ x, y, brand })))
    const [values, checks] = split(range(3).map(i => {
      const sample = all.filter(({ x, y, brand }) => v === 0 ? x >= year : v === 1 ? brand === i && x >= year : y >= price)
      return empirical(sample, row => v === 1 ? row.y >= price : row.brand === i)
    }))
    return ranking(rng, 'Sample uniformly from the plotted cars. Rank the conditional events.',
      plot('Model year', 'Price ($k)', data.map((points, i) => ({ label: 'Brand ' + letters[i], points, scatter: true }))),
      range(3).map(i => ['Brand ' + letters[i] + ' given year ≥ ' + year,
        'Price ≥ $' + price + 'k given brand ' + letters[i] + ' and year ≥ ' + year, 'Brand ' + letters[i] + ' given price ≥ $' + price + 'k'][v]),
      values, checks, 'Filter to the condition first, then divide the number of qualifying points by the size of the filtered set.',
      [v, data, v === 2 ? 0 : year, v === 0 ? 0 : price])
  }),
  family('round-robin', 'Football round-robin predictions', (rng, d, v) => {
    if (d <= 3) {
      const rows = range(3 + d).map(() => [rng.int(0, 4), rng.int(0, 4)])
      const a = rows.map(row => row[0]), b = rows.map(row => row[1])
      const outcomes = rows.map(([x, y]) => v === 0 ? Math.sign(x - y) : v === 1 ? x + y : x - y)
      const labels = [['A wins', 'Draw', 'B wins'], ['At least 4 goals', 'Exactly 3 goals', 'At most 2 goals'],
        ['A wins by 2 or more', 'The margin is at most 1', 'B wins by 2 or more']][v]
      return observedRanking(rng, d, 'Teams A and B have one match left. Assume they repeat the scores from the same randomly chosen opponent.',
        table(['Opponent', 'A goals', 'B goals'], a.map((n, i) => [letters[i + 2], n, b[i]])),
        labels, [outcomes, outcomes, outcomes], (x, i) => {
          const center = v === 1 ? 3 : 0, width = v === 2 ? 1 : 0
          return i === 0 ? x > center + width : i === 1 ? Math.abs(x - center) <= width : x < center - width
        }, 'Each opponent gives one possible scoreline. Count how many rows match each outcome.')
    }
    const strengths = range(6).map(() => rng.int(1, 4 + d))
    const data = range(6).flatMap(i => range(6).flatMap(j => i < j && (i !== 0 || j !== 1) ?
      [[i, j, rng.int(0, strengths[i]), rng.int(0, strengths[j])]] : []))
    const rates = range(2).map(i => (1 + sum(data.flatMap(row => row[0] === i ? [row[2]] : row[1] === i ? [row[3]] : []))) / 5)
    const goal = rng.int(2, 6)
    const events = [(a: number, b: number) => a > b, (a: number, b: number) => a === b, (a: number, b: number) => b > a,
      (a: number, b: number) => a + b >= goal, (a: number, b: number) => a > 0 && b > 0]
    const ix = [[0, 1, 2], [0, 3, 4], [2, 1, 3]][v]
    const labels = ['A wins', 'Match ends in a draw', 'B wins', 'At least ' + goal + ' goals in total', 'Both teams score']
    const [a, b] = rates
    const pmf = rates.map(r => range(31).map(k => poisson(r, k)))
    const values = ix.map(i => sum(pmf[0].map((p, k) => p * sum(pmf[1].filter((_, j) => events[i](k, j))))))
    const alt = [
      sum(pmf[0].map((p, k) => p * sum(pmf[1].slice(0, k)))),
      sum(pmf[0].map((p, k) => p * pmf[1][k])),
      sum(pmf[1].map((p, k) => p * sum(pmf[0].slice(0, k)))),
      1 - sum(range(goal).map(k => poisson(a + b, k))),
      (1 - Math.exp(-a)) * (1 - Math.exp(-b)),
    ]
    return ranking(rng, 'A and B have not played each other. Model their goals as independent Poisson draws. Each rate is (goals scored in the table + 1) / 5.',
      table(['Team 1', 'Team 2', 'Goals 1', 'Goals 2'], data.map(([i, j, a, b]) => [letters[i], letters[j], a, b])),
      ix.map(i => labels[i]), values, ix.map(i => alt[i]), 'Compute each team’s rate from its four recorded games. Sum the products of the goal probabilities for the qualifying outcomes.',
      [v, data, v === 0 ? 0 : goal])
  }),
  family('ant-populations', 'Ant population growth and volatility', (rng, d, v) => {
    if (d <= 3) {
      const days = 4 + 2 * d
      const changes = rng.shuffle([-2, 0, 2]).map(trend => range(days).map(() => trend + rng.int(-3, 3)))
      const series = changes.map((row, i) => {
        let size = rng.int(70, 90)
        const points: [number, number][] = [[0, size]]
        for (const [day, change] of row.entries()) points.push([day + 1, size += change])
        return { label: letters[i], points }
      })
      return observedRanking(rng, d, 'The plot tracks three ant colonies. Choose a day from 1 to ' + days + ' at random and compare it with the day before.',
        plot('Day', 'Colony size', series), series.map(s => s.label + [' grows', ' shrinks', ' grows by at least 2 ants'][v]),
        changes, x => v === 0 ? x > 0 : v === 1 ? x < 0 : x >= 2,
        'Follow the line one segment at a time. Count the days with the requested change.')
    }
    const drift = rng.int(1, 3), deviations = [1, 2 + d / 2, 4 + d], t = rng.int(3, 9)
    const history = deviations.map(sd => {
      const data = [rng.int(12, 30)]
      for (let i = 1; i <= 24; i++) data.push(rounded(data[i - 1] + drift + sd * normal(rng)))
      return data
    })
    const goal = rng.int(29, 96)
    const calc = (norm: (z: number) => number) => history.map((x, i) => {
      const mu = x.at(-1)! + drift * t, sd = deviations[i] * Math.sqrt(t)
      return v === 0 ? 1 - norm((goal - mu) / sd) : v === 1 ? norm((goal - mu) / sd) : 1 - norm(-drift * t / sd)
    })
    return ranking(rng, 'After day 24, each population index gets independent normal daily changes with mean ' + drift + ' and standard deviations ' +
      deviations.join(', ') + ' for A, B, C. Compare outcomes on day ' + (24 + t) + '.',
      plot('Day', 'Population index', history.map((row, i) => ({ label: letters[i], points: row.map((n, j) => [j, n] as [number, number]) }))),
      range(3).map(i => letters[i] + [' ends above ' + goal, ' ends below ' + goal, ' ends above its day 24 value'][v]),
      calc(cdf), calc(cdfIntegral), 'A sum of t independent daily changes adds their means and variances. Use each final mean and standard deviation to find the requested tail.',
      [v, history, drift, deviations, t, v === 2 ? 0 : goal], 0.035)
  }),
  family('insurance', 'Insurance claim forecasts', (rng, d, v) => {
    if (d <= 3) return forecastRanking(rng, d, v, true)
    const count = 24 + d
    const claims: [number, number][] = range(count).map(i => [i + 1, Math.max(0.1, rounded((i + 1) * 0.18 * Math.exp(normal(rng) * 0.35)))])
    const luxury: [number, number][] = range(5).map(() => [rng.int(14, count), rng.int(4, 19)])
    const data = [...claims, ...luxury]
    const tolerance = v === 0 ? rng.int(4, 30) / 10 : v === 1 ? rng.int(21, 83) / 10 : rng.int(5, 55) / 10
    const windows = [tolerance, rounded(tolerance * rng.pick([0.6, 0.8, 1.1, 1.3])), rounded(tolerance * rng.pick([0.65, 0.9, 1.2, 1.5]))]
    const sample = v === 0 ? claims : v === 1 ? luxury : data
    const predict = (fit: typeof leastSquares) => [fit(data), fit(data, true), () => mean(data.map(p => p[1]))]
    const score = (fit: typeof leastSquares) => predict(fit).map((f, i) => sample.filter(([x, y]) => Math.abs(f(x) - y) <= windows[i]).length / sample.length)
    return ranking(rng, 'Sample one ' + ['ordinary vehicle', 'luxury vehicle', 'vehicle'][v] + ' uniformly from the plot. Rank the chances that each predictor is within its stated margin of the recorded claim.',
      plot('Vehicle index', 'Claim ($k)', [{ label: 'Ordinary', points: claims, scatter: true }, { label: 'Luxury', points: luxury, scatter: true },
        ...predict(leastSquares).map((fit, i) => ({ label: ['MSE fit', 'MSLE fit', 'Mean baseline'][i], points: range(count).map(x => [x + 1, rounded(fit(x + 1))] as [number, number]) }))]),
      ['Squared-error fit', 'Squared log-error fit', 'Flat mean claim'].map((label, i) => label + ' is within $' + windows[i] + 'k'), score(leastSquares), score(independentLine),
      'The log fit minimizes squared error in log(1 + claim) before converting predictions back. Compare the absolute errors in original claim units for the requested group.',
      [v, claims, luxury, windows], 0.029)
  }),
  family('student-exams', 'Forecasts from five student exams', (rng, d, v) => {
    const data = range(d <= 3 ? 3 + d : 10).map(() => {
      const level = rng.int(53, 87)
      return range(5).map(() => Math.min(100, level + rng.int(-9 - d, 9 + d)))
    })
    const students = rng.shuffle(range(data.length)).slice(0, 4), target = rng.int(61, 84)
    const labels = students.slice(0, 3).map(i => 'Student ' + (i + 1) + [' scores at least ' + target, ' outscores student ' + (students[3] + 1),
      ' scores within 5 of ' + target][v])
    if (d <= 3) return observedRanking(rng, d, 'Suppose the class repeats one of these five exams, with identical scores. Each exam is equally likely.',
      table(['Student', ...range(5).map(i => 'Exam ' + (i + 1))], data.map((r, i) => [i + 1, ...r])),
      labels, students.slice(0, 3).map(i => data[i]),
      (x, _, j) => v === 0 ? x >= target : v === 1 ? x > data[students[3]][j] : Math.abs(x - target) <= 5,
      v === 1 ? 'Compare each student with student ' + (students[3] + 1) + ' on the same exam.' : 'Compare the five scores in each named row.')
    const [values, checks] = split(students.slice(0, 3).map(i => {
      const sample = v === 1 ? data[i].flatMap(x => data[students[3]].map(y => [x, y])) : data[i].map(x => [x, 0])
      return empirical(sample, ([x, y]) => v === 0 ? x >= target : v === 1 ? x > y : Math.abs(x - target) <= 5)
    }))
    return ranking(rng, 'Model each sixth exam score as an independent uniform draw from that student’s five past scores. Rank these events.',
      table(['Student', ...range(5).map(i => 'Exam ' + (i + 1))], data.map((r, i) => [i + 1, ...r])),
      labels, values, checks, 'For one student count eligible scores out of five. For a comparison count strict wins out of the 25 pairs.',
      [v, data, students.slice(0, v === 1 ? 4 : 3), v === 1 ? 0 : target])
  }),
]
