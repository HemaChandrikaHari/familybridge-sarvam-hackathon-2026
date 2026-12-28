import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createWorker} from '../worker/worker.mjs';
const url='https://familybridge.example';
const code='test-reviewer-code-only';
function database(){const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../worker/schema.sql',import.meta.url),'utf8'));return {sql,prepare(q){return {async first(){return sql.prepare(q).get()??null;}};}};}
function setup(db=database(),fetcher=async()=>Response.json({translated_text:'नमस्ते'})) {const w=createWorker({fetcher});let env={QUOTA:db,REVIEWER_CODE:code,SARVAM_API_KEY:'test-provider-key',REVIEW_ORIGIN:url,ASSETS:{fetch:()=>new Response('FamilyBridge')}};return {db,env,req(path,{body,auth=code,origin=url,method=body?'POST':'GET'}={}){return w.fetch(new Request(url+path,{method,headers:{'content-type':'application/json',...(origin?{origin}:{}),...(auth?{'x-reviewer-code':auth}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);}};}
const body={source:'te-IN',target:'hi-IN',text:'నమస్తే',consent:true};
// The outer watchdog is only a test deadlock guard; Worker deadlines below are independently injected.
async function withWatchdog(promise,ms=15000){let timer;try{return await Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve({status:0}),ms)})]);}finally{clearTimeout(timer);}}
test('public fictional examples and protected capability status are distinct',async()=>{const s=setup();let r=await s.req('/api/demo',{auth:'',body:{id:'visit'}});assert.equal(r.status,200);assert.equal((await r.json()).mode,'synthetic');r=await s.req('/api/status',{auth:''});assert.equal((await r.json()).live,false);assert.equal((await (await s.req('/api/status')).json()).remaining,30);});
test('authorization, origin and changed consent block provider calls and do not spend quota',async()=>{let attempts=0;const s=setup(database(),async()=>{attempts++;return Response.json({translated_text:'ok'})});assert.equal((await s.req('/api/translate',{auth:'wrong',body})).status,401);assert.equal((await s.req('/api/translate',{origin:'https://evil.example',body})).status,403);assert.equal((await s.req('/api/translate',{origin:'',body})).status,403);assert.equal((await s.req('/api/translate',{body:{...body,consent:false}})).status,400);assert.equal((await s.req('/api/translate',{body:{...body,target:'te-IN'}})).status,400);assert.equal(attempts,0);assert.equal(s.db.sql.prepare('SELECT used FROM budget').get().used,0);});
test('successful provider call reserves durable quota across new worker instances; concurrent last slot is atomic',async()=>{let calls=0;const d=database(),f=async()=>{calls++;return Response.json({translated_text:'ok'})};d.sql.exec('UPDATE budget SET used=29');const a=setup(d,f),b=setup(d,f);let results=await Promise.all([a.req('/api/translate',{body}),b.req('/api/translate',{body})]);assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);assert.equal(calls,1);assert.equal(d.sql.prepare('SELECT used FROM budget').get().used,30);assert.equal((await setup(d,f).req('/api/translate',{body})).status,429);});
test('provider credit/authentication rejection permanently locks budget without refund and no retries',async()=>{let calls=0;const s=setup(database(),async()=>{calls++;return new Response('SECRET_ignored',{status:402})});const r=await s.req('/api/translate',{body});assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/SECRET/);assert.equal(s.db.sql.prepare('SELECT used FROM budget').get().used,1);assert.equal((await s.req('/api/translate',{body})).status,503);assert.equal(calls,1);});
test('database missing or unavailable is fail-closed but examples work',async()=>{let calls=0;const s=setup({prepare(){throw Error('db broken')}},async()=>{calls++;return Response.json({translated_text:'ok'})});assert.equal((await s.req('/api/translate',{body})).status,503);assert.equal((await s.req('/api/demo',{auth:'',body:{id:'visit'}})).status,200);assert.equal(calls,0);});

test('missing translation target is rejected before durable quota reservation or provider call',async()=>{
 let calls=0;const s=setup(database(),async()=>{calls++;return Response.json({translated_text:'ok'})});
 const {target,...missingTarget}=body;
 const r=await s.req('/api/translate',{body:missingTarget});
 assert.deepEqual([r.status,calls,s.db.sql.prepare('SELECT used FROM budget').get().used],[400,0,0]);
});

test('stalled quota reservation returns 503 and never calls provider; fictional examples still work',async()=>{
 let calls=0,startedAt;
 const w=createWorker({quotaTimeoutMs:15,fetcher:async()=>{calls++;return Response.json({translated_text:'ok'});}});
 const env={REVIEWER_CODE:code,SARVAM_API_KEY:'test-provider-key',REVIEW_ORIGIN:url,QUOTA:{prepare(){return{first(){startedAt=performance.now();return new Promise(()=>{});}};}}};
 const request=path=>new Request(url+path,{method:'POST',headers:{origin:url,'content-type':'application/json','x-reviewer-code':code},body:JSON.stringify(path==='/api/demo'?{id:'visit'}:body)});
 const r=await withWatchdog(w.fetch(request('/api/translate'),env));
 assert.equal(r.status,503);
 assert.ok(Number.isFinite(startedAt)&&performance.now()-startedAt>=10,'deadline measured from reservation entry');
 assert.equal(calls,0);
 assert.equal((await w.fetch(request('/api/demo'),env)).status,200);
});
test('partial request stalls before quota or provider call, returns 408',async()=>{
 let calls=0;
 const db=database();
 const w=createWorker({bodyTimeoutMs:15,fetcher:async()=>{calls++;return Response.json({translated_text:'ok'});}});
 const env={REVIEWER_CODE:code,SARVAM_API_KEY:'test-provider-key',REVIEW_ORIGIN:url,QUOTA:db};
 const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{'));},pull(){return new Promise(()=>{});}});
 const req=new Request(url+'/api/translate',{method:'POST',headers:{origin:url,'content-type':'application/json','x-reviewer-code':code},body:stream,duplex:'half'});
 const r=await withWatchdog(w.fetch(req,env));
 assert.equal(r.status,408);
 assert.equal(calls,0);assert.equal(db.sql.prepare('SELECT used FROM budget').get().used,0);
});
