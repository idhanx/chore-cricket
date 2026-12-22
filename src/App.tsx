import { useCallback, useEffect, useRef, useState } from 'react'
import Pitch, { type BallSpec } from './Pitch'
import { DAYS, ICON, ask as askMate, applyResult, endDay, finalScore, lockPlan, newGame, recommend, rosterP, shares, startDay, youP, type Game, type Rec } from './sim'

type Screen = 'home' | 'plan' | 'over' | 'dayend' | 'end' | 'about'

async function askAI(body: object): Promise<string | null> {
  try {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), 3500)
    const r = await fetch('/api/captain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal })
    clearTimeout(t)
    if (r.status !== 200) return null
    const j = await r.json()
    return typeof j.text === 'string' && j.text ? j.text : null
  } catch { return null }
}

const dailySeed = () => { const d = new Date(); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate() }
const best = () => Number(localStorage.getItem('cc-best') || 0)

export default function App() {
  const G = useRef<Game>(newGame(1))
  const [, force] = useState(0)
  const rerender = () => force((n) => n + 1)
  const [screen, setScreen] = useState<Screen>('home')
  const [mode, setMode] = useState<'quick' | 'daily'>('quick')
  const [assign, setAssign] = useState<number[]>([])
  const [rec, setRec] = useState<Rec | null>(null)
  const [capText, setCapText] = useState<{ text: string; ai: boolean } | null>(null)
  const [capBusy, setCapBusy] = useState(false)
  const [idx, setIdx] = useState(0)
  const [ball, setBall] = useState<BallSpec | null>(null)
  const [verdict, setVerdict] = useState<{ text: string; ai: boolean } | null>(null)
  const swingRef = useRef<(() => void) | null>(null)
  const g = G.current

  const beginDay = () => {
    startDay(G.current)
    const r = recommend(G.current)
    setRec(r); setAssign(G.current.queue.map(() => 0)); setCapText(null); setIdx(0); setBall(null); setScreen('plan')
    rerender()
  }
  const start = (m: 'quick' | 'daily') => {
    setMode(m); setVerdict(null)
    G.current = newGame(m === 'daily' ? dailySeed() : Math.floor(Math.random() * 1e9))
    beginDay()
  }

  const names = (a: number[]) => a.map((m, i) => ({ chore: g.queue[i].chore, to: g.mates[m].name }))
  const askCaptain = async () => {
    if (!rec) return
    setAssign(rec.assign); setCapBusy(true)
    const mates = g.mates.map((m, i) => ({ name: m.name, done: g.hist[i].done, assigned: g.hist[i].assigned }))
    const t = await askAI({ kind: 'plan', day: g.day, energy: g.energy, mates, plan: names(rec.assign), expected: rec.expectedMisses })
    setCapText(t ? { text: t, ai: true } : { text: fallbackPlanText(g, rec), ai: false })
    setCapBusy(false)
  }

  const bowl = () => {
    const followed = !!rec && rec.assign.every((m, i) => m === assign[i])
    lockPlan(G.current, assign, followed)
    setIdx(0); setScreen('over')
  }

  // run the over, one ball at a time
  useEffect(() => {
    if (screen !== 'over') return
    const q = G.current.queue
    if (idx >= q.length) { setBall(null); endDay(G.current); setScreen('dayend'); rerender(); return }
    const it = q[idx]
    setBall({ id: G.current.day * 100 + idx, label: it.chore, icon: ICON[it.chore], mine: it.who === 0, ms: it.piled ? 1150 : 1550, ok: it.ok, who: it.who, piled: it.piled })
  }, [screen, idx])

  const onDone = useCallback((r: 'hit' | 'miss' | 'auto') => {
    const it = G.current.queue[idx]
    if (!it) return
    applyResult(G.current, it, r === 'auto' ? !!it.ok : r === 'hit')
    setIdx((i) => i + 1)
  }, [idx])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Space' && screen === 'over') { e.preventDefault(); swingRef.current?.() } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [screen])

  const next = () => { if (G.current.over) finish(); else beginDay() }
  const finish = () => {
    const { score } = finalScore(G.current)
    if (score > best()) localStorage.setItem('cc-best', String(score))
    setScreen('end')
    const L = G.current.log
    askAI({ kind: 'verdict', peace: G.current.peace, days: L.length, yourShare: Math.round(shares(G.current)[0] * 100), followed: L.filter((d) => d.followed).length, expected: L.reduce((s, d) => s + d.expected, 0), actual: L.reduce((s, d) => s + d.actual, 0) })
      .then((t) => setVerdict(t ? { text: t, ai: true } : { text: fallbackVerdict(G.current), ai: false }))
  }

  const pitch = (b: BallSpec | null) => (
    <Pitch ball={b} windowMs={90 + g.energy * 1.3} peace={g.peace} day={Math.max(1, g.day)} days={DAYS} mates={g.mates} onDone={onDone} swingRef={swingRef} />
  )

  const view = (() => {
  if (screen === 'home') return (
    <>
      <div className="panel">
        <div><p className="kicker">A game about hostel chores</p><h1>Chore Cricket</h1></div>
        <p>The dishes are nobody's job until they are everybody's problem. Bat each chore away in time, or hand it to a roommate. An <b>AI captain</b> learns who actually finishes chores and suggests a fair plan. <b>You decide whether to trust it.</b></p>
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
          <li><b>Plan</b> the day: give each chore to you or a roommate.</li>
          <li><b>Swing</b> when your chores reach you. Tired? The window shrinks.</li>
          <li>Skipped chores <b>pile up</b> and come back faster. Peace hits zero and the room explodes.</li>
        </ol>
        <button className="btn primary big" onClick={() => start('quick')}>Play</button>
        <button className="btn big" onClick={() => start('daily')}>Daily room</button>
        <button className="link" onClick={() => setScreen('about')}>The real problem behind the game</button>
        {best() > 0 && <p className="fine">Best score <b>{best()}</b></p>}
      </div>
    </>
  )

  if (screen === 'about') return (
    <div className="panel">
      <p className="kicker">The real problem</p>
      <h2>Shared chores that nobody owns</h2>
      <p>In a shared room the dishes and trash pile up, and one person quietly ends up doing most of it. The fixes that work are small: do small chores at once, split them fairly, and use what you know about who actually follows through.</p>
      <table>
        <thead><tr><th>Game element</th><th>The problem</th><th>How you solve it</th></tr></thead>
        <tbody>
          <tr><td>Balls = chores</td><td>Chores keep arriving every day.</td><td>Deal with them on time.</td></tr>
          <tr><td>Missed ball piles up</td><td>Skipped chores come back bigger.</td><td>Never let a small chore turn into a pile.</td></tr>
          <tr><td>Room Peace</td><td>Too much mess ends in a fight.</td><td>Keep peace up, it is the score.</td></tr>
          <tr><td>Your energy</td><td>Doing everything yourself burns you out.</td><td>Share the load, do fewer chores, hit them better.</td></tr>
          <tr><td>Roommates</td><td>Some are reliable, some are not, and some have exams.</td><td>Read the group chat and the history.</td></tr>
          <tr><td>AI captain</td><td>Nobody tracks who does what.</td><td>It learns from history and suggests a fair plan. You can trust or override it.</td></tr>
        </tbody>
      </table>
      <button className="btn" onClick={() => setScreen('home')}>Back</button>
    </div>
  )

  if (screen === 'plan' && rec) {
    const mine = assign.filter((m) => m === 0).length
    return (
      <>
        <div className="panel">
          <h2>Day {g.day} of {DAYS}: set the field</h2>
          {g.event && <div className="event">⚡ {g.event}</div>}
          {g.chat.length > 0 && <div className="chat">{g.chat.map((c, i) => <div key={i}>{c}</div>)}</div>}
          <div className="card">
            <p className="tag2">Ask a roommate (−5⚡ each) · tells you the truth about today</p>
            <div className="who" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginTop: 6 }}>
              {g.mates.slice(1).map((m, k) => {
                const i = k + 1
                return g.asked[i]
                  ? <div key={i} className="ans" style={{ borderColor: m.color }}>{g.known[i] ? `${m.name}: can't today` : `${m.name}: free ✓`}</div>
                  : <button key={i} disabled={g.energy < 5} onClick={() => { askMate(G.current, i); rerender() }}>Ask {m.name}</button>
              })}
            </div>
          </div>
          <div className="card cap">
            <p className="tag">AI captain</p>
            {capText ? <p>{capText.text}</p> : <p>I track who finishes what and predict which chores will pile up. Ask me for a plan, then decide.</p>}
            {capText && <p className="fine">{capText.ai ? 'Worded by a Groq model from the stats below.' : 'Offline mode: same stats, template wording.'} Expected pile-ups: {rec.expectedMisses.toFixed(1)}</p>}
            <div style={{ display: 'grid', gap: 4, margin: '8px 0' }}>
              {g.mates.map((m, i) => {
                const h = g.hist[i]; const p = i === 0 ? youP(g.energy) : rosterP(h)
                return <div className="stat" key={i}><span>{m.name}</span><div className="bar"><i style={{ width: `${p * 100}%`, background: m.color }} /></div><span>{i === 0 ? `${Math.round(g.energy)}⚡` : `${h.done}/${h.assigned}`}</span></div>
              })}
            </div>
            <button className="btn green" disabled={capBusy} onClick={askCaptain}>{capBusy ? 'Thinking…' : capText ? 'Use captain plan again' : 'Ask the captain'}</button>
          </div>
          <div className="rows">
            {g.queue.map((it, i) => (
              <div className="card row" key={i}>
                <span className="t">{ICON[it.chore]} {it.chore}{it.piled && <span className="pile">PILED, FASTER</span>}</span>
                <div className="who">
                  {g.mates.map((m, mi) => (
                    <button key={mi} className={assign[i] === mi ? 'on' : ''} style={assign[i] === mi ? { background: m.color } : undefined} onClick={() => setAssign(assign.map((a, k) => (k === i ? mi : a)))}>{m.name}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {mine >= 4 && <p className="warn">You took {mine} chores. Your energy will drop and your swing window will shrink.</p>}
          <button className="btn primary big" onClick={bowl}>Bowl the over</button>
        </div>
      </>
    )
  }

  if (screen === 'over') return (
    <>
      <div className="panel">
        <p><b>{ball ? `${ball.icon} ${ball.label}` : '…'}</b>{ball?.mine ? ' is coming at you. Swing when it reaches the bat.' : ball ? ` goes to ${g.mates[ball.who].name}.` : ''}</p>
        <p className="fine">Chore {Math.min(idx + 1, g.queue.length)} of {g.queue.length} · Energy {Math.round(g.energy)} · Combo x{g.combo}</p>
      </div>
      <button className="btn primary big swing" onPointerDown={() => swingRef.current?.()}>SWING (Space)</button>
    </>
  )

  if (screen === 'dayend') {
    const d = g.log[g.log.length - 1]
    return (
      <div className="panel">
        <h2>Day {d.day} done</h2>
        <div className="card">
          {d.items.map((it, i) => <div className="cols" key={i}><span>{ICON[it.chore]} {it.chore} · {g.mates[it.who].name}</span><b style={{ color: it.ok ? '#2e9d4f' : '#e4572e' }}>{it.ok ? 'done' : 'piled'}</b></div>)}
        </div>
        <p>Room peace <b>{d.peaceDelta >= 0 ? '+' : ''}{d.peaceDelta}</b> → <b>{Math.round(g.peace)}</b>. The captain expected <b>{d.expected.toFixed(1)}</b> misses, actual <b>{d.actual}</b>. {d.followed ? 'You followed the plan.' : 'You changed the plan.'}</p>
        {g.piles.length > 0 && <p className="warn">Tomorrow starts with {g.piles.length} piled chore(s), and they come faster.</p>}
        <button className="btn primary big" onClick={next}>{g.over ? 'See result' : 'Next day'}</button>
      </div>
    )
  }

  if (screen === 'end') {
    const { score, grade, fairness } = finalScore(g)
    const sh = shares(g); const L = g.log
    const exp = L.reduce((s, d) => s + d.expected, 0), act = L.reduce((s, d) => s + d.actual, 0)
    const followed = L.filter((d) => d.followed).length
    return (
      <div className="panel">
        <p className="kicker">{g.peace <= 0 ? 'The room exploded' : 'Week survived'}</p>
        <div className="big-n">{grade} · {score}</div>
        <p className="fine">Best combo x{g.bestCombo}. Score = peace × 10 + fairness × 300 + 20 per day. Peace {Math.round(g.peace)}, fairness {Math.round(fairness * 100)}%.</p>
        <div className="card">
          <p><b>Who did the chores</b></p>
          {g.mates.map((m, i) => <div className="stat" key={i}><span>{m.name}</span><div className="bar"><i style={{ width: `${sh[i] * 100}%`, background: m.color }} /></div><span>{Math.round(sh[i] * 100)}%</span></div>)}
        </div>
        <div className="card cap">
          <p className="tag">AI captain report</p>
          <p>Followed on {followed} of {L.length} days. Predicted {exp.toFixed(1)} missed chores, actual {act}.</p>
          <p style={{ marginTop: 6 }}>{verdict ? verdict.text : '…'}</p>
          {verdict && <p className="fine">{verdict.ai ? 'AI verdict (Groq).' : 'Verdict (offline text).'}</p>}
        </div>
        <button className="btn primary big" onClick={() => start(mode)}>Play again</button>
        <button className="btn" onClick={() => setScreen('home')}>Home</button>
      </div>
    )
  }
  return null
  })()
  return <div className="shell">{pitch(screen === 'over' ? ball : null)}<div className="side">{view}</div></div>
}

function fallbackPlanText(g: Game, rec: Rec) {
  const rs = g.mates.map((m, i) => ({ m, p: rec.p[i], h: g.hist[i] })).filter((x) => x.m.id > 0)
  const top = [...rs].sort((a, b) => b.p - a.p)
  const you = rec.assign.filter((a) => a === 0).length
  if (g.day === 1) return `No history yet, so I'm spreading chores evenly and keeping you at ${you} so your energy lasts. Expect about ${rec.expectedMisses.toFixed(1)} to pile up.`
  return `${top[0].m.name} finishes ${top[0].h.done} of ${top[0].h.assigned}, ${top[2].m.name} only ${top[2].h.done} of ${top[2].h.assigned}. I'm giving ${top[2].m.name} less and you ${you}, so you don't burn out. Expect about ${rec.expectedMisses.toFixed(1)} to pile up.`
}
function fallbackVerdict(g: Game) {
  const you = Math.round(shares(g)[0] * 100)
  if (you > 45) return `You did ${you}% of the chores. Heroic, but your roommates noticed nothing.`
  if (g.peace < 40) return 'The room survived, barely. Next time listen to the captain or read the group chat.'
  return `You carried ${you}% of the load and kept the room calm. That is how a hostel should run.`
}
