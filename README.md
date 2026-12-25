# StudyMuse ✨

**Notes in. Study kit out.**

Paste any notes and StudyMuse turns them into a clear summary, flip flashcards,
an interactive multiple-choice quiz with a score, a 7-day study plan, and a
**Teach-Back check**: explain the topic in your own words and get a score,
feedback, what you got, what is still missing, and one next step. Right answers
can hide wrong ideas; teach-back checks real understanding.

Built for **GenHacks** (AI / Open track).

## How it works

1. Paste notes (or tap **Try sample notes** for a photosynthesis demo).
2. Tap **Generate my study kit**.
3. Study with the five tabs: Summary, Flashcards, Quiz, Study Plan, Teach-Back.

## Tech

- Plain HTML/CSS/JavaScript front end (`public/index.html`), colourful and phone-friendly. No build step.
- Two Vercel serverless functions (`api/generate.js`, `api/teachback.js`). Teach-back fallback grades by key-idea coverage from the summary.
- **Free Groq AI** (`openai/gpt-oss-20b`, OpenAI-compatible) when `GROQ_API_KEY` is set in the hosting environment. The key stays server-side, never in the page.
- **Scripted fallback** when there is no key or Groq fails: study material is built from the pasted text itself, and the page honestly labels it "Scripted fallback (no AI key)". The demo never dies.
- Identical requests are cached in memory for 10 minutes to save free quota.

## Run / deploy

Deploy on Vercel with defaults (framework preset: Other, no build command).
Then add `GROQ_API_KEY` in Project Settings → Environment Variables and redeploy
for live AI. Without it, the scripted fallback still works.

## Honest limits

- Text paste only in this version; PDF upload is not built yet.
- No accounts or saved history; everything lives in the one page session.
- Free Groq tier is rate-limited; repeat questions are cached, and failures fall back to scripted mode.
- AI output is normalised and checked for shape, but a student should still sanity-check facts against their notes.

AI tools were used to help build this project, and are disclosed honestly.
