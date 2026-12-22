# Technical write-up: Chore Cricket

**What I built:** a browser game about shared hostel chores. Chores arrive as cricket balls. You either swing to do them yourself (timing-based, energy-limited) or assign them to simulated roommates who may follow through, skip, or be busy. Skipped chores pile up and return faster. Score = room peace + fairness of who did the work.

**AI used:**
- **AI captain, statistics (client-side, no model):** learns from game history who finishes chores (smoothed completion rate with a penalty for consecutive misses), predicts expected pile-ups, and proposes a fair assignment with caps so no one, including the player, is overloaded. It never sees hidden reliability or the day's chat hints, so it can be wrong, and the end screen compares its predictions with outcomes.
- **LLM wording:** Groq API, `llama-3.1-8b-instant` (free tier), via one Vercel serverless function (`api/captain.ts`). It turns the captain's numbers into 1 to 2 sentences and writes a one-line end verdict. Only whitelisted names, chore names and numbers are sent. 3 s timeout, template fallback labelled "Offline mode".
- Game outcomes and scoring are deterministic and seeded, never AI.

**Stack:** Vite, React, TypeScript, HTML canvas, plain CSS, Vercel serverless function, Groq API. No game engine or database.

**Checked:** `npm run validate` runs 500 seeded games (determinism, plan validity, ranges, and balance: captain plan beats do-it-all-yourself and random assignment on average).
