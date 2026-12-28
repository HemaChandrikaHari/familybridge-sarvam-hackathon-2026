import {Buffer} from 'node:buffer';
const LANGS = new Set(['te-IN','hi-IN']);
export const ERR=(message,status=400)=>Object.assign(new Error(message),{status});
export async function withDeadline(operation,ms,onDeadline=()=>{}) {
 let timer;
 try{return await Promise.race([Promise.resolve().then(operation),new Promise((_,reject)=>{timer=setTimeout(()=>{reject(ERR('Service deadline exceeded. No automatic retry.',503));try{onDeadline();}catch{}},ms);})]);}
 finally{clearTimeout(timer);}
}
async function providerJSON(r,cap){
 let n=0;const chunks=[],reader=r.body?.getReader();
 if(!reader)throw ERR('Unexpected response from Sarvam.',502);
 try{
  if(Number(r.headers.get('content-length'))>cap)throw ERR('Provider response exceeds size limit.',502);
  while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>cap)throw ERR('Provider response exceeds size limit.',502);chunks.push(value);}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,n)));
 }catch(e){void reader.cancel().catch(()=>{});throw e.status?e:ERR('Unexpected response from Sarvam.',502);}
 finally{reader.releaseLock();}
}
export const fixtures={
 visit:{title:'Sunday family visit',source:'te-IN',target:'hi-IN',original:'అమ్మా, ఆదివారం సాయంత్రం ఆరు గంటలకు ఇంటికి వస్తాను. కలిసి భోజనం చేద్దాం.',translation:'माँ, रविवार शाम छह बजे घर आऊँगी। हम साथ में खाना खाएँगे।'},
 wellbeing:{title:'A message from home',source:'hi-IN',target:'te-IN',original:'बेटा, मैं ठीक हूँ। आज आराम से खाना खा लेना और हमारे साथ बात करने के लिए समय निकालना।',translation:'బిడ్డా, నేను బాగున్నాను. ఈరోజు ప్రశాంతంగా భోజనం చేసి, మాతో మాట్లాడటానికి సమయం కేటాయించు.'}
};
export function validateWav(b) {
 if (!Buffer.isBuffer(b)||b.length<46||b.length>960044||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,16)!=='WAVEfmt '||b.readUInt32LE(4)!==b.length-8||
 b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==16000||b.readUInt32LE(28)!==32000||b.readUInt16LE(32)!==2||b.readUInt16LE(34)!==16||b.toString('ascii',36,40)!=='data'||b.readUInt32LE(40)!==b.length-44||(b.length-44)%2) throw ERR('Audio must be 16 kHz mono PCM WAV, 30 seconds or shorter.');
 return (b.length-44)/32000;
}
// Single-language speech operations pass one argument; translation passes two, both required.
export function checkLang(a,b){if(!LANGS.has(a)||(arguments.length>1&&(!LANGS.has(b)||a===b)))throw ERR('Select Telugu and Hindi in opposite directions.');}
export function checkedText(s){if(typeof s!=='string'||!s.trim()||[...s].length>1000)throw ERR('Enter a non-empty caption of at most 1,000 characters.');return s.trim();}
export function createSarvam({key='',confirmed=false,fetcher=fetch,limit=8,timeoutMs=25000}={}){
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
   const abort=new AbortController();
   try {
    return await withDeadline(async()=>{
     const r=await fetcher('https://api.sarvam.ai'+path,{method:'POST',headers,body,signal:abort.signal,redirect:'error'});
     if([401,402,403,429].includes(r.status)){disabled=true;throw ERR('Sarvam rejected the request. Check credits or account access; live mode is disabled.',503);}
     if(!r.ok)throw ERR('Sarvam could not complete this request. No automatic retry.',502);
     return providerJSON(r,path==='/text-to-speech'?4200000:65536);
    },timeoutMs,()=>abort.abort());
   }catch(e){if(e.status&&e.message!=='Service deadline exceeded. No automatic retry.')throw e;throw ERR('Could not complete Sarvam response. No automatic retry.',502);}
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

