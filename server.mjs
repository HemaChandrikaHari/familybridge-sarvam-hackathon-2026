import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const LANGS = new Set(['te-IN','hi-IN']);
const ERR=(message,status=400)=>Object.assign(new Error(message),{status});
const fixtures={
 visit:{title:'Sunday family visit',source:'te-IN',target:'hi-IN',original:'అమ్మా, ఆదివారం సాయంత్రం ఆరు గంటలకు ఇంటికి వస్తాను. కలిసి భోజనం చేద్దాం.',translation:'माँ, रविवार शाम छह बजे घर आऊँगी। हम साथ में खाना खाएँगे।'},
 wellbeing:{title:'A message from home',source:'hi-IN',target:'te-IN',original:'बेटा, मैं ठीक हूँ। आज आराम से खाना खा लेना और हमारे साथ बात करने के लिए समय निकालना।',translation:'బిడ్డా, నేను బాగున్నాను. ఈరోజు ప్రశాంతంగా భోజనం చేసి, మాతో మాట్లాడటానికి సమయం కేటాయించు.'}
};
export function validateWav(b) {
 if (!Buffer.isBuffer(b)||b.length<46||b.length>960044||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,16)!=='WAVEfmt '||b.readUInt32LE(4)!==b.length-8||
 b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==16000||b.readUInt32LE(28)!==32000||b.readUInt16LE(32)!==2||b.readUInt16LE(34)!==16||b.toString('ascii',36,40)!=='data'||b.readUInt32LE(40)!==b.length-44||(b.length-44)%2) throw ERR('Audio must be 16 kHz mono PCM WAV, 30 seconds or shorter.');
 return (b.length-44)/32000;
}
function checkLang(a,b){if(!LANGS.has(a)||(b!==undefined&&(!LANGS.has(b)||a===b)))throw ERR('Select Telugu and Hindi in opposite directions.');}
function checkedText(s){if(typeof s!=='string'||!s.trim()||[...s].length>1000)throw ERR('Enter a non-empty caption of at most 1,000 characters.');return s.trim();}
export function createSarvam({key='',confirmed=false,fetcher=fetch,limit=8}={}){
 let used=0,disabled=false,busy=false;
 const enabled=()=>Boolean(key&&confirmed&&!disabled);
 const remaining=()=>enabled()?Math.max(0,Math.min(8,limit)-used):0;
 async function call(path,body,contentType){
  if(disabled)throw ERR('Provider disabled after a credit or authentication error.',503);
  if(!key||!confirmed)throw ERR('Live mode is off until free credits are verified and explicitly enabled.',503);
  if(used>=Math.min(8,limit))throw ERR('Local request limit reached. Do not restart to bypass verified free-credit limits.',429);
  if(busy)throw ERR('Another request is running. Wait for it to finish.',429);
  busy=true;used++;
  try{
   const headers={'api-subscription-key':key};if(contentType)headers['content-type']=contentType;
   let r;
   try{r=await fetcher('https://api.sarvam.ai'+path,{method:'POST',headers,body,signal:AbortSignal.timeout(25000),redirect:'error'});}catch{throw ERR('Could not reach Sarvam. No automatic retry.',502);}
   if([401,402,403,429].includes(r.status)){disabled=true;throw ERR('Sarvam rejected the request. Check credits or account access; live mode is disabled.',503);}
   if(!r.ok)throw ERR('Sarvam could not complete this request. No automatic retry.',502);
   let data;try{data=await r.json();}catch{throw ERR('Unexpected response from Sarvam.',502);}
   return data;
  }finally{busy=false;}
 }
 return {
  status:()=>({live:enabled(),remaining:remaining(),requestCap:Math.min(8,limit)}),
  async transcribe(wav,source){validateWav(wav);checkLang(source);const form=new FormData();form.set('file',new Blob([wav],{type:'audio/wav'}),'voice-note.wav');form.set('model','saaras:v4');form.set('mode','transcribe');form.set('language_code',source);
   const r=await call('/speech-to-text',form);if(typeof r?.transcript!=='string'||!r.transcript.trim())throw ERR('No usable speech detected. Type a caption or try a shorter clear recording.',422);return r.transcript.trim();},
  async translate(text,source,target){checkLang(source,target);text=checkedText(text);const r=await call('/translate',JSON.stringify({input:text,source_language_code:source,target_language_code:target,model:'sarvam-translate:v1',mode:'formal'}),'application/json');if(typeof r?.translated_text!=='string'||!r.translated_text.trim())throw ERR('No usable translation returned.',502);return r.translated_text.trim();},
  async speak(text,language){checkLang(language);text=checkedText(text);if([...text].length>300)throw ERR('Spoken captions are limited to 300 characters.');const speaker=language==='te-IN'?'kavitha_te_conversation':'aparna_hi_customer';const r=await call('/text-to-speech',JSON.stringify({text,language_code:language,model:'bulbul:v4-flash',speaker,speech_sample_rate:16000,output_audio_codec:'wav'}),'application/json');const audio=r?.audios?.[0];if(typeof audio!=='string'||audio.length>4000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(audio))throw ERR('No valid speech audio returned.',502);const wav=Buffer.from(audio,'base64');if(wav.length<44||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')throw ERR('Invalid speech audio returned.',502);return wav.toString('base64');}
 };
}

const paths={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"};
async function json(req){
 if(req.headers['content-type']?.split(';')[0]!=='application/json')throw ERR('Expected JSON.',415);
 const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>1300000)throw ERR('Request too large.',413);chunks.push(c);}
 let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw ERR('Invalid JSON.');}if(!data||typeof data!=='object'||Array.isArray(data))throw ERR('Invalid request.');return data;
}
function response(res,status,data){res.writeHead(status,{...headers,'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));}
export function createApp({provider=createSarvam({})}={}){
 return createServer(async (req,res)=>{
  try{
   if(!/^(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?$/.test(req.headers.host||''))throw ERR('Only local loopback hosts are allowed.',403);
   const path=new URL(req.url,'http://localhost').pathname;
   if(req.method==='GET'&&paths[path]){const name=paths[path];const c=await readFile(new URL('public/'+name,import.meta.url));res.writeHead(200,{...headers,'content-type':name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});return res.end(c);}
   if(req.method==='GET'&&path==='/api/status')return response(res,200,provider.status());
   if(req.method!=='POST'||!['/api/demo','/api/transcribe','/api/translate','/api/speak'].includes(path))return response(res,404,{error:'Not found.'});
   if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)throw ERR('Cross-origin requests are forbidden.',403);
   const d=await json(req);
   if(path==='/api/demo'){if(typeof d.id!=='string'||!Object.hasOwn(fixtures,d.id))throw ERR('Unknown sample.');return response(res,200,{...fixtures[d.id],mode:'synthetic'});}
   if(d.consent!==true)throw ERR('Consent to the cloud processing is required.');
   if(path==='/api/transcribe'){
    checkLang(d.source);
    if(typeof d.audio!=='string'||d.audio.length>1280060||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.audio))throw ERR('Select a valid WAV recording.');
    const wav=Buffer.from(d.audio,'base64');validateWav(wav);
    return response(res,200,{original:await provider.transcribe(wav,d.source),mode:'live'});
   }
   if(path==='/api/speak'){checkLang(d.language);return response(res,200,{audio:await provider.speak(checkedText(d.text),d.language),mode:'live'});}
   checkLang(d.source,d.target);return response(res,200,{translation:await provider.translate(checkedText(d.text),d.source,d.target),mode:'live'});
  }catch(e){return response(res,e.status||500,{error:e.status?e.message:'Unexpected local error.'});}
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||4175);
 const provider=createSarvam({key:process.env.SARVAM_API_KEY,confirmed:process.env.SARVAM_FREE_CREDIT_CONFIRMED==='1'});
 createApp({provider}).listen(port,'127.0.0.1',()=>console.log('FamilyBridge listening at http://127.0.0.1:'+port));
}

