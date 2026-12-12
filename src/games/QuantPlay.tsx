import { ArrowDown, ArrowLeft, ArrowUp, CornerDownLeft, GripVertical, Minus, Plus, RotateCcw } from 'lucide-react'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import { canSubmit, tradeTotals } from '../engine/questions.ts'
import type { Book, Draft, Question } from '../engine/questions.ts'
import { goodsNames } from '../engine/orderbooks.ts'
import type { Answer, AttemptAction } from '../engine/session.ts'
import VisualBoard from './Visual.tsx'
import MathText from './MathText.tsx'

export function Goods({ type }: { type: number }) {
  return <span aria-hidden="true" className={'piece good-' + type} />
}

function OrderBoard({ question, positions, update, practice, locked }: { question: Book; positions: number[]; update: (x: number[]) => void; practice: boolean; locked: boolean }) {
  const totals = practice ? tradeTotals(question.cards, positions) : null
  const step = (i: number, amount: number) => update(positions.map((n, j) => j === i ? Math.max(-9999, Math.min(9999, n + amount)) : n))
  return <>
    <div className="order-grid" data-lots={question.cards.length}>
      {question.cards.map((card, i) => {
        if (!card) return <div key={i} className="order-empty" aria-hidden="true" />
        const quantity = card.goods.reduce((total, count) => total + count, 0)
        const label = card.goods.flatMap((qty, j) => qty ? [qty + ' ' + goodsNames[j] + (qty === 1 ? '' : 's')] : []).join(', ')
        const sell = positions[i] > 0 ? 'Undo buy' : 'Sell for'
        const buy = positions[i] < 0 ? 'Undo sell' : 'Buy for'
        const sellPrice = '$' + (positions[i] > 0 ? card.ask : card.bid)
        const buyPrice = '$' + (positions[i] < 0 ? card.bid : card.ask)
        const lot = ' · Lot ' + (i + 1) + ' · ' + label
        return <div className={'order-card ' + (positions[i] ? 'has-position' : '')} key={i}>
          <div className="order-art" role="img" aria-label={label + ', position ' + positions[i]}>
            <span className="lot-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <span className="position">{positions[i] > 0 ? '+' : ''}{positions[i]}</span>
            <div className="goods" data-size={quantity > 3 ? 'large' : quantity > 1 ? 'bundle' : 'single'}>{card.goods.flatMap((qty, j) => Array.from({ length: qty }, (_, k) => <Goods key={j + '-' + k} type={j} />))}</div>
          </div>
          <div className="quote-buttons">
            <button disabled={locked} onClick={() => step(i, -1)} aria-label={sell + ' ' + sellPrice + lot}>
              <span>{sell}</span><strong>{sellPrice}</strong>
            </button>
            <button disabled={locked} onClick={() => step(i, 1)} aria-label={buy + ' ' + buyPrice + lot}>
              <span>{buy}</span><strong>{buyPrice}</strong>
            </button>
          </div>
        </div>
      })}
    </div>
    {totals && <div className="practice-ledger">
      <span>Cash <strong>{totals.profit < 0 ? '−' : ''}{'$'}{Math.abs(totals.profit)}</strong></span>
      {totals.inventory.map((n, i) => <span key={i}>{goodsNames[i]} <strong>{n}</strong></span>)}
    </div>}
  </>
}

const displayPoints = (n: number) => new Intl.NumberFormat('en', { maximumFractionDigits: 4 }).format(n)

export function Solution({ q, answer }: { q: Question; answer: Answer }) {
  let response = 'Skipped'
  const draft = answer.draft
  if (draft?.kind === 'choice' && q.kind === 'choice') response = q.options.find(x => x.key === draft.value)?.label ?? draft.value
  if (draft?.kind === 'interval') response = '[' + draft.lower + ', ' + draft.upper + ']'
  if (draft?.kind === 'ranking' && q.kind === 'ranking') response = draft.order.map(id => q.options.find(x => x.key === id)?.label).join(' → ')
  if (draft?.kind === 'book' && q.kind === 'book') {
    const { inventory, profit } = tradeTotals(q.cards, draft.positions)
    response = 'Cash ' + (profit < 0 ? '−' : '') + '$' + Math.abs(profit) + ', inventory ' + inventory.map((n, i) => goodsNames[i] + ' ' + n).join(', ')
  }
  return <div className={'solution solution-' + answer.state}>
    <p className="result-tag">{answer.state === 'correct' ? 'Correct' : answer.state === 'wrong' ? 'Incorrect' : 'Skipped'} · {displayPoints(answer.points)} {Math.abs(answer.points) === 1 ? 'point' : 'points'}</p>
    {draft && <p><strong>Your response</strong> <MathText value={response} /></p>}
    {q.kind === 'book' && <div className="table-scroll"><table>
      <thead><tr><th>Lot</th><th>Contents</th><th>Sell</th><th>Buy</th><th>Position</th></tr></thead>
      <tbody>{q.cards.map((card, i) => card && <tr key={i}>
        <td>{i + 1}</td><td>{card.goods.flatMap((n, j) => n ? [n + ' × ' + goodsNames[j]] : []).join(' + ')}</td>
        <td>${card.bid}</td><td>${card.ask}</td><td>{draft?.kind === 'book' ? draft.positions[i] : 0}</td>
      </tr>)}</tbody>
    </table></div>}
    {q.kind === 'choice' && <p><strong>Answer</strong> <MathText value={q.options.find(x => x.key === q.truth)?.label ?? q.truth} /></p>}
    <ol>{q.explanation.map((line, i) => <li key={i}><MathText value={line} /></li>)}</ol>
  </div>
}

export default memo(function QuantPlay({ q, draft, answer, practice, canGoBack, act }: { canGoBack: boolean; q: Question; draft: Draft; answer?: Answer; practice: boolean; act: (a: AttemptAction) => void }) {
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const rankingList = useRef<HTMLOListElement>(null)
  const choices = useRef<HTMLDivElement>(null)
  const locked = answer !== undefined
  const footer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (locked) footer.current?.scrollIntoView({ block: 'nearest' })
  }, [locked])
  const submittable = canSubmit(q, draft)
  const invalidBounds = !locked && q.kind === 'interval' && draft.kind === 'interval' && draft.lower !== '' && draft.upper !== '' && !submittable
  const update = (next: Draft) => act({ type: 'draft', draft: next })
  useLayoutEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.closest('a, select, textarea, summary, [contenteditable], .notice, .run-controls')) return
      if (event.key === 'Enter' && (!target?.closest('button') || target.matches('.choice[aria-pressed="true"]'))) {
        if (locked || submittable) {
          event.preventDefault()
          act({ type: locked ? 'next' : 'submit' })
        }
      } else if (!locked && q.kind === 'choice' && !q.typed && !target?.matches('input')) {
        const key = event.key.toUpperCase()
        const index = /^[1-5]$/.test(key) ? Number(key) - 1 : key.charCodeAt(0) - 65
        const option = key.length === 1 ? q.options[index] : undefined
        if (option) {
          event.preventDefault()
          act({ type: 'draft', draft: { kind: 'choice', value: option.key } })
          choices.current?.querySelectorAll('button')[index]?.focus({ preventScroll: true })
        }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [act, locked, q, submittable])
  const move = (order: string[], from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= order.length) return
    const next = [...order]
    next.splice(to, 0, next.splice(from, 1)[0])
    update({ kind: 'ranking', order: next })
  }
  const moveWithButton = (order: string[], from: number, to: number) => {
    move(order, from, to)
    window.requestAnimationFrame(() => {
      rankingList.current?.children[to]?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    })
  }
  const rankAt = (x: number, y: number) => {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-rank]')
    return row && rankingList.current?.contains(row) ? Number(row.dataset.rank) : null
  }
  return <section className={'question question-' + q.kind} aria-label="Question">
    {q.kind !== 'book' && <h2 data-length={q.prompt.length > 140 ? "long" : q.prompt.length > 80 ? "medium" : "short"}><MathText value={q.prompt} /></h2>}
    {q.visual && <VisualBoard visual={q.visual} />}
    {q.kind === 'choice' && draft.kind === 'choice' && (q.typed ?
      <label className="typed-answer">Your answer<input autoComplete="off" value={draft.value} maxLength={64} disabled={locked}
        onChange={e => update({ kind: 'choice', value: e.target.value })} /></label> :
      <div className="choices" ref={choices} role="group" aria-label="Answer choices">{q.options.map((o, i) => <button key={o.key} className="choice"
        type="button" disabled={locked} aria-pressed={o.key === draft.value} onClick={() => update({ kind: 'choice', value: o.key })}>
        <span className="choice-key">{i + 1}</span><span className="choice-label"><MathText value={o.label} /></span>
      </button>)}</div>)}
    {q.kind === 'ranking' && draft.kind === 'ranking' && <div className="ranking">
      <p className="list-label">Most likely</p>
      <ol ref={rankingList}>{draft.order.map((id, i) => {
        const label = q.options.find(o => o.key === id)?.label
        return <li key={id} data-rank={i} data-drag={drag?.from === i ? 'source' : drag?.to === i ? 'target' : undefined}>
          <div className="rank-grip" data-locked={locked} aria-hidden="true"
            onPointerDown={e => {
              if (locked || e.button !== 0 || !e.isPrimary) return
              e.currentTarget.setPointerCapture(e.pointerId)
              setDrag({ from: i, to: i })
            }}
            onPointerMove={e => {
              if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return
              const to = rankAt(e.clientX, e.clientY)
              if (to !== null && to !== drag.to) setDrag({ from: drag.from, to })
            }}
            onPointerUp={e => {
              const to = rankAt(e.clientX, e.clientY)
              if (!locked && drag && to !== null && e.currentTarget.hasPointerCapture(e.pointerId)) move(draft.order, drag.from, to)
              setDrag(null)
            }}
            onLostPointerCapture={() => setDrag(null)}><GripVertical size={18} /></div><span><MathText value={label ?? id} /></span>
          <div className="rank-actions">
            <button className="icon-button" type="button" aria-label={'Move up · ' + label} disabled={locked || i === 0} onClick={() => moveWithButton(draft.order, i, i - 1)}><ArrowUp size={18} /></button>
            <button className="icon-button" type="button" aria-label={'Move down · ' + label} disabled={locked || i === draft.order.length - 1}
              onClick={() => moveWithButton(draft.order, i, i + 1)}><ArrowDown size={18} /></button>
          </div>
        </li>
      })}</ol>
      <p className="list-label">Least likely</p>
    </div>}
    {q.kind === 'book' && draft.kind === 'book' && <OrderBoard question={q} positions={draft.positions}
      update={positions => update({ kind: 'book', positions })} practice={practice} locked={locked} />}
    {locked && <Solution q={q} answer={answer} />}
    <div ref={footer} className="question-footer">
      {q.kind === 'interval' && draft.kind === 'interval' && <div className="bounds">
        {(['lower', 'upper'] as const).map(key => {
          const name = key === 'lower' ? 'Lower bound' : 'Upper bound'
          const value = draft[key]
          const change = (next: string) => { if (/^\d{0,16}$/.test(next)) update({ ...draft, [key]: next }) }
          const bump = (n: number) => change(String(Math.max(0, Math.min(q.max ?? Number.MAX_SAFE_INTEGER, Number(value) + n))))
          return <div key={key}><label htmlFor={key + '-bound'}>{name}</label>
            <div className="number-stepper">
              <button className="icon-button" aria-label={'Decrease ' + name.toLowerCase()} disabled={locked} onClick={() => bump(-1)}><Minus size={17} /></button>
              <input id={key + '-bound'} inputMode="numeric" value={value} placeholder="0" disabled={locked}
                aria-invalid={invalidBounds} aria-describedby={invalidBounds ? 'bound-error' : undefined} onChange={e => change(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault()
                    bump(e.key === 'ArrowUp' ? 1 : -1)
                  }
                }} />
              <button className="icon-button" aria-label={'Increase ' + name.toLowerCase()} disabled={locked} onClick={() => bump(1)}><Plus size={17} /></button>
            </div>
          </div>
        })}
      </div>}
      <div className="actions">
        {locked ? <button className="primary" onClick={() => act({ type: 'next' })}>Next</button> : <>
          {canGoBack && <button className="secondary" onClick={() => act({ type: 'back' })}><ArrowLeft size={16} /> Back</button>}
          {q.kind === 'book' && draft.kind === 'book' && <button className="secondary" onClick={() => update({ kind: 'book', positions: draft.positions.map(() => 0) })}><RotateCcw size={16} /> Reset</button>}
          <button className="secondary" onClick={() => act({ type: 'skip' })}>Skip</button>
          <button className="primary" disabled={!submittable} onClick={() => act({ type: 'submit' })}>Submit <CornerDownLeft aria-hidden="true" size={17} /></button>
        </>}
      </div>
    </div>
    {invalidBounds && draft.kind === 'interval' && <p id="bound-error" className="bound-error">
      {Number(draft.lower) > Number(draft.upper) ? 'Upper bound is below the lower bound.' : 'Bounds are outside the allowed range.'}
    </p>}
  </section>
})
