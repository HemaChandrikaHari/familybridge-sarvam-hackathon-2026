import {Buffer} from 'node:buffer';
import {fixtures,ERR,checkLang,checkedText,validateWav,createSarvam,withDeadline} from '../provider.mjs';
const cap=30, maxBody=1300000;
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','permissions-policy':'microphone=(self), camera=(), geolocation=()','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const response=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
async function authorized(req,env){const supplied=req.headers.get('x-reviewer-code')??'';const expected=env.REVIEWER_CODE??'';if(!expected||!supplied||supplied.length>128||expected.length>128)return false;const a=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(supplied))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(expected)));let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
async function budget(env,ms){try{const b=await withDeadline(()=>env.QUOTA.prepare('SELECT used, disabled FROM budget WHERE id=1').first(),ms);if(!b||!Number.isInteger(b.used)||b.used<0||b.used>cap||![0,1].includes(b.disabled))throw Error();return b;}catch{throw ERR('Live quota unavailable. No provider request was made.',503);}}
async function reserve(env,ms){let value;try{value=await withDeadline(()=>env.QUOTA.prepare('UPDATE budget SET used=used+1 WHERE id=1 AND disabled=0 AND used<30 RETURNING used').first(),ms);}catch{throw ERR('Live quota unavailable. No provider request was made.',503);}if(value===null){const b=await budget(env,ms);if(b.disabled)throw ERR('Live access paused after provider rejection.',503);throw ERR('The reviewer demo has reached its shared 30-request cap. Try the fictional examples.',429);}if(!Number.isInteger(value.used)||value.used<1||value.used>cap)throw ERR('Live quota unavailable.',503);}
async function lock(env,ms){try{await withDeadline(()=>env.QUOTA.prepare('UPDATE budget SET disabled=1 WHERE id=1 RETURNING disabled').first(),ms);}catch{throw ERR('Failed closed on provider rejection.',503);}}
async function json(req,deadlineMs){
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw ERR('Expected JSON.',415);
 const rawLength=req.headers.get('content-length');if(rawLength!==null&&Number(rawLength)>maxBody)throw ERR('Request too large.',413);
 const reader=req.body?.getReader();if(!reader)throw ERR('Empty request.');
 let bytes=0;const chunks=[];
 try{
  await withDeadline(async()=>{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBody)throw ERR('Request too large.',413);chunks.push(value);}},deadlineMs,()=>{void reader.cancel().catch(()=>{});});
 }catch(e){void reader.cancel().catch(()=>{});throw e.message==='Service deadline exceeded. No automatic retry.'?ERR('Request body timed out.',408):e;}
 finally{reader.releaseLock();}
 let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,bytes)));}catch{throw ERR('Invalid JSON.');}
 if(!data||typeof data!=='object'||Array.isArray(data))throw ERR('Invalid request.');return data;
}
export function createWorker({fetcher=fetch,quotaTimeoutMs=4000,bodyTimeoutMs=10000}={}) {return {async fetch(req,env){try{
 const u=new URL(req.url);if(u.origin!==env.REVIEW_ORIGIN)throw ERR('Invalid review origin.',403);const path=u.pathname;
 if(req.method==='GET'&&['/','/index.html','/app.js','/style.css','/sample-telugu.wav','/sample-hindi.wav'].includes(path)){const r=await env.ASSETS.fetch(req);const h=new Headers(r.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(r.body,{status:r.status,headers:h});}
 if(req.method==='GET'&&path==='/api/status'){if(!await authorized(req,env))return response(200,{live:false,remaining:0,requestCap:cap,hosted:true,reason:'locked'});if(!env.SARVAM_API_KEY)return response(200,{live:false,remaining:0,requestCap:cap,hosted:true,reason:'unavailable'});try{const b=await budget(env,quotaTimeoutMs);const remaining=b.disabled?0:cap-b.used;return response(200,{live:!b.disabled&&remaining>0,remaining,requestCap:cap,hosted:true,reason:b.disabled?'paused':remaining?'unlocked':'exhausted'});}catch{return response(200,{live:false,remaining:0,requestCap:cap,hosted:true,reason:'unavailable'});}}
 if(req.method!=='POST'||!['/api/demo','/api/transcribe','/api/translate','/api/speak'].includes(path))return response(404,{error:'Not found.'});
 if(req.headers.get('origin')!==u.origin)throw ERR('Cross-origin requests are forbidden.',403);
 if(path!=='/api/demo'&&!await authorized(req,env))throw ERR('Enter the private reviewer access code to enable live AI.',401);
 const d=await json(req,bodyTimeoutMs);if(path==='/api/demo'){if(typeof d.id!=='string'||!Object.hasOwn(fixtures,d.id))throw ERR('Unknown sample.');return response(200,{...fixtures[d.id],mode:'synthetic'});}
 if(d.consent!==true)throw ERR('Consent to the cloud processing is required.');if(!env.SARVAM_API_KEY)throw ERR('Live access is unavailable.',503);
 let audio,text;if(path==='/api/transcribe'){checkLang(d.source);if(typeof d.audio!=='string'||d.audio.length>1280060||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.audio))throw ERR('Select a valid WAV recording.');audio=Buffer.from(d.audio,'base64');validateWav(audio);}else if(path==='/api/speak'){checkLang(d.language);text=checkedText(d.text);if([...text].length>300)throw ERR('Spoken captions are limited to 300 characters.');}else{checkLang(d.source,d.target);text=checkedText(d.text);}
 await reserve(env,quotaTimeoutMs);const provider=createSarvam({key:env.SARVAM_API_KEY,confirmed:true,limit:1,fetcher:async(...args)=>{const r=await fetcher(...args);if([401,402,403,429].includes(r.status))await lock(env,quotaTimeoutMs);return r;}});
 if(path==='/api/transcribe')return response(200,{original:await provider.transcribe(audio,d.source),mode:'live'});if(path==='/api/speak')return response(200,{audio:await provider.speak(text,d.language),mode:'live'});return response(200,{translation:await provider.translate(text,d.source,d.target),mode:'live'});
 }catch(e){return response(e.status||500,{error:e.status?e.message:'Unexpected service error. No automatic retry.'});}}};}
export default createWorker();
