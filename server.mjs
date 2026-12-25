import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

import {fixtures,ERR,checkLang,checkedText,validateWav,createSarvam} from './provider.mjs';
export {validateWav,createSarvam};

const paths={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/sample-telugu.wav':'sample-telugu.wav','/sample-hindi.wav':'sample-hindi.wav'};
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
   if(req.method==='GET'&&paths[path]){const name=paths[path];const c=await readFile(new URL('public/'+name,import.meta.url));res.writeHead(200,{...headers,'content-type':name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.wav')?'audio/wav':'text/javascript; charset=utf-8'});return res.end(c);}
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

