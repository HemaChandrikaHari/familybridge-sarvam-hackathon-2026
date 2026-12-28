import test from 'node:test';
import assert from 'node:assert/strict';
import {createContext,runInContext} from 'node:vm';
import {createApp} from '../server.mjs';

test('onboarding is served and guides an example, edit and reset without cloud calls',async t=>{
 const server=createApp();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 const html=await (await fetch(base)).text();
 assert.match(html, /id="purpose"[^>]*>[^<]*family[^<]*Telugu[^<]*Hindi/i);
 assert.match(html, /id="example-result-link"/);
 assert.match(html, /id="how-it-works"[\s\S]*?1\. Choose[\s\S]*?2\. Review[\s\S]*?3\. Share/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const el=()=>({value:'',textContent:'',checked:false,hidden:false,disabled:false,listeners:{},addEventListener(k,fn){this.listeners[k]=fn;},pause(){},removeAttribute(){},setAttribute(k,v){this[k]=v;}});
 const elements=Object.fromEntries(ids.map(id=>[id,el()]));
 const samples=['visit','wellbeing'].map(demo=>({...el(),dataset:{demo}}));
 elements.source.value='te-IN';elements.target.value='hi-IN';
 const calls=[];
 const context=createContext({document:{getElementById:id=>elements[id],querySelectorAll:q=>q==='[data-demo]'?samples:[]},fetch:async(path,options)=>{calls.push(path);return fetch(base+path,options)},URL,Blob,console,AbortController,setTimeout,clearTimeout});
 runInContext(await(await fetch(base+'/app.js')).text(),context);
 for(let i=0;i<50&&!elements.status.textContent;i++)await new Promise(r=>setTimeout(r,10));
 assert.match(elements['next-step'].textContent,/fictional example/i);
 await samples[0].listeners.click();
 assert.match(elements['next-step'].textContent,/compare.*copy/i);
 assert.match(elements['original-review'].textContent,/ఆదివారం/);
 assert.equal(elements['original-review'].hidden,false);
 assert.equal(elements['example-result-link'].hidden,false);
 assert.equal(elements.copy.disabled,false);
 assert.equal(elements.translate.disabled,true);
 elements.original.value='Edited caption';elements.original.listeners.input();
 assert.match(elements['next-step'].textContent,/live AI.*fictional example/i);
 assert.equal(elements['original-review'].hidden,true);
 assert.equal(elements['example-result-link'].hidden,true);
 assert.equal(elements.copy.disabled,true);
 elements.reset.listeners.click();
 assert.match(elements['next-step'].textContent,/fictional example/i);
 assert.ok(calls.every(p=>['/api/status','/api/demo'].includes(p)),calls.join(','));
});

test('reviewer unlock status is latest-wins and slow status does not wedge local controls',async()=>{
 const [source,html]=await Promise.all([
   import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/app.js',import.meta.url),'utf8')),
   import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/index.html',import.meta.url),'utf8'))
 ]);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const el=()=>({value:'',textContent:'',checked:false,hidden:false,disabled:false,listeners:{},addEventListener(k,fn){this.listeners[k]=fn;},pause(){},removeAttribute(){},setAttribute(k,v){this[k]=v;}});
 const e=Object.fromEntries(ids.map(id=>[id,el()]));
 e.source.value='te-IN';e.target.value='hi-IN';
 const off={hosted:true,live:false,remaining:0,requestCap:30,reason:'locked'},on={...off,live:true,remaining:29,reason:'unlocked'};
 let firstResolve;
 const fetcher=async(path,opts)=>{
  if(path!=='/api/status')throw Error('Only synthetic status expected');
  const supplied=opts.headers['x-reviewer-code'];
  if(supplied==='fixture-first')return await new Promise(r=>{firstResolve=()=>r(Response.json(on))});
  if(supplied==='fixture-slow')return await new Promise(()=>{});
  return Response.json(off);
 };
 const context=createContext({document:{getElementById:id=>e[id],querySelectorAll:()=>[]},fetch:fetcher,URL,Blob,console,AbortController,setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,60)),clearTimeout});
 runInContext(source,context);await new Promise(r=>setImmediate(r));
 e['reviewer-code'].value='fixture-first';const first=e['reviewer-form'].listeners.submit({preventDefault(){}});
 await new Promise(r=>setImmediate(r));assert.equal(typeof firstResolve,'function');
 e['reviewer-code'].value='fixture-second';await e['reviewer-form'].listeners.submit({preventDefault(){}});
 firstResolve();await first;
 assert.match(e['reviewer-note'].textContent,/valid private code/i);
 assert.match(e.status.textContent,/live AI off/i);
 e['reviewer-code'].value='fixture-slow';
 const slow=await Promise.race([e['reviewer-form'].listeners.submit({preventDefault(){}}).then(()=>true),new Promise(r=>setTimeout(()=>r(false),150))]);
 assert.equal(slow,true);
 assert.match(e.status.textContent,/unavailable/i);
 assert.equal(e.unlock.disabled,false);
});
