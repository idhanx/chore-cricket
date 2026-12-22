# Chore Cricket

A cricket-style browser game about a real hostel problem: shared chores that nobody owns. Dishes, trash and laundry pile up, one person quietly does most of it, and the room ends in a fight. Bat each chore away, or hand it to a roommate. An **AI captain** learns who actually finishes chores and suggests a fair plan. You decide whether to trust it.

**Play it:** https://chore-cricket.vercel.app/

Built for LARPATHON (Dec 22, 2026). Repo started after kickoff.

## The problem, as game mechanics
| Game element | The problem | How you solve it |
|---|---|---|
| Balls are chores | Chores arrive every day. | Deal with them on time. |
| Missed ball piles up | Skipped chores come back bigger. | Piled chores return the next day, faster. Don't let small ones pile. |
| Room Peace (score) | Too much mess ends in a fight. | Keep peace above zero. Done +3, skipped -8. |
| Your energy | Doing everything yourself burns you out. | Each chore you do costs energy and shrinks your swing window. Share the load. |
| Roommates | Some are reliable, some are not, some have exams. | Read the group chat hints and the history. |
| Ask a roommate (-5 energy) | You never know who is really free, and nobody asks. | Ask before you assign. It reveals the truth about today and makes them more likely to follow through. |
| Combo streak | Staying on top of chores builds momentum. | Consecutive hits give bonus peace (up to +3 each). A miss resets it. |
| Surprise events | Life adds chores you didn't plan for (guests). | Leave energy and slack in your plan. |
| AI captain | Nobody tracks who does what. | Learns from history, predicts pile-ups, suggests a fair plan. You can follow or override it. |

## How to play
Each day (5 days) you get 5 chores plus any piled ones. **Plan** the day: give each chore to you or a roommate (or ask the captain). Then **bowl the over**. Chores you keep come at you as balls: swing (Space or the button) when the ball reaches the bat. Chores you give away are resolved by the roommate: some follow through, some skip, and some are busy today. Modes: **Play** (random room) and **Daily room** (same room and roommates for everyone each UTC day).

Score = peace x 10 + fairness x 300 + 20 per day survived. Fairness = 1 - (largest share of chores done - smallest share). Grade: S >= 1050, A >= 850, B >= 650, C >= 450, F otherwise.

## Twist
The AI captain is not an answer key. It only sees history (who finished what), never the hidden reliability of each roommate or today's chat hints. So it can be wrong, for example when a normally reliable roommate has an exam. The result screen compares what it predicted with what happened, and whether you followed it.

## AI mode
- **Captain statistics (in the browser, no model):** a smoothed completion rate per roommate with a penalty after two misses in a row, a prediction of expected pile-ups, and a greedy fair assignment that caps how many chores land on any one person, including you.
- **Wording (LLM):** a free Groq model (`llama-3.1-8b-instant`, change with `CAPTAIN_MODEL`) turns the stats into 1 to 2 sentences, and writes a one-line verdict at the end. It receives only whitelisted names, chore names and numbers, via `api/captain.ts`, so `GROQ_API_KEY` stays on the server.
- **Fallback:** 3 s timeout. On any failure or missing key the game shows template text from the same stats, labelled "Offline mode". The label says "Groq" only when the text really came from the model.
- Game logic (outcomes, scoring) is deterministic and seeded, never AI.

## How the game is checked
`npm run validate` runs 500 seeded games and asserts:
- full runs are deterministic for a seed
- every day has 5 to 8 chores, 5 distinct base chores
- the captain's plan covers every chore and never gives you more than 3
- peace stays in 0 to 100, day count is valid
- balance: the captain plan beats "do everything yourself" and random assignment on average, and wins most seeds against doing it all yourself

Latest run: mean score captain 953, do-it-all-yourself 380, random 671; captain beats self-only in 472/500 seeds.

## Known limits
- Roommate behaviour is simulated (3 reliability levels), not real people.
- Chore set is 6 types, so long play repeats.
- Tested in headless Chrome at phone size, not on a range of real devices.
- AI wording needs `GROQ_API_KEY` on the server; without it the text is templated.

## Run it
```
npm install
npm run dev        # http://localhost:5173
npm run build
npm run validate
```
Deploys to Vercel (Vite, output `dist`). Works with no keys. Set `GROQ_API_KEY` to enable AI wording.

## Stack
Vite, React, TypeScript, HTML canvas, plain CSS, one Vercel serverless function, Groq (llama-3.1-8b-instant). No game engine, no database.
