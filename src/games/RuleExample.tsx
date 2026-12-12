import { ArrowRight, Plus } from 'lucide-react'
import type { Game } from '../engine/session.ts'
import { Goods } from './QuantPlay.tsx'
import { Die } from './Visual.tsx'
import { Figure, TowerRow } from './ZapPlay.tsx'
import MathText from './MathText.tsx'

const sample: Partial<Record<Game, [string, string]>> = {
  'beat-the-odds': ['P(roll > 4) = 2/6 ≈ 0.33', 'On a fair six-sided die, only 5 and 6 count.'],
  numberlogic: ['3, 6, 12, 24 → 48', 'Each term is twice the previous one.'],
  'classic-80-in-8': ['15% of 80 = 12', '10% gives 8 and 5% gives 4.'],
  skyscrapers: ['Tower 1 → Tower 3', 'Move only the top block of Tower 1.'],
  balloon: ['3 pumps × $2 = $6', 'Collect to bank $6 and start the next balloon.'],
  'grill-master': ['Raw → Cooked → Burnt', 'Remove the steak during Cooked.'],
  'figure-it-out': ['Circle · Teal · Stripes', '“2 matching” means two of the three choices are correct.'],
  'number-box': ['(8 − 2) × (3 + 1) = 24', 'All four starting numbers are used once.'],
  'code-compare': ['R7M4WQ2 = R7M4WQ2', 'R7M4W2Q is a different code.'],
  digit: ['5027 → 7205', 'Enter 7205 when the instruction is Reverse.'],
  'the-switch': ['7 + 4 = 11 → Yes', '11 is odd. Press Right if the sum rule is active.'],
  shapeshift: ['□ ←     ○ →', 'Left for a square, right for a circle.'],
}

export default function RuleExample({ game }: { game: Game }) {
  return <aside className="rule-example" aria-label="Example">
    <h2>Example</h2>
    {game === 'orderbooks' ? <div className="trade-example">
      <div><span className="lot-art"><Goods type={0} /></span><ArrowRight size={17} /><span>Buy ingot</span><strong>−$14</strong></div>
      <div><span className="lot-art"><Goods type={1} /></span><ArrowRight size={17} /><span>Buy barrel</span><strong>−$10</strong></div>
      <div><span className="lot-art"><Goods type={0} /><Plus size={12} /><Goods type={1} /></span>
        <ArrowRight size={17} /><span>Sell bundle</span><strong>+$26</strong></div>
      <p><strong>+$2 profit</strong><span>Zero inventory</span></p>
    </div> : game === 'intervals' ? <div className="interval-example">
      <svg viewBox="0 0 310 110" role="img" aria-label="42 is inside both intervals">
        <path d="M12 76h286" className="example-axis" />
        <path d="M30 66V55h250v11M113 51V40h83v11" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M130 35v52" className="example-marker" />
        <text x="30" y="100">30</text><text x="130" y="28">42</text><text x="280" y="100">60</text>
      </svg>
      <dl><div><dt>[30, 60]</dt><dd>30 ÷ 60 = 50%</dd></div><div><dt>[40, 50]</dt><dd>40 ÷ 50 = 80%</dd></div></dl>
    </div> : game === 'likelihood-list' ? <div className="rank-example">
      <p>Roll a fair six-sided die.</p>
      <ol>{[['Roll 1–4', '4/6'], ['Roll 1–3', '3/6'], ['Roll 1', '1/6']].map(([label, chance], i) =>
        <li key={label}><span>{i + 1}</span>{label}<strong><MathText value={chance} /></strong></li>)}</ol>
    </div> : sample[game] && <div className="sample-example">
      <SampleBoard game={game} />
      <strong><MathText value={sample[game][0]} /></strong><p>{sample[game][1]}</p>
    </div>}
  </aside>
}


function SampleBoard({ game }: { game: Game }) {
  if (game === 'beat-the-odds') return <div className="example-dice">{[1, 2, 3, 4, 5, 6].map(value =>
    <Die key={value} value={value} />)}</div>
  if (game === 'figure-it-out') return <Figure selection={[0, 0, 1]} />
  if (game === 'skyscrapers') return <TowerRow board={[[2, 0], [1], []]} />
  if (game === 'balloon') return <span className="piece balloon-art" />
  if (game === 'grill-master') return <span className="piece steak" />
  if (game === 'shapeshift') return <div className="example-shapes"><span className="shape shape-square" /><span className="shape shape-circle" /></div>
  const terms: Partial<Record<Game, string[]>> = {
    numberlogic: ['3', '6', '12', '24', '?'],
    digit: ['5', '0', '2', '7'],
    'number-box': ['8', '2', '3', '1'],
    'the-switch': ['7', '+', '4'],
    'classic-80-in-8': ['15%', 'of', '80'],
    'code-compare': [...'R7M4WQ2'],
  }
  return <div className="example-terms" aria-hidden="true">{terms[game]?.map((x, i) => <span key={i}>{x}</span>)}</div>
}
