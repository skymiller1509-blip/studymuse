import { groqJSON } from "../lib/groq.js";

const SYSTEM = `You are a kind but honest teacher grading a student's teach-back.
The student was asked to explain a topic in their own words, without copying.
You are given the correct summary and the student's explanation.
Grade ONLY the reasoning and understanding shown. Do not reward copied wording.
Return ONLY valid JSON with this exact structure:
{
  "score": 0,
  "verdict": "short verdict, e.g. You really get it / Nearly there / Not yet",
  "feedback": "2-3 clear sentences: what they got right and the main gap",
  "strengths": ["specific thing they explained well"],
  "missing": ["specific key idea they left out or got wrong"],
  "nextStep": "one small next action"
}
Rules:
- score is an integer 0-100. 90+ means they could teach a friend. Below 50 means key ideas missing or wrong.
- strengths and missing: 1-3 short items each. If nothing is missing, missing is [].
- Keep language simple and encouraging, but do not inflate the score.`;

const STOP = new Set("about above after again because before being below between could does doing each from have into itself more most other over same should some such than that their them then there these they this those through under until very what when where which while with would your yours notes summary explains explanation process using used uses make makes made take takes".split(" "));

// Key terms from the summary: long words, de-duplicated, stopwords removed.
export function keyTerms(summary){
  const words = (String(summary||"").toLowerCase().match(/\b[a-z][a-z-]{5,}\b/g) || [])
    .map(w => w.replace(/-$/, ""));
  return [...new Set(words.filter(w => !STOP.has(w)))].slice(0, 12);
}

// Scripted fallback grading by keyword coverage. No AI.
// Used when GROQ_API_KEY is missing or Groq fails, so the demo never dies.
export function fallbackGrade(summary, explanation){
  const terms = keyTerms(summary);
  const said = String(explanation||"").toLowerCase();
  // loose match: term or its first 6 letters (catches plurals / verb forms)
  const hit = t => said.includes(t) || said.includes(t.slice(0, 6));
  const covered = terms.filter(hit);
  const missing = terms.filter(t => !hit(t));
  const coverage = terms.length ? covered.length / terms.length : 0;
  const wordCount = said.trim() ? said.trim().split(/\s+/).length : 0;
  // Too short cannot show understanding, however many keywords it drops.
  const lengthFactor = Math.min(1, wordCount / 45);
  const score = Math.round(100 * coverage * (0.35 + 0.65 * lengthFactor));
  const verdict = score >= 85 ? "You really get it 🎉"
    : score >= 65 ? "Nearly there 💪"
    : score >= 40 ? "Getting there 🌱" : "Not yet — keep going 📚";
  const feedback = covered.length
    ? `You covered ${covered.length} of ${terms.length} key ideas (${covered.slice(0,4).join(", ")}). ` +
      (missing.length ? `You did not mention: ${missing.slice(0,4).join(", ")}. Add those in your own words.` : "You mentioned every key idea. Now make sure you can say why each one matters.")
    : `Your explanation did not mention the key ideas from the summary yet. Start with: ${terms.slice(0,4).join(", ")}.`;
  return {
    score, verdict, feedback,
    strengths: covered.slice(0,3).map(t => `You mentioned "${t}"`),
    missing: missing.slice(0,3).map(t => `Missing key idea: "${t}"`),
    nextStep: missing.length
      ? `Re-read the summary, then explain "${missing[0]}" out loud in one sentence.`
      : "Try teaching it to a friend without looking at the summary.",
    source: "scripted-fallback"
  };
}

function normalise(d){
  if(!d || typeof d !== "object") throw new Error("bad shape");
  let score = Math.round(Number(d.score));
  if(!Number.isFinite(score)) throw new Error("no score");
  score = Math.max(0, Math.min(100, score));
  const list = v => (Array.isArray(v) ? v : []).map(String).filter(Boolean).slice(0,3);
  const feedback = String(d.feedback || "").trim();
  if(!feedback) throw new Error("no feedback");
  return {
    score,
    verdict: String(d.verdict || (score >= 85 ? "You really get it 🎉" : score >= 65 ? "Nearly there 💪" : score >= 40 ? "Getting there 🌱" : "Not yet — keep going 📚")),
    feedback,
    strengths: list(d.strengths),
    missing: list(d.missing),
    nextStep: String(d.nextStep || "Re-read the summary and try again in your own words."),
    source: "groq-live"
  };
}

export default async function handler(req, res){
  if(req.method !== "POST") return res.status(405).json({error:"POST only"});
  let body = req.body;
  if(typeof body === "string"){ try{ body = JSON.parse(body); }catch{ body = {}; } }
  const summary = String(body?.summary || "").trim().slice(0, 4000);
  const explanation = String(body?.explanation || "").trim().slice(0, 4000);
  if(!summary) return res.status(400).json({error:"Generate your study kit first, then teach it back."});
  if(explanation.length < 30) return res.status(400).json({error:"Write a bit more. Explain it like you are teaching a friend, at least 2-3 sentences."});
  if(!process.env.GROQ_API_KEY) return res.status(200).json(fallbackGrade(summary, explanation));
  try{
    const out = await groqJSON({
      system: SYSTEM,
      user: `CORRECT SUMMARY:\n${summary}\n\nSTUDENT'S EXPLANATION (their own words):\n${explanation}`,
      maxTokens: 900
    });
    return res.status(200).json(normalise(out));
  }catch(e){
    // Never die on stage: fall back, but say so honestly in `source`.
    return res.status(200).json({...fallbackGrade(summary, explanation), note:"Live AI unavailable, showing scripted fallback grading."});
  }
}
