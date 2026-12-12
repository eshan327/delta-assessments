import { ArrowLeft, ArrowRight, ArrowUpRight, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { catalog } from '../engine/catalog.ts'
import { newSeed } from '../engine/core.ts'
import { begin, decodeChallenge, defaultStage, freshChallenge, quantIds } from '../engine/session.ts'
import type { Challenge, Game, Mode, Stage } from '../engine/session.ts'
import { saveAttempt, setTheme, useData } from '../engine/storage.ts'
import { zapIds } from '../engine/zap.ts'
import GameMark, { BrandMark } from './GameMark.tsx'
import { gameInfo, timeLabel } from './registry.ts'
import RuleExample from './RuleExample.tsx'

export function useStart() {
  const nav = useNavigate()
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const start = (options: Omit<Challenge, 'seed' | 'version'>, challenge?: Challenge) => {
    if (starting) return
    setError('')
    setStarting(true)
    window.setTimeout(() => {
      try {
        const { attempts } = useData.getState()
        const run = begin(challenge ?? freshChallenge(options, attempts), newSeed())
        void saveAttempt(run)
        nav('/play/' + run.id)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'The run could not start.')
      } finally {
        setStarting(false)
      }
    }, 20)
  }
  return { start, starting, error }
}

function stageMeta(stage: Stage) {
  return stage.kind === 'quant' ? stage.count + ' questions · ' + timeLabel(stage.seconds) : (stage.rounds ? stage.rounds + ' rounds · ' : '') + timeLabel(stage.seconds)
}

function GameList({ games }: { games: readonly Game[] }) {
  return <ul className="game-list" role="list">{games.map(game => <li key={game}>
    <Link className="game-row" to={'/game/' + game} aria-label={gameInfo[game].title}>
      <GameMark game={game} />
      <strong>{gameInfo[game].title}</strong>
      <span>{defaultStage(game, 'timed').seconds / 60} min</span>
      <ArrowUpRight className="game-arrow" size={21} strokeWidth={1.5} aria-hidden="true" />
    </Link>
  </li>)}</ul>
}

export function Home() {
  const resume = useData(s => s.attempts.find(a => a.phase !== 'done'))
  const light = useData(s => s.settings.theme === 'light')
  return <div className="folio">
    <div className="masthead">
      <BrandMark /> Delta
      <button className="quiet" aria-label={light ? 'Use dark theme' : 'Use light theme'} onClick={() => setTheme(light ? 'dark' : 'light')}>
        {light ? <Sun /> : <Moon />}
      </button>
    </div>
    <header className="folio-cover">
      <div>
        <h1>Optiver Assessments</h1>
        <p>Quantitative and cognitive practice</p>
        {resume && <div className="actions"><Link className="secondary" to={'/play/' + resume.id}>Resume run <ArrowRight size={16} /></Link></div>}
      </div>
      <img src={import.meta.env.BASE_URL + 'orbit.webp'} alt="" />
    </header>
    <div className="folio-index">
      <section aria-label="Assessments">
        <h2>Quantitative <small>0{quantIds.length}</small></h2>
        <GameList games={quantIds} />
      </section>
      <section className="zap-index" id="zap-n" tabIndex={-1} aria-labelledby="zap-n-title">
        <h2 id="zap-n-title">Zap-N <small aria-hidden="true">0{zapIds.length}</small></h2>
        <GameList games={zapIds} />
      </section>
    </div>
  </div>
}

export function GameIntro({ game }: { game: Game }) {
  const info = gameInfo[game]
  const timed = defaultStage(game, 'timed'), practice = defaultStage(game, 'practice')
  const { start, starting, error } = useStart()
  const [query] = useSearchParams()
  const supplied = query.has('seed') ? playableChallenge(query, game) : null
  const launch = (mode: Mode, s: Stage, title = info.title) => start({ mode, stages: [s], title })
  const demo: Stage = practice.kind === 'quant' ?
    { ...practice, count: 1, difficulty: 1, families: [practice.families[0] ?? catalog[practice.game][0].id] } :
    { ...practice, difficulty: 1, rounds: practice.game === 'grill-master' ? null : 1, seconds: practice.game === 'grill-master' ? 16 : 120 }
  const formatPoints = (n: number) => n === 0 ? '0' : (n < 0 ? '−' : '+') + Math.abs(n)
  const scoring = info.scoring ?? (timed.kind === 'quant' && [
    formatPoints(timed.scoring.correct) + ' correct', formatPoints(timed.scoring.wrong) + ' incorrect',
    formatPoints(timed.scoring.skip) + ' skipped',
  ].join(' · '))
  return <>
    <section className="rule-sheet" aria-label={info.title + ' instructions'}>
      <Link className="back-link" to={timed.kind === 'zap' ? '/#zap-n' : '/'}><ArrowLeft size={17} />
        {timed.kind === 'zap' ? 'Zap-N' : 'Assessments'}
      </Link>
      <header className="rule-heading">
        <h1><GameMark game={game} />{info.title}</h1>
        <div className="rule-meta">
          <span>{stageMeta(timed)}</span>
          {timed.kind === 'quant' && timed.itemSeconds > 0 && <span>{timeLabel(timed.itemSeconds)} per question</span>}
        </div>
      </header>
      <div className="rule-body">
        <div className="rule-copy">
          <h2>Rules</h2>
          <p className="rule-objective">{info.objective}</p>
          <ol role="list">{info.rules.map(rule => <li key={rule}>{rule}</li>)}</ol>
          <h2>Scoring</h2>
          <p>{scoring}</p>
        </div>
        <RuleExample game={game} />
      </div>
      <div className="rule-actions">
        <button className="secondary" disabled={starting}
          onClick={() => launch('practice', demo, info.title + ' tutorial')}>Start tutorial</button>
        <button className="primary" disabled={starting} onClick={() => launch('timed', timed)}>Start timed <ArrowRight size={17} /></button>
      </div>
      {supplied && <button className="secondary" disabled={starting} onClick={() => start(supplied, supplied)}>Play shared seed</button>}
      {query.has('seed') && !supplied && <p className="field-note">This challenge link is invalid or uses an unavailable run format.</p>}
      {error && <p role="alert">{error}</p>}
      {starting && <p role="status">Starting…</p>}
    </section>
  </>
}

function playableChallenge(query: URLSearchParams, game?: Game) {
  const challenge = decodeChallenge(query)
  return challenge && challenge.mode !== 'full' && challenge.stages.length === 1 && (!game || challenge.stages[0].game === game) ? challenge : null
}

export function ChallengePage() {
  const [query] = useSearchParams()
  const challenge = playableChallenge(query)
  const { start, starting, error } = useStart()
  return <section className="panel challenge-sheet"><h1>{challenge?.title ?? 'Challenge unavailable'}</h1>
    {challenge ? <>
      <p>{gameInfo[challenge.stages[0].game].title} · {stageMeta(challenge.stages[0])}</p>
      <button className="primary" disabled={starting} onClick={() => start(challenge, challenge)}>Start challenge <ArrowRight size={17} /></button>
      {starting && <p role="status">Starting…</p>}
    </> : <p>This link is incomplete or uses an unavailable run format.</p>}
    {error && <p role="alert">{error}</p>}
    <Link className="back-link" to="/">Assessments</Link>
  </section>
}
