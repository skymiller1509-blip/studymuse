// Shared Groq caller. Free tier, OpenAI-compatible.
// Env: GROQ_API_KEY. Model defaults to openai/gpt-oss-20b (override GROQ_MODEL).
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}
const CACHE_TTL_MS=10*60*1000, CACHE_MAX=100, _cache=new Map();
function cacheGet(k){const h=_cache.get(k);if(!h)return undefined;if(Date.now()>h.exp){_cache.delete(k);return undefined;}_cache.delete(k);_cache.set(k,h);return h.value;}
function cacheSet(k,v){_cache.set(k,{value:v,exp:Date.now()+CACHE_TTL_MS});while(_cache.size>CACHE_MAX)_cache.delete(_cache.keys().next().value);}

export async function groqJSON({system,user,temperature=0.3,maxTokens=1800}){
  const key=JSON.stringify({MODEL,system,user});
  const hit=cacheGet(key); if(hit!==undefined) return hit;
  const body={model:MODEL,temperature,max_tokens:maxTokens,response_format:{type:"json_object"},
    messages:[{role:"system",content:system},{role:"user",content:typeof user==="string"?user:JSON.stringify(user)}]};
  for(let attempt=0;attempt<2;attempt++){
    const r=await fetch(GROQ_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${process.env.GROQ_API_KEY}`},body:JSON.stringify(body)});
    if(r.status===429&&attempt===0){await sleep(Math.min(parseFloat(r.headers.get("retry-after")||"2")*1000,4000));continue;}
    if(!r.ok){const d=await r.text();const e=new Error(`groq ${r.status}: ${d}`);e.status=r.status;throw e;}
    const data=await r.json();
    const parsed=JSON.parse(data.choices[0].message.content);
    cacheSet(key,parsed); return parsed;
  }
  throw new Error("groq rate-limited twice");
}
