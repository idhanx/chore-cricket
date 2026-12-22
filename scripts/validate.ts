import { autoPlay, newGame, startDay, recommend, lockPlan, DAYS, CHORES, type Policy } from '../src/sim'

let fails = 0
const check = (c: boolean, m: string) => { if (!c) { fails++; if (fails < 15) console.log('FAIL', m) } }
const N = 500
const tot: Record<Policy, number> = { captain: 0, self: 0, random: 0 }
const wins = { vsSelf: 0, vsRandom: 0 }

for (let seed = 1; seed <= N; seed++) {
  // determinism
  check(autoPlay(seed, 'captain').score === autoPlay(seed, 'captain').score, `seed ${seed} not deterministic`)
  // plan sanity on day 1
  const g = newGame(seed); startDay(g)
  check(g.queue.length >= 5 && g.queue.length <= 8, `queue size ${g.queue.length}`)
  check(new Set(g.queue.filter((q) => !q.piled).slice(0, 5).map((q) => q.chore)).size === 5, 'base chores must be distinct')
  const rec = recommend(g)
  check(rec.assign.length === g.queue.length && rec.assign.every((m) => m >= 0 && m <= 3), 'bad assignment')
  check(rec.assign.filter((m) => m === 0).length <= 3, 'captain overloads the player')
  check(rec.expectedMisses >= 0 && rec.expectedMisses <= g.queue.length, 'bad expected misses')
  lockPlan(g, rec.assign, true)
  check(g.queue.every((q) => (q.who === 0) === (q.ok === undefined)), 'roommate outcomes must be pre-rolled, player ones not')
  // full runs
  const r = { captain: autoPlay(seed, 'captain'), self: autoPlay(seed, 'self'), random: autoPlay(seed, 'random') }
  for (const k of Object.keys(r) as Policy[]) {
    tot[k] += r[k].score
    check(r[k].g.peace >= 0 && r[k].g.peace <= 100, 'peace out of range')
    check(r[k].g.log.length >= 1 && r[k].g.log.length <= DAYS, 'bad day count')
  }
  if (r.captain.score > r.self.score) wins.vsSelf++
  if (r.captain.score > r.random.score) wins.vsRandom++
}
console.log(`mean score  captain ${(tot.captain / N).toFixed(0)} | do-it-all-yourself ${(tot.self / N).toFixed(0)} | random ${(tot.random / N).toFixed(0)}`)
console.log(`captain beats self-only in ${wins.vsSelf}/${N}, random in ${wins.vsRandom}/${N}`)
console.log(`chores: ${CHORES.length}`)
check(tot.captain > tot.self, 'captain should beat do-it-all-yourself on average')
check(tot.captain > tot.random, 'captain should beat random on average')
check(wins.vsSelf / N > 0.6, 'captain should win most seeds vs self-only')
console.log(fails ? `${fails} FAILED` : 'ALL CHECKS PASSED')
process.exit(fails ? 1 : 0)
