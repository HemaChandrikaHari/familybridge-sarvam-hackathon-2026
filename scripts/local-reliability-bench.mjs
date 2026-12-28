// Bounded local synthetic QA; no external network, Sarvam cost, or production load.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createWorker} from '../worker/worker.mjs';
const origin='https://local-fixture.invalid',code='test-local-fixture';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../worker/schema.sql',import.meta.url),'utf8'));
const QUOTA={prepare:q=>({first:async()=>db.prepare(q).get()??null})};
let mockCalls=0;
const worker=createWorker({fetcher:async()=>{mockCalls++;await new Promise(r=>setTimeout(r,3));return Response.json({translated_text:'नमस्ते'})}});
const env={QUOTA,REVIEW_ORIGIN:origin,REVIEWER_CODE:code,SARVAM_API_KEY:'test-fixture-key'};
async function run(path,body,authorized=false){
 const t=performance.now();const response=await worker.fetch(new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...(authorized?{'x-reviewer-code':code}:{})},body:JSON.stringify(body)}),env);
 await response.json();
 return {status:response.status,ms:performance.now()-t};
}
function report(name,rows){
 const times=rows.map(x=>x.ms).sort((a,b)=>a-b);
 return {name,n:rows.length,counts:rows.reduce((m,x)=>(m[x.status]=(m[x.status]??0)+1,m),{}),p50_ms:Math.round(times[Math.floor(times.length*.5)]*100)/100,p95_ms:Math.round(times[Math.ceil(times.length*.95)-1]*100)/100,max_ms:Math.round(times.at(-1)*100)/100};
}
const demo=[];for(let n=0;n<50;n+=5){demo.push(...await Promise.all(Array.from({length:5},()=>run('/api/demo',{id:'visit'}))))}
assert.equal(mockCalls,0);assert.ok(demo.every(x=>x.status===200));
const mock=[];for(let n=0;n<40;n+=8){mock.push(...await Promise.all(Array.from({length:8},()=>run('/api/translate',{source:'te-IN',target:'hi-IN',text:'నమస్తే',consent:true},true))))}
assert.equal(mockCalls,30);assert.equal(mock.filter(x=>x.status===429).length,10);assert.equal(mock.filter(x=>x.status===200).length,30);assert.equal(db.prepare('SELECT used FROM budget').get().used,30);
console.log(JSON.stringify({mode:'isolated Node Web API + in-memory SQLite + synthetic 3ms provider delay; not deployed latency or distributed D1 simulation',calls_to_sarvam:0,public_fixture:report('50 public synthetic fixture requests, concurrency 5',demo),bounded_mock:report('40 synthetic provider requests, concurrency 8',mock),mock_calls:mockCalls,cap:30},null,2));
db.close();
