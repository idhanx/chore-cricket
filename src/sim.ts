// Pure game logic: no React, no DOM. Used by the UI and by scripts/validate.ts.

export const CHORES = ['Dishes', 'Trash', 'Laundry', 'Sweep', 'Bathroom', 'Groceries'] as const
export type Chore = (typeof CHORES)[number]
export const ICON: Record<Chore, string> = { Dishes: '🍽️', Trash: '🗑️', Laundry: '👕', Sweep: '🧹', Bathroom: '🚽', Groceries: '🛒' }
export const DAYS = 5
export const NAMES = ['Ravi', 'Meena', 'Arjun', 'Kavya', 'Sana', 'Dev', 'Isha', 'Nikhil']
export const COLORS = ['#2e9d4f', '#e67e22', '#9b59b6', '#e74c3c']

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Mate { id: number; name: string; color: string; rel: number } // rel is hidden from the player and the captain
export interface Hist { assigned: number; done: number; recent: boolean[]; load: number }
export interface Item { chore: Chore; piled: boolean; who: number; ok?: boolean }
export interface DayLog { day: number; items: Item[]; peaceDelta: number; expected: number; actual: number; followed: boolean }
export interface Game {
  seed: number; rand: () => number; day: number; peace: number; energy: number
  mates: Mate[]; hist: Hist[]; piles: Chore[]; nextPiles: Chore[]
  busy: boolean[]; chat: string[]; queue: Item[]; log: DayLog[]
  dayPeace0: number; followed: boolean; expected: number; over: boolean
  asked: boolean[]; known: (boolean | undefined)[]; combo: number; bestCombo: number; event: string
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
function shuffle<T>(arr: T[], rand: () => number) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

export function newGame(seed: number): Game {
  const rand = rng(seed)
  const names = shuffle(NAMES, rand).slice(0, 3)
  const rels = shuffle([0.92, 0.6, 0.28], rand).map((r) => clamp(r + (rand() - 0.5) * 0.1, 0.1, 0.97))
  const mates: Mate[] = [{ id: 0, name: 'You', color: COLORS[0], rel: 0 }, ...names.map((n, i) => ({ id: i + 1, name: n, color: COLORS[i + 1], rel: rels[i] }))]
  return {
    seed, rand, day: 0, peace: 100, energy: 100, mates,
    hist: mates.map(() => ({ assigned: 0, done: 0, recent: [], load: 0 })),
    piles: [], nextPiles: [], busy: [false, false, false, false], chat: [], queue: [], log: [],
    dayPeace0: 100, followed: false, expected: 0, over: false,
    asked: [false, false, false, false], known: [undefined, undefined, undefined, undefined], combo: 0, bestCombo: 0, event: '',
  }
}

const BUSY_LINES = ['{n}: exam tomorrow, sorry 😬', '{n}: stuck at college till late', '{n}: not feeling well today', '{n}: going home for the day']

export function startDay(g: Game) {
  g.day++
  g.dayPeace0 = g.peace
  g.chat = []
  g.busy = [false, false, false, false]
  for (let i = 1; i <= 3; i++) {
    g.busy[i] = g.rand() < 0.3
    const n = g.mates[i].name
    if (g.busy[i] && g.rand() < 0.65) g.chat.push(BUSY_LINES[Math.floor(g.rand() * BUSY_LINES.length)].replace('{n}', n))
    else if (!g.busy[i] && g.rand() < 0.2) g.chat.push(`${n}: free all day, send me stuff 👍`)
  }
  const base = shuffle([...CHORES], g.rand).slice(0, 5).map((c): Item => ({ chore: c, piled: false, who: 0 }))
  const carried = g.piles.map((c): Item => ({ chore: c, piled: true, who: 0 }))
  g.queue = [...carried, ...base]
  g.nextPiles = []
  g.asked = [false, false, false, false]
  g.known = [undefined, undefined, undefined, undefined]
  g.event = ''
  if (g.queue.length < 8 && g.rand() < 0.35) {
    const extra = (['Dishes', 'Sweep', 'Trash'] as Chore[])[Math.floor(g.rand() * 3)]
    g.queue.push({ chore: extra, piled: false, who: 0 })
    g.event = `Surprise guests came over: one extra chore (${extra}).`
  }
}

// Asking a roommate costs a little energy, tells you the truth about today, and makes them more likely to follow through.
export function ask(g: Game, i: number): string | null {
  if (i < 1 || g.asked[i] || g.energy < 5) return null
  g.energy -= 5
  g.asked[i] = true
  g.known[i] = g.busy[i]
  return g.busy[i] ? `${g.mates[i].name}: can't today, sorry` : `${g.mates[i].name}: free today, I'm on it`
}

export const youP = (energy: number) => Math.min(0.95, 0.4 + energy / 180)
export const rosterP = (h: Hist) => {
  let p = (h.done + 1.2) / (h.assigned + 2)
  const r = h.recent
  if (r.length >= 2 && !r[r.length - 1] && !r[r.length - 2]) p *= 0.7
  return clamp(p, 0.05, 0.97)
}

export interface Rec { assign: number[]; p: number[]; expectedMisses: number }
// The captain only sees history (who finished what), never the hidden reliability or today's chat hints.
export function recommend(g: Game): Rec {
  const n = g.queue.length
  const p = g.hist.map((h, i) => (i === 0 ? youP(g.energy) : rosterP(h)))
  const count = [0, 0, 0, 0]
  const cap = Math.ceil(n / 3)
  const youCap = g.energy >= 70 ? 3 : 2
  const totalLoad = g.hist.reduce((s, h) => s + h.load, 0)
  const assign = new Array<number>(n).fill(0)
  const order = g.queue.map((_, i) => i).sort((a, b) => Number(g.queue[b].piled) - Number(g.queue[a].piled))
  for (const i of order) {
    let best = 0, bestS = -9
    for (let m = 0; m < 4; m++) {
      if (m === 0 ? count[0] >= youCap : count[m] >= cap) continue
      const s = p[m] - 0.18 * count[m] - 0.1 * (g.hist[m].load / (1 + totalLoad))
      if (s > bestS) { bestS = s; best = m }
    }
    assign[i] = best
    count[best]++
  }
  const expectedMisses = assign.reduce((s, m) => s + (1 - p[m]), 0)
  return { assign, p, expectedMisses }
}

// Roll roommate outcomes up front so a day is deterministic for a given plan.
export function lockPlan(g: Game, assign: number[], followed: boolean) {
  g.followed = followed
  g.queue.forEach((it, i) => {
    it.who = assign[i]
    it.ok = undefined
    if (it.who > 0) it.ok = g.rand() < clamp(g.mates[it.who].rel * (g.busy[it.who] ? 0.25 : 1) + (g.asked[it.who] ? 0.15 : 0), 0, 0.98)
  })
  const p = g.hist.map((h, i) => (i === 0 ? youP(g.energy) : rosterP(h)))
  g.expected = assign.reduce((s, m) => s + (1 - p[m]), 0)
}

export function applyResult(g: Game, it: Item, ok: boolean) {
  it.ok = ok
  const h = g.hist[it.who]
  h.assigned++
  h.recent.push(ok)
  if (ok) {
    h.done++; h.load++; g.peace += 3
    if (it.who === 0) { g.energy = Math.max(0, g.energy - 9); g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.peace += Math.min(3, g.combo - 1) }
  } else {
    g.peace -= 8; g.nextPiles.push(it.chore)
    if (it.who === 0) { g.energy = Math.max(0, g.energy - 3); g.combo = 0 }
  }
  g.peace = clamp(g.peace, 0, 100)
}

export function endDay(g: Game) {
  const missed = g.nextPiles.length
  g.piles = g.nextPiles.slice(0, 3)
  if (missed > 3) g.peace = clamp(g.peace - 4 * (missed - 3), 0, 100)
  const actual = g.queue.filter((it) => !it.ok).length
  g.log.push({ day: g.day, items: g.queue.map((q) => ({ ...q })), peaceDelta: g.peace - g.dayPeace0, expected: g.expected, actual, followed: g.followed })
  g.energy = Math.min(100, g.energy + 20)
  g.over = g.day >= DAYS || g.peace <= 0
}

export function shares(g: Game) {
  const total = g.hist.reduce((s, h) => s + h.load, 0)
  return g.hist.map((h) => (total ? h.load / total : 0))
}
export function finalScore(g: Game) {
  const s = shares(g)
  const total = g.hist.reduce((x, h) => x + h.load, 0)
  const fairness = total ? 1 - (Math.max(...s) - Math.min(...s)) : 0
  const score = Math.round(g.peace * 10 + fairness * 300 + g.log.length * 20)
  const grade = score >= 1050 ? 'S' : score >= 850 ? 'A' : score >= 650 ? 'B' : score >= 450 ? 'C' : 'F'
  return { score, grade, fairness }
}

export type Policy = 'captain' | 'self' | 'random'
export function autoPlay(seed: number, policy: Policy) {
  const g = newGame(seed)
  const pr = rng(seed ^ 0x9e3779b9)
  while (!g.over) {
    startDay(g)
    const rec = recommend(g)
    const assign = policy === 'captain' ? rec.assign : policy === 'self' ? g.queue.map(() => 0) : g.queue.map(() => Math.floor(pr() * 4))
    lockPlan(g, assign, policy === 'captain')
    for (const it of g.queue) applyResult(g, it, it.who === 0 ? g.rand() < youP(g.energy) : !!it.ok)
    endDay(g)
  }
  return { g, ...finalScore(g) }
}
