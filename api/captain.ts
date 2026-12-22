// Vercel serverless function. The statistics (who finishes chores, expected pile-ups) are computed
// in the browser from game history. This function only asks a free Groq model to put them into words.
// GROQ_API_KEY stays on the server. Any failure returns 204 and the client writes the text itself.

interface Req { method?: string; body?: unknown }
interface Res { status: (n: number) => Res; json: (b: unknown) => void; end: () => void }

const NAMES = ['You', 'Ravi', 'Meena', 'Arjun', 'Kavya', 'Sana', 'Dev', 'Isha', 'Nikhil']
const CHORES = ['Dishes', 'Trash', 'Laundry', 'Sweep', 'Bathroom', 'Groceries']
const num = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round((Number(v) || 0) * 100) / 100))
const name = (v: unknown) => (NAMES.includes(String(v)) ? String(v) : 'You')
const chore = (v: unknown) => (CHORES.includes(String(v)) ? String(v) : 'Dishes')

export default async function handler(req: Req, res: Res) {
  const key = process.env.GROQ_API_KEY
  if (req.method !== 'POST' || !key) { console.error('captain: no POST or GROQ_API_KEY missing'); return res.status(204).end() }
  const b = (typeof req.body === 'string' ? safeParse(req.body) : req.body) as Record<string, any> | undefined
  if (!b) return res.status(204).end()

  let facts: unknown, system: string
  if (b.kind === 'verdict') {
    facts = { peace: num(b.peace, 100), daysSurvived: num(b.days, 5), yourShareOfChoresPercent: num(b.yourShare, 100), followedCaptainDays: num(b.followed, 5), captainExpectedMisses: num(b.expected, 100), actualMisses: num(b.actual, 100) }
    system = 'You are a dry, witty roommate. In one line (max 24 words) comment on how a player did in a chore-sharing game, using only the numbers given. Say whether the player over- or under-trusted the AI captain. No emojis, no quotes, no invented facts.'
  } else {
    const mates = Array.isArray(b.mates) ? b.mates.slice(0, 4).map((m: any) => ({ name: name(m?.name), finished: num(m?.done, 99), assigned: num(m?.assigned, 99) })) : []
    const plan = Array.isArray(b.plan) ? b.plan.slice(0, 8).map((p: any) => ({ chore: chore(p?.chore), to: name(p?.to) })) : []
    facts = { day: num(b.day, 5), yourEnergy: num(b.energy, 100), history: mates, suggestedPlan: plan, expectedMissedChores: num(b.expected, 20) }
    system = 'You are the AI captain of a hostel room, in a cricket-style chore game. In at most 2 short sentences (max 40 words) explain your suggested chore plan from the history given: who is reliable, who to give less, and why the player should not do everything. Use only the given names and numbers. No emojis, no quotes, no invented facts.'
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 3000)
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: process.env.CAPTAIN_MODEL || 'llama-3.1-8b-instant', temperature: 0.6, max_tokens: 90, messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(facts) }] }),
    })
    if (!r.ok) { console.error('captain: groq status', r.status); return res.status(204).end() }
    const data = (await r.json()) as { choices?: { message?: { content?: string } }[] }
    const text = (data.choices?.[0]?.message?.content ?? '').replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim().slice(0, 260)
    if (!text) return res.status(204).end()
    return res.status(200).json({ text })
  } catch (e) { console.error('captain: error', String(e)); return res.status(204).end() } finally { clearTimeout(timer) }
}

function safeParse(s: string) { try { return JSON.parse(s) } catch { return undefined } }
