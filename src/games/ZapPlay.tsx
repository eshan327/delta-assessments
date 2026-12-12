import MathText from './MathText.tsx'
import { ArrowLeft, ArrowRight, Flame, Plus, RotateCcw, Undo2, Wallet } from 'lucide-react'
import { useEffect, useId, useMemo } from 'react'
import { sum } from '../engine/core.ts'
import { attributes, boxTiles, compatible, operators, towerBoard, visibleDigit, zapDeadline } from '../engine/zap.ts'
import type { Round, Towers, ZapAction, ZapState } from '../engine/zap.ts'

const blockColors = ['teal', 'ochre', 'indigo', 'rose', 'sage']
const figureColors = ['#208390', '#bb563b', '#6853aa', '#d4a439']

export function TowerRow({ board, source, choose }: { board: Towers; source?: number | null; choose?: (i: number) => void }) {
  return <div className="towers" style={{ gridTemplateColumns: 'repeat(' + board.length + ', 1fr)' }}>{board.map((tower, i) => {
    const stack = <><div className="tower-stack">{[...tower].reverse().map((block, j) => <span key={j} className={'block ' + blockColors[block]}>
      <span aria-hidden="true">{String.fromCharCode(65 + block)}</span>
    </span>)}</div><span className="tower-name">{i + 1}</span></>
    const label = 'Tower ' + (i + 1) + ', bottom to top: ' + (tower.map(b => blockColors[b] + ' ' + String.fromCharCode(65 + b)).join(', ') || 'empty')
    return choose ? <button type="button" key={i} className="tower" aria-label={label} aria-pressed={source === i} data-tower={i} onClick={() => choose(i)}>{stack}</button> :
      <div key={i} className="tower" role="img" aria-label={label}>{stack}</div>
  })}</div>
}

export function Figure({ selection }: { selection: number[] }) {
  const patternId = useId()
  const [shape, color, pattern = 0, border = 0, mark = 0, direction = 0] = selection
  const paths = ['M80 24a56 56 0 1 0 0 112 56 56 0 0 0 0-112', 'M29 29H131V131H29Z', 'M80 19 139 133H21Z', 'M80 17 143 80 80 143 17 80Z']
  const fill = figureColors[color]
  return <svg className="figure-art" viewBox="0 0 160 160" role="img" aria-label={selection.map((value, i) => attributes[i].values[value]).join(', ')}>
    <defs><pattern id={patternId} width="14" height="14" patternUnits="userSpaceOnUse">
      <rect width="14" height="14" fill={fill} />
      {pattern === 1 && <path d="M-2 2 2-2m-2 14 14-14m-2 14 4-4" stroke="#f7f8f6" opacity=".65" strokeWidth="3" />}
      {pattern === 2 && <circle cx="5" cy="5" r="2.6" fill="#f7f8f6" opacity=".75" />}
      {pattern === 3 && <path d="M0 6H14M6 0V14" stroke="#f7f8f6" opacity=".75" strokeWidth="2" />}
    </pattern></defs>
    <g transform={'rotate(' + direction * 90 + ' 80 80)'}>
      <path d={paths[shape]} fill={pattern ? 'url(#' + patternId + ')' : fill} stroke="var(--ink)" strokeWidth={border === 1 ? 8 : 2}
        strokeDasharray={border === 2 ? '8 5' : undefined} />
      {border === 3 && <path d={paths[shape]} fill="none" transform="translate(8 8) scale(.9)" stroke="#f7f8f6" strokeWidth="2" />}
      {selection.length === 6 && <path d="m74 46 6-6 6 6" fill="none" stroke="#fff" strokeWidth="3" />}
      {mark === 1 && <path d="M67 80h26m-13-13v26" stroke="#fff" strokeWidth="4" />}
      {mark === 2 && <circle cx="80" cy="80" r="13" fill="none" stroke="#fff" strokeWidth="4" />}
      {mark === 3 && <path d="m80 64 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="#fff" />}
    </g>
  </svg>
}

function RapidButtons({ names, available = true, act }: { names: [string, string]; available?: boolean; act: (a: ZapAction) => void }) {
  return <div className="rapid-buttons">
    <button className="secondary" disabled={!available} onClick={() => act({ type: 'answer', index: 0 })}><ArrowLeft size={19} />{names[0]}</button>
    <button className="secondary" disabled={!available} onClick={() => act({ type: 'answer', index: 1 })}>{names[1]}<ArrowRight size={19} /></button>
  </div>
}

export default function ZapPlay({ round, state, elapsed, practice, act }: {
  round: Round; state: ZapState; elapsed: number; practice: boolean; act: (a: ZapAction) => void
}) {
  const work = state.work, age = Math.max(0, elapsed - state.onset)
  const last = state.entries.at(-1)
  const delay = round.game === 'digit' ? round.exposure : round.game === 'shapeshift' ? round.delay : 0
  const ready = age >= delay
  const deadline = zapDeadline(round)
  const remaining = ready ? Math.max(0, (deadline - age) / (deadline - delay)) : 1 - age / delay
  const candidates = useMemo(() => practice && round.game === 'figure-it-out' && work.kind === 'figure' && work.guesses.length > 0 ?
    compatible(round.domains, work.guesses) : null, [practice, round, work])
  const tiles = round.game === 'number-box' && work.kind === 'box' ? boxTiles(round, work) : []
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof HTMLElement && event.target.closest('a, input, select, textarea, [contenteditable], .notice, .run-controls'))) return
      if (round.game === 'code-compare' && /^[1-4]$/.test(event.key)) {
        event.preventDefault()
        act({ type: 'answer', index: Number(event.key) - 1 })
      }
      if (((round.game === 'shapeshift' && ready) || round.game === 'the-switch') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        act({ type: 'answer', index: event.key === 'ArrowLeft' ? 0 : 1 })
      }
      if (round.game === 'digit' && work.kind === 'digit' && ready) {
        if (/^\d$/.test(event.key)) act({ type: 'digit', value: work.value + event.key })
        if (event.key === 'Backspace') { event.preventDefault(); act({ type: 'digit', value: work.value.slice(0, -1) }) }
        if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) act({ type: 'submit-digit' })
      }
      if (round.game === 'skyscrapers' && /^[1-3]$/.test(event.key)) act({ type: 'tower', index: Number(event.key) - 1 })
      if (round.game === 'balloon' && /^[pc]$/i.test(event.key)) act({ type: event.key.toLowerCase() === 'p' ? 'pump' : 'collect' })
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [act, ready, round, work])

  return <section className="question zap-question" aria-label="Game board">
    {Number.isFinite(deadline) && <div className="trial-meter" role="meter" data-waiting={!ready} aria-label={ready ? 'Response time remaining' : 'Time before recall or response'} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(remaining * 100)}><div style={{ width: remaining * 100 + '%' }} /></div>}
    {round.game === 'skyscrapers' && work.kind === 'towers' && <>
      <p className="board-instruction" role="status">{work.source === null ? 'Select a tower to lift its top block.' : 'Tower ' + (work.source + 1) + ' selected. Choose a destination.'}</p>
      <div className="tower-panels">
        <div><h3>Your towers</h3><TowerRow board={towerBoard(round, work)} source={work.source} choose={index => act({ type: 'tower', index })} /></div>
        <div><h3>Target</h3><TowerRow board={round.goal} /></div>
      </div>
      <div className="question-footer"><span>{work.moves.length} {work.moves.length === 1 ? 'move' : 'moves'}{practice ? ' · ' + round.optimal.length + ' optimal' : ''}</span><div className="actions">
        <button className="secondary" onClick={() => act({ type: 'undo' })} disabled={!work.moves.length}><Undo2 size={17} /> Undo</button>
        <button className="secondary" onClick={() => act({ type: 'reset' })}><RotateCcw size={17} /> Reset</button>
      </div></div>
    </>}
    {round.game === 'balloon' && work.kind === 'balloon' && <>
      <div className="balloon-stats">
        <span>Round <strong>{'$'}{work.pumps * round.reward}</strong></span>
        <span>Bank <strong>{'$'}{sum(state.entries.map(e => e.earned ?? 0))}</strong></span>
        <span>Per pump <strong>{'$'}{round.reward}</strong></span>
        {round.penalty > 0 && <span>Burst penalty <strong>−{'$'}{round.penalty}</strong></span>}
        {practice && <span>Burst range <strong>{round.minimum}–{round.maximum}</strong></span>}
      </div>
      <div className="balloon-stage"><div className="piece balloon-art" role="img" aria-label={'Balloon after ' + work.pumps + ' pumps'}
        style={{ transform: 'scale(' + (0.68 + work.pumps * 0.72 / round.maximum) + ')' }} /></div>
      <div className="balloon-actions"><button className="secondary" disabled={!work.pumps} onClick={() => act({ type: 'collect' })}><Wallet size={18} aria-hidden="true" /> Collect <kbd aria-hidden="true">C</kbd></button>
        <button className="primary" onClick={() => act({ type: 'pump' })}><Plus size={18} aria-hidden="true" /> Pump <kbd aria-hidden="true">P</kbd></button></div>
      <p className="balloon-feedback" role="status">{last?.note}</p>
    </>}
    {round.game === 'grill-master' && work.kind === 'grill' && <>
      <div className="grill">{Array.from({ length: Math.max(1, ...round.items.map(x => x.lane + 1)) }, (_, lane) => {
        const i = round.items.findIndex((item, i) => item.lane === lane && !work.acted.includes(i) && item.spawn <= elapsed && item.leave > elapsed)
        const item = round.items[i], label = !item ? 'Waiting' : elapsed < item.ready ? 'Raw' : elapsed < item.burnt ? 'Cooked' : 'Burnt'
        const progress = !item ? 0 : (elapsed - item.spawn) / (item.leave - item.spawn) * 100
        return <button className={'grill-item ' + label.toLowerCase()} key={lane} disabled={!item} data-cook={i}
          aria-label={'Grill ' + (lane + 1) + ', ' + label} onClick={() => act({ type: 'grill', index: i })}>
          <span className="piece steak" aria-hidden="true" />
          <span>{label === 'Cooked' ? 'Cooked · Remove' : label}</span>
          <span className="cook-meter"><span style={{ left: !item ? 0 : (item.ready - item.spawn) / (item.leave - item.spawn) * 100 + '%',
            width: !item ? 0 : (item.burnt - item.ready) / (item.leave - item.spawn) * 100 + '%' }} />
            <i style={{ left: progress + '%' }} /></span>
        </button>
      })}</div>
      <p><Flame size={16} aria-hidden="true" /> {state.entries.filter(e => e.state === 'correct').length} cooked · {state.entries.filter(e => e.state === 'wrong').length} errors</p>
    </>}
    {round.game === 'figure-it-out' && work.kind === 'figure' && <>
      <div className="figure-builder"><div><Figure selection={work.selection} /></div><div className="attribute-grid">
        {round.domains.map((n, i) => <div role="group" key={i} aria-label={attributes[i].name}>
          <span>{attributes[i].name}</span>
          <div>{attributes[i].values.slice(0, n).map((value, j) =>
            <button type="button" className="secondary" key={value} aria-pressed={work.selection[i] === j}
              onClick={() => act({ type: 'attribute', index: i, value: j })}>
              {i === 1 && <i style={{ backgroundColor: figureColors[j] }} />}{value}
            </button>)}</div>
        </div>)}
      </div></div>
      <div className="question-footer"><span>{work.guesses.length} {work.guesses.length === 1 ? 'guess' : 'guesses'}{candidates === null ? '' : ' · ' + candidates + ' possibilities'}</span>
        <button className="primary" disabled={work.guesses.some(g => g.guess.every((x, i) => x === work.selection[i]))} onClick={() => act({ type: 'guess' })}>Submit guess</button></div>
      {work.guesses.length > 0 && <ol className="guess-list" aria-label="Guesses, newest first" aria-live="polite">{[...work.guesses].reverse().map(g => <li key={g.guess.join()}><Figure selection={g.guess} /><span>{g.guess.map((x, j) => attributes[j].values[x]).join(' · ')}</span><strong>{g.matches} matching</strong></li>)}</ol>}
    </>}
    {round.game === 'number-box' && work.kind === 'box' && <>
      <div className="box-heading"><h2>Target <strong>{round.target}</strong></h2>
        <div className="box-expression" aria-label="Selected calculation" aria-live="polite">
          <MathText value={tiles.find(t => t.id === work.selected[0])?.value ?? '□'} /> {work.op ?? '·'} <MathText value={tiles.find(t => t.id === work.selected[1])?.value ?? '□'} />
        </div></div>
      <div className="tile-tray">{tiles.map(t => <button key={t.id} className="number-tile" data-tile={t.id} aria-pressed={work.selected.includes(t.id)}
        disabled={tiles.length === 1} onClick={() => act({ type: 'tile', id: t.id })}><strong><MathText value={t.value} /></strong>{t.label !== t.value && <small><MathText value={t.label} /></small>}</button>)}</div>
      <div className="operators">{operators.map(op => <button key={op} className="secondary" disabled={tiles.length === 1 || work.selected.length === 0 || (op === '÷' && tiles.find(t => t.id === work.selected[1])?.value === '0')}
        aria-label={'Operator ' + op} aria-pressed={work.op === op} onClick={() => act({ type: 'operator', op })}>{op}</button>)}</div>
      <div className="question-footer"><div className="actions">
        <button className="secondary" onClick={() => act({ type: 'undo' })} disabled={!work.steps.length}>Undo</button>
        <button className="secondary" onClick={() => act({ type: 'reset' })}>Reset</button>
      </div><button className="primary" disabled={tiles.length !== 1} onClick={() => act({ type: 'submit-box' })}>Submit</button></div>
    </>}
    {round.game === 'code-compare' && <>
      <div className="code-reference" aria-label={'Reference ' + round.reference}>{round.reference}</div>
      <div className="code-choices">{round.options.map((text, i) => <button className="choice" key={text} onClick={() => act({ type: 'answer', index: i })}>
        <span className="choice-key">{i + 1}</span><code>{text}</code></button>)}</div>
    </>}
    {round.game === 'digit' && work.kind === 'digit' && <>
      <h2>{ready ? 'Recall' : 'Memorize'} {round.digits.length} digits</h2>
      <p className="muted">{round.rule === 'forward' ? 'Enter in the same order.' : round.rule === 'reverse' ? 'Enter in reverse order.' : 'Enter from lowest to highest.'}</p>
      {!ready ? <div className="digit-display" aria-live="polite" aria-label="Digits to remember">{visibleDigit(round, age) || '\u00a0'}</div> : <div className="digit-entry">
        <label>Recalled sequence<input inputMode="numeric" autoComplete="off" value={work.value} placeholder={'·'.repeat(round.digits.length)}
          onChange={e => act({ type: 'digit', value: e.target.value.replace(/\D/g, '') })} onKeyDown={e => { if (e.key === 'Enter') act({ type: 'submit-digit' }) }} /></label>
        <div className="keypad">{'1234567890'.split('').map(n => <button className="secondary" key={n} disabled={work.value.length === round.digits.length}
          onClick={() => act({ type: 'digit', value: work.value + n })}>{n}</button>)}
          <button className="secondary" disabled={!work.value} onClick={() => act({ type: 'digit', value: work.value.slice(0, -1) })}>Delete</button>
        </div><button className="primary digit-submit" disabled={work.value.length !== round.digits.length} onClick={() => act({ type: 'submit-digit' })}>Submit</button></div>}
    </>}
    {round.game === 'the-switch' && <>
      <div className="switch-panels"><div className={round.rule === 'sum' ? 'active-stimulus' : ''}><p>Odd sum?{round.rule === 'sum' ? ' · Active' : ''}</p><strong>{round.a} + {round.b}</strong></div>
        <div className={round.rule === 'arrows' ? 'active-stimulus' : ''}><p>Identical rows?{round.rule === 'arrows' ? ' · Active' : ''}</p><strong>{round.arrows[0]}<br />{round.arrows[1]}</strong></div></div>
      <RapidButtons names={['No', 'Yes']} act={act} />
    </>}
    {round.game === 'shapeshift' && <>
      <div className="reaction-board">
        {!ready ? <span className="fixation" aria-label="Wait for the shape">+</span> :
          <span className={'shape shape-' + round.shape} role="img" aria-label={round.shape}
            style={{ position: 'relative', left: round.side === 'left' ? '-25%' : '25%' }} />}
      </div><RapidButtons names={['Square', 'Circle']} available={ready} act={act} />
    </>}
    {practice && round.game !== 'balloon' && round.game !== 'grill-master' &&
      <p className="zap-feedback" role="status">{last && (last.note === 'Skipped' ? 'Skipped' : last.state === 'correct' ? 'Correct' :
        (last.state === 'missed' ? 'Time up' : 'Incorrect') + (last.note ? ' · ' + last.note : ''))}</p>}
    {practice && round.game !== 'grill-master' && <button className="quiet zap-skip" onClick={() => act({ type: 'next' })}>Skip round</button>}
  </section>
}
