import { useEffect, useId, useRef, useState } from 'react'
import MathText from './MathText.tsx'
import type { PlotSeries, Visual } from '../engine/questions.ts'

const colors = ['--chart-teal', '--chart-rust', '--chart-violet', '--chart-green', '--chart-ochre'].map(color => 'var(' + color + ')')
const linePatterns = [undefined, '8 4', '2 4', '12 3 2 3', '5 3']
const pips = [
  [[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]],
  [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
]

export function Die({ value }: { value: number }) {
  return <svg viewBox="0 0 30 30" role="img" aria-label={'Die showing ' + value}>
    <rect x="1" y="1" width="28" height="28" rx="5" fill="#fff" stroke="#a8b8c0" />
    {pips[value - 1]?.map(([x, y]) => <circle key={x + '-' + y} cx={7 + x * 8} cy={7 + y * 8} r="2.1" fill="#15353e" />)}
  </svg>
}

type PlotData = Extract<Visual, { type: 'plot' }>

function axis(values: number[], maxSteps: number) {
  let min = Math.min(...values), max = Math.max(...values)
  if (min === max) { min--; max++ }
  const raw = Math.max(values.every(Number.isInteger) ? 1 : 0, (max - min) / maxSteps)
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 3, 4, 5, 10].find(n => n * magnitude >= raw) ?? 10) * magnitude
  const first = Math.ceil(min / step)
  const ticks = Array.from({ length: Math.floor(max / step) - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(6)))
  return { ticks, position: (value: number) => (value - min) / (max - min) }
}

function Marker({ index, x, y }: { index: number; x: number; y: number }) {
  if (index === 1) return <rect x={x - 4} y={y - 4} width="8" height="8" />
  if (index === 2) return <path d={'M' + x + ' ' + (y - 5) + 'l5 9h-10z'} />
  return <circle cx={x} cy={y} r="4" />
}

function PlotKey({ series, index }: { series: PlotSeries; index: number }) {
  const color = colors[index]
  return <span><svg width="28" height="14" aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }}>
    {!series.scatter && <path d="M0 7H28" fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={linePatterns[index % linePatterns.length]} />}
    {showMarkers(series) && <g fill={color}><Marker index={index} x={14} y={7} /></g>}
  </svg>{series.label}</span>
}

function showMarkers({ scatter, points }: PlotSeries) {
  return scatter || (points.length > 2 && points.length <= 12)
}

function PlotTable({ visual }: { visual: PlotData }) {
  // Retain repeated observations at identical coordinates for counting questions.
  const rows = new Map<number, number[][]>()
  for (const [i, series] of visual.series.entries()) for (const [x, y] of series.points) {
    if (!rows.has(x)) rows.set(x, visual.series.map(() => []))
    rows.get(x)![i].push(y)
  }
  return <details className="chart-data"><summary>View plot data</summary>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Plot data" style={{ maxHeight: '18rem' }}>
      <table aria-label={visual.y + ' by ' + visual.x}>
        <thead><tr><th scope="col">{visual.x}</th>{visual.series.map(s => <th key={s.label} scope="col">{s.label}</th>)}</tr></thead>
        <tbody>{[...rows].sort(([a], [b]) => a - b).map(([x, cells]) => <tr key={x}>
          <th scope="row">{x}</th>{cells.map((values, i) => <td key={i}>
            {values.length ? values.map(value => Number(value.toPrecision(6))).join(', ') : '—'}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </details>
}

function Plot({ visual }: { visual: PlotData }) {
  const ref = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(650)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const all = visual.series.flatMap(series => series.points)
  const height = Math.max(215, Math.min(288, width * 0.5))
  const left = 73, right = width - 23, top = 16, bottom = height - 49
  const xs = all.map(p => p[0])
  const xSpacing = Math.max(...xs) >= 1000 ? 46 : 30
  const xAxis = axis(xs, Math.max(3, Math.floor((right - left) / xSpacing)))
  const yAxis = axis(all.map(p => p[1]), 6)
  const X = (x: number) => left + xAxis.position(x) * (right - left)
  const Y = (y: number) => bottom - yAxis.position(y) * (bottom - top)
  const middle = (top + bottom) / 2
  return <>
    <div className="chart-scroll"><svg ref={ref} className="plot" viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={visual.y + ' by ' + visual.x}>
      {yAxis.ticks.map(y => <g key={y}>
        <line x1={left} x2={right} y1={Y(y)} y2={Y(y)} className="gridline" />
        <text x={left - 9} y={Y(y) + 4} textAnchor="end">{y}</text>
      </g>)}
      {xAxis.ticks.map(x => <text key={x} x={X(x)} y={bottom + 20} textAnchor="middle">{x}</text>)}
      <path d={'M' + left + ' ' + top + 'V' + bottom + 'H' + right} className="axis" />
      {visual.series.map(({ label, points, scatter }, i) => !scatter &&
        <polyline key={label} points={points.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')} fill="none" stroke={colors[i]}
          strokeDasharray={linePatterns[i % linePatterns.length]} strokeWidth="2.5" strokeLinejoin="round" />)}
      {visual.series.map((series, i) => showMarkers(series) &&
        <g key={series.label} fill={colors[i]} stroke="var(--well)" strokeWidth="1">
          {series.points.map(([x, y], j) => <g key={j}>
            <title>{series.label + ' · ' + x + ', ' + y}</title><Marker index={i} x={X(x)} y={Y(y)} />
          </g>)}
        </g>)}
      <text x={(left + right) / 2} y={height - 5} textAnchor="middle">{visual.x}</text>
      <text x="16" y={middle} transform={'rotate(-90 16 ' + middle + ')'} textAnchor="middle">{visual.y}</text>
    </svg></div>
    <div className="chart-legend">{visual.series.map((s, i) => <PlotKey key={s.label} series={s} index={i} />)}</div>
    <PlotTable visual={visual} />
  </>
}

function Route({ visual }: { visual: Extract<Visual, { type: 'path' }> }) {
  const minX = Math.min(...visual.points.map(p => p[0])), maxX = Math.max(...visual.points.map(p => p[0]))
  const maxY = Math.max(...visual.points.map(p => p[1]))
  const step = Math.min(13, 420 / Math.max(12, maxX - minX), 240 / Math.max(12, maxY))
  const width = Math.max(230, (maxX - minX) * step + 66)
  const X = (x: number) => width / 2 + (x - (maxX + minX) / 2) * step
  const Y = (y: number) => 64 + y * step
  const points = visual.points.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')
  const [endX, endY] = visual.points.at(-1)!
  const ruler = 4 * visual.scale + ' ' + visual.unit
  const legs = visual.points.slice(1).map(([x, y], i) => {
    const [a, b] = visual.points[i]
    return (x === a ? 'down ' : x > a ? 'right ' : 'left ') + (Math.abs(x - a) + Math.abs(y - b)) / 4
  })
  return <svg className="route" viewBox={'0 0 ' + width + ' ' + (Y(maxY) + 30)} role="img"
    aria-label={'Scale bar spans ' + ruler + '. Route in scale bars, from start to end, ' + legs.join(', ')}>
    <path d={'M10 11v10m0 -5h' + step * 4 + 'm0 -5v10'} fill="none" stroke="currentColor" strokeWidth="1.5" />
    <text x={18 + step * 4} y="20">{ruler}</text>
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
    <circle cx={X(0)} cy={Y(0)} r="5" fill={colors[0]} />
    <rect x={X(endX) - 5} y={Y(endY) - 5} width="10" height="10" fill={colors[1]} />
    <text x={X(0)} y={Y(0) - 12} textAnchor="middle">Start</text>
    <text x={X(endX)} y={Y(endY) + 21} textAnchor="middle">End</text>
  </svg>
}

function Network({ visual }: { visual: Extract<Visual, { type: 'graph' }> }) {
  const arrowId = useId()
  const points = visual.nodes.map((_, i) => {
    const a = 2 * Math.PI * i / visual.nodes.length - Math.PI / 2
    return [165 + 120 * Math.cos(a), 153 + 105 * Math.sin(a)]
  })
  return <>
    <svg className="network" viewBox="0 0 330 306" role="img" aria-label="Directed network of locations">
      <defs><marker id={arrowId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M0 0L10 5L0 10Z" fill={colors[0]} />
      </marker></defs>
      {visual.edges.flatMap((nodes, i) => nodes.map(j => {
        const [x, y] = points[i], [a, b] = points[j], l = Math.hypot(a - x, b - y)
        const dx = (a - x) / l, dy = (b - y) / l
        return <path key={i + '-' + j} d={'M' + (x + dx * 17) + ' ' + (y + dy * 17) + 'Q' +
          ((x + a) / 2 - 18 * dy) + ' ' + ((y + b) / 2 + 18 * dx) + ' ' + (a - dx * 22) + ' ' + (b - dy * 22)}
          stroke={colors[0]} strokeWidth="1.7" fill="none" markerEnd={'url(#' + arrowId + ')'} />
      }))}
      {visual.nodes.map((name, i) => <g key={name}><circle cx={points[i][0]} cy={points[i][1]} r="17" fill="var(--surface)" stroke={colors[0]} strokeWidth="1.5" />
        <text x={points[i][0]} y={points[i][1] + 5} textAnchor="middle" fill="currentColor">{name}</text></g>)}
    </svg>
    <details className="chart-data"><summary>View outgoing links</summary>
      {visual.edges.map((edges, i) => <p key={i}>{visual.nodes[i]} → {edges.map(j => visual.nodes[j]).join(', ')}</p>)}
    </details>
  </>
}

export default function VisualBoard({ visual }: { visual: Visual }) {
  return <div className={'visual visual-' + visual.type + '-board'}>
    {visual.type === 'table' && <div className="table-scroll" tabIndex={0} role="region" aria-label="Question data"><table aria-label="Question data table">
      <thead><tr>{visual.headers.map((x, i) => <th key={i} scope="col">{x}</th>)}</tr></thead>
      <tbody>{visual.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}
        className={visual.highlight?.[0] === i && visual.highlight[1] === j ? 'highlight' : undefined}>
        {visual.highlight?.[0] === i && visual.highlight[1] === j && <span className="sr-only">Highlighted value </span>}<MathText value={cell} />
      </td>)}</tr>)}</tbody>
    </table></div>}
    {visual.type === 'plot' && <Plot visual={visual} />}
    {visual.type === 'graph' && <Network visual={visual} />}
    {visual.type === 'path' && <Route visual={visual} />}
    {visual.type === 'grid' && <div className={'visual-grid ' + visual.style} style={{ gridTemplateColumns: 'repeat(' + visual.columns + ', minmax(0, 1fr))' }}>
      {visual.cells.map((cell, i) => <div key={i} className="visual-cell" style={visual.offsets ? { transform: 'translate(' + visual.offsets[i][0] / 2 + 'px,' + visual.offsets[i][1] / 2 + 'px)' } : undefined}>
        {visual.style === 'dice' ? <Die value={Number(cell)} /> :
          visual.style === 'coins' ? <span className="coin" role="img" aria-label={cell === 'H' ? 'Heads' : 'Tails'}>{cell}</span> :
            visual.style === 'shapes' ? <span className={'shape shape-' + cell} role="img" aria-label={String(cell)} /> : <MathText value={cell} />}
      </div>)}
    </div>}
  </div>
}
