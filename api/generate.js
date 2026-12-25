import { groqJSON } from "../lib/groq.js";

const SYSTEM = `You are an expert study assistant.
Given the user's study material, generate a JSON response with this exact structure:

{
  "summary": "A clear and concise summary (max 200 words)",
  "flashcards": [
    {"question": "...", "answer": "..."}
  ],
  "quiz": [
    {
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctAnswer": "A"
    }
  ],
  "studyPlan": [
    "Day 1: ...",
    "Day 2: ..."
  ]
}

Rules:
- Create 6-10 flashcards
- Create 5 quiz questions, each with 4 options. correctAnswer must be exactly one of the options.
- Make the study plan for 5-7 days
- Keep language clear and helpful
- Return ONLY valid JSON`;

// Scripted fallback: builds study material from the text itself, no AI.
// Used when GROQ_API_KEY is missing or Groq fails, so the demo never dies.
export function fallback(text){
  const clean = String(text||"").replace(/\s+/g," ").trim();
  const sentences = clean.split(/(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s.length>25);
  const pool = sentences.length ? sentences : [clean || "Photosynthesis is how plants make food from sunlight, water and carbon dioxide."];
  const summary = pool.slice(0,4).join(" ").slice(0,900);
  // key terms: capitalised / long words, de-duplicated
  const words = [...new Set((clean.match(/\b[A-Za-z][a-z]{5,}\b/g)||[]).map(w=>w.toLowerCase()))];
  const terms = words.slice(0,10);
  const flashcards = pool.slice(0,8).map((s,i)=>({
    question: terms[i] ? `What do your notes say about "${terms[i]}"?` : `Key point ${i+1}: can you explain it in your own words?`,
    answer: s
  }));
  while(flashcards.length<6) flashcards.push({question:`Key point ${flashcards.length+1}: explain it simply.`,answer:pool[flashcards.length%pool.length]});
  const quiz = pool.slice(0,5).map((s,i)=>{
    const correct = s.length>110 ? s.slice(0,107)+"..." : s;
    const others = pool.filter((_,j)=>j!==i).slice(0,3).map(o=>o.length>110?o.slice(0,107)+"...":o);
    while(others.length<3) others.push("None of the above is in the notes.");
    const options=[correct,...others];
    // rotate so correct is not always first
    const rot=i%4, rotated=[...options.slice(rot),...options.slice(0,rot)];
    return {question:`Which statement matches your notes? (Question ${i+1})`,options:rotated,correctAnswer:correct};
  });
  while(quiz.length<5) quiz.push(quiz[quiz.length%Math.max(1,quiz.length)]||{question:"Review your notes.",options:["A","B","C","D"],correctAnswer:"A"});
  const studyPlan=[
    "Day 1: Read the summary slowly. Highlight anything you cannot explain.",
    "Day 2: Go through all flashcards. Mark the hard ones.",
    "Day 3: Take the quiz. Write down every question you got wrong and why.",
    "Day 4: Teach the topic out loud in your own words, no notes.",
    "Day 5: Redo only the hard flashcards and the wrong quiz questions.",
    "Day 6: Full review: summary, flashcards, quiz in one sitting.",
    "Day 7: Rest, then one quick final check before your test."
  ];
  return {summary,flashcards,quiz,studyPlan,source:"scripted-fallback"};
}

function normalise(d){
  if(!d||typeof d!=="object") throw new Error("bad shape");
  const summary=String(d.summary||"").trim();
  const flashcards=(Array.isArray(d.flashcards)?d.flashcards:[]).filter(f=>f&&f.question&&f.answer).slice(0,10)
    .map(f=>({question:String(f.question),answer:String(f.answer)}));
  const quiz=(Array.isArray(d.quiz)?d.quiz:[]).filter(q=>q&&q.question&&Array.isArray(q.options)&&q.options.length>=2).slice(0,5)
    .map(q=>{const options=q.options.slice(0,4).map(String);let correctAnswer=String(q.correctAnswer||options[0]);
      if(!options.includes(correctAnswer)) correctAnswer=options[0];
      return {question:String(q.question),options,correctAnswer};});
  const studyPlan=(Array.isArray(d.studyPlan)?d.studyPlan:[]).map(String).slice(0,7);
  if(!summary||flashcards.length<3||quiz.length<3||studyPlan.length<3) throw new Error("incomplete AI output");
  return {summary,flashcards,quiz,studyPlan,source:"groq-live"};
}

export default async function handler(req,res){
  if(req.method!=="POST") return res.status(405).json({error:"POST only"});
  let body=req.body;
  if(typeof body==="string"){try{body=JSON.parse(body);}catch{body={};}}
  const text=String(body?.text||"").trim();
  if(text.length<40) return res.status(400).json({error:"Paste a bit more notes first (at least a few sentences)."});
  const clipped=text.slice(0,12000);
  if(!process.env.GROQ_API_KEY) return res.status(200).json(fallback(clipped));
  try{
    const out=await groqJSON({system:SYSTEM,user:clipped});
    return res.status(200).json(normalise(out));
  }catch(e){
    // Never die on stage: fall back, but say so honestly in `source`.
    return res.status(200).json({...fallback(clipped),note:"Live AI unavailable, showing scripted fallback."});
  }
}
