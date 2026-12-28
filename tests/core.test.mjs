import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp,validateWav,createSarvam} from '../server.mjs';
const wav=(seconds=1)=>{
 const b=Buffer.alloc(44+32000*seconds); b.write('RIFF'); b.writeUInt32LE(b.length-8,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b;
};
test('only bounded true PCM WAV can reach provider',()=>{
 assert.equal(validateWav(wav()),1);assert.throws(()=>validateWav(wav(31))); assert.throws(()=>validateWav(Buffer.from('fake')));
});
test('live adapter requests explicit supported models and typed parameters',async()=>{
 let calls=[];const fetcher=async (url,opts)=>{calls.push([url,opts]);return Response.json(url.endsWith('translate')?{translated_text:'घर आना'}:{transcript:'ఇంటికి రా'})};
 const p=createSarvam({key:'fixture',confirmed:true,fetcher});assert.equal(await p.transcribe(wav(),'te-IN'),'ఇంటికి రా');assert.equal(await p.translate('ఇంటికి రా','te-IN','hi-IN'),'घर आना');
 assert.equal(calls[0][1].body.get('model'),'saaras:v4');assert.equal(calls[0][1].body.get('mode'),'transcribe');
 const t=JSON.parse(calls[1][1].body);assert.equal(t.model,'sarvam-translate:v1');assert.equal(t.target_language_code,'hi-IN');assert.equal(t.input,'ఇంటికి రా');
});
test('adapter fails closed without verified credit and after cap',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return Response.json({translated_text:'ok'})};
 const off=createSarvam({key:'fixture',confirmed:false,fetcher});await assert.rejects(()=>off.translate('abc','te-IN','hi-IN'),/credit/i);assert.equal(calls,0);
 const p=createSarvam({key:'fixture',confirmed:true,fetcher,limit:1});await p.translate('abc','te-IN','hi-IN');await assert.rejects(()=>p.translate('abc','te-IN','hi-IN'),/limit/i);assert.equal(calls,1);
});
test('payment rejection disables provider without retries, and does not leak body',async()=>{
 let calls=0;const p=createSarvam({key:'fixture',confirmed:true,fetcher:async()=>{calls++;return new Response('SECRET TOKEN HTTP ERROR',{status:402})}});
 await assert.rejects(()=>p.translate('a','te-IN','hi-IN'),/credits/i);await assert.rejects(()=>p.translate('a','te-IN','hi-IN'),/disabled/i);assert.equal(calls,1);
});
test('HTTP entry point enforces consent, language restrictions, and offline demo distinction',async(t)=>{
 const app=createApp({provider:createSarvam({})});await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const u='http://127.0.0.1:'+app.address().port;
 const request=async(path,obj)=>{const r=await fetch(u+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(obj)});return [r.status,await r.json()]};
 assert.equal((await fetch(u)).status,200);
 const d=await request('/api/demo',{id:'visit'});assert.equal(d[0],200);assert.equal(d[1].mode,'synthetic');
 assert.equal((await request('/api/translate',{text:'hi',source:'te-IN',target:'hi-IN'}))[0],400);
 assert.equal((await request('/api/translate',{text:'hi',source:'xx',target:'hi-IN',consent:true}))[0],400);
 assert.equal((await request('/api/translate',{text:'hi',source:'te-IN',target:'hi-IN',consent:true}))[0],503);
 assert.equal((await request('/api/transcribe',{audio:'data:audio/wav;base64,AAAA',source:'te-IN',consent:true}))[0],400);
 const status=await (await fetch(u+'/api/status')).json();assert.equal(status.live,false);assert.equal(status.remaining,0);
});


test('rejects hostile Host, cross-origin callers, and non-JSON before consuming any credit',async(t)=>{
 let calls=0;const app=createApp({provider:createSarvam({key:'fixture',confirmed:true,fetcher:async()=>{calls++;return Response.json({translated_text:'ok'})}})});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>app.close());const u='http://127.0.0.1:'+app.address().port;
 const payload={text:'hello',source:'te-IN',target:'hi-IN',consent:true};
 const {request}=await import('node:http');
 const status=await new Promise((resolve,reject)=>{const q=request(u+'/api/translate',{method:'POST',headers:{host:'evil.example','content-type':'application/json'}},r=>{r.resume();resolve(r.statusCode)});q.on('error',reject);q.end(JSON.stringify(payload));});
 assert.equal(status,403);
 assert.equal((await fetch(u+'/api/translate',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:JSON.stringify(payload)})).status,403);
 assert.equal((await fetch(u+'/api/translate',{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(payload)})).status,415);
 assert.equal(calls,0);
});

test('speak route requires explicit consent, a bounded reviewed caption and supported language',async(t)=>{
 let calls=[]; const provider=createSarvam({key:'fixture',confirmed:true,limit:1,fetcher:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return Response.json({audios:[wav().toString('base64')]})}});
 const app=createApp({provider});await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>app.close());const base='http://127.0.0.1:'+app.address().port;
 const post=async(body)=>{const r=await fetch(base+'/api/speak',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return [r.status,await r.json()]};
 assert.equal((await post({text:'నమస్తే',language:'te-IN'}))[0],400);
 assert.equal((await post({text:'Hello',language:'en-IN',consent:true}))[0],400);
 assert.equal((await post({text:'x'.repeat(301),language:'te-IN',consent:true}))[0],400);
 assert.equal(calls.length,0);
 const [status,data]=await post({text:'నమస్తే',language:'te-IN',consent:true});assert.equal(status,200);assert.equal(data.mode,'live');assert.equal(data.audio,wav().toString('base64'));
 assert.equal(calls[0][0],'https://api.sarvam.ai/text-to-speech');assert.equal(calls[0][1].model,'bulbul:v4-flash');assert.equal(calls[0][1].speaker,'kavitha_te_conversation');assert.equal(calls[0][1].language_code,'te-IN');assert.equal(calls[0][1].text,'నమస్తే');
 assert.equal((await post({text:'नमस्ते',language:'hi-IN',consent:true}))[0],429);assert.equal(calls.length,1);
});
test('speech adapter rejects non-WAV provider response without exposing details',async()=>{
 const p=createSarvam({key:'fixture',confirmed:true,fetcher:async()=>Response.json({audios:[Buffer.from('not audio').toString('base64')]})});await assert.rejects(()=>p.speak('नमस्ते','hi-IN'),/audio/i);
});

test('translation adapter rejects a missing target without calling the provider',async()=>{
 let calls=0;const p=createSarvam({key:'fixture',confirmed:true,fetcher:async()=>{calls++;return Response.json({translated_text:'ok'})}});
 await assert.rejects(()=>p.translate('hello','te-IN'),/opposite directions/i);assert.equal(calls,0);assert.equal(p.status().remaining,8);
});
test('local HTTP translation rejects a missing target without calling the provider',async(t)=>{
 let calls=0;const p=createSarvam({key:'fixture',confirmed:true,fetcher:async()=>{calls++;return Response.json({translated_text:'ok'})}});
 const app=createApp({provider:p});await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const r=await fetch('http://127.0.0.1:'+app.address().port+'/api/translate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({source:'te-IN',text:'hello',consent:true})});
 assert.deepEqual([r.status,calls,p.status().remaining],[400,0,8]);
});

test('provider JSON response is bounded even with no content-length',async()=>{
 let calls=0;
 const p=createSarvam({key:'fixture',confirmed:true,fetcher:async()=>{
  calls++;const data=JSON.stringify({translated_text:'ok',padding:'x'.repeat(70000)});
  return new Response(data,{headers:{'content-type':'application/json'}});
 }});
 await assert.rejects(()=>p.translate('నమస్తే','te-IN','hi-IN'),e=>e.status===502&&/response/i.test(e.message));
 assert.equal(calls,1);
});
test('provider fetch and response stalls return a bounded failure, not a retry',async()=>{
 for(const fetcher of [
   ()=>new Promise(()=>{}),
   ()=>Promise.resolve(new Response(new ReadableStream({pull(){return new Promise(()=>{});}}),{headers:{'content-type':'application/json'}}))
 ]){
  let calls=0; const p=createSarvam({key:'fixture',confirmed:true,timeoutMs:15,fetcher:(...args)=>{calls++;return fetcher(...args);}});
  const result=await Promise.race([p.translate('నమస్తే','te-IN','hi-IN').then(()=>null,e=>e),new Promise(r=>setTimeout(()=>r('stalled'),100))]);
  assert.equal(result?.status,502);
  assert.equal(calls,1);
 }
});
