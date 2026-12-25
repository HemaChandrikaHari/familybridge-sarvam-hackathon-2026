const $=id=>document.getElementById(id);
let live=false, busy=false, wav=null, previewUrl=null, recorder=null, stream=null, timeout=null, generation=0, outputKind='', spokenBlob=null, spokenUrl=null;
const notice=s=>{$('notice').textContent=s;};
const setStatus=s=>{$('status').textContent=s.live?(s.remaining>0?'Live mode enabled · '+s.remaining+' local requests left':'Live request cap exhausted · cloud actions off'):'Offline example mode · cloud actions off';live=s.live&&s.remaining>0;controls();};
async function api(path,body){const r=await fetch(path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:undefined);const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed.');return data;}
async function refresh(){try{setStatus(await api('/api/status'));}catch{live=false;$('status').textContent='Server unavailable · cloud actions off';controls();}}
function controls(){
 $('transcribe').disabled=busy||!!recorder||!live||!wav||!$('audio-consent').checked;
 $('translate').disabled=busy||!!recorder||!live||!$('original').value.trim()||!$('text-consent').checked;
 $('speak').disabled=busy||!!recorder||!live||!$('translated').value.trim()||[...$('translated').value.trim()].length>300||!$('speech-consent').checked; $('download-audio').disabled=busy||!spokenBlob; $('translated').disabled=busy||!!recorder;
 $('copy').disabled=busy||!$('translated').value.trim();$('download').disabled=$('copy').disabled;
 $('original').disabled=busy||!!recorder;$('source').disabled=busy||!!recorder;$('target').disabled=busy||!!recorder;$('file').disabled=busy||!!recorder;$('record').disabled=busy||!!recorder;
 document.querySelectorAll('[data-demo]').forEach(el=>el.disabled=busy||!!recorder);
}
function clearSpeech(){spokenBlob=null;if(spokenUrl)URL.revokeObjectURL(spokenUrl);spokenUrl=null;$('spoken-preview').pause();$('spoken-preview').removeAttribute('src');$('spoken-preview').hidden=true;$('speech-consent').checked=false;}
function clearOutput(){clearSpeech();outputKind='';$('translated').value='';$('translated').readOnly=true;$('provenance').textContent='No translation yet.';controls();}
function changed(){generation++;clearOutput();}
function setPair(source,target){$('source').value=source;$('target').value=target;}
$('source').addEventListener('change',()=>{const source=$('source').value;setPair(source,source==='te-IN'?'hi-IN':'te-IN');changed();});
$('target').addEventListener('change',()=>{const target=$('target').value;setPair(target==='te-IN'?'hi-IN':'te-IN',target);changed();});
$('original').addEventListener('input',changed);
for(const id of ['audio-consent','text-consent','speech-consent'])$(id).addEventListener('input',controls);
$('translated').addEventListener('input',()=>{generation++;clearSpeech();controls();});
function caption(kind,text){clearSpeech();outputKind=kind;$('translated').value=text;$('translated').readOnly=false;$('provenance').textContent=kind==='synthetic'?'Fictional example · pre-written translation':'Live Sarvam Translate result · reviewed caption';controls();}
async function work(fn){if(busy)return;const g=++generation;busy=true;controls();notice('Working…');try{await fn(g);}catch(e){if(g===generation)notice(e.message);}finally{busy=false;await refresh();}}
document.querySelectorAll('[data-demo]').forEach(b=>b.addEventListener('click',()=>work(async g=>{const r=await api('/api/demo',{id:b.dataset.demo});if(g!==generation)return;clearMedia();setPair(r.source,r.target);$('original').value=r.original;$('audio-consent').checked=false;$('text-consent').checked=false;caption(r.mode,r.translation);notice('Fictional example loaded. No external calls made.');})));
function clearMedia(){wav=null;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').removeAttribute('src');$('preview').hidden=true;$('file').value='';}
async function toWav(blob){
 if(blob.size>8*1024*1024)throw Error('Choose an audio file below 8 MB and 30 seconds.');
 const context=new AudioContext();try{
 const decoded=await context.decodeAudioData(await blob.arrayBuffer());if(decoded.duration>30||decoded.duration<=0)throw Error('Choose or record an audio note no longer than 30 seconds.');
 const frames=Math.max(1,Math.ceil(decoded.duration*16000)), offline=new OfflineAudioContext(1,frames,16000), source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start(0);const samples=(await offline.startRendering()).getChannelData(0);
 const buffer=new ArrayBuffer(44+samples.length*2),d=new DataView(buffer);const ascii=(o,s)=>{[...s].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));};ascii(0,'RIFF');d.setUint32(4,buffer.byteLength-8,true);ascii(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);ascii(36,'data');d.setUint32(40,buffer.byteLength-44,true);samples.forEach((s,i)=>d.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,s))*32767),true));return new Blob([buffer],{type:'audio/wav'});
 }finally{await context.close();}
}
async function importAudio(blob){const g=++generation;clearOutput();clearMedia();$('original').value='';$('text-consent').checked=false;$('audio-consent').checked=false;try{const converted=await toWav(blob);if(g!==generation)return;wav=converted;previewUrl=URL.createObjectURL(wav);$('preview').src=previewUrl;$('preview').hidden=false;notice('Voice note ready locally. No upload yet.');}catch(e){notice(e.message||'Could not decode the recording.');}controls();}
$('file').addEventListener('change',()=>{const f=$('file').files[0];if(f)importAudio(f);});
function finishRecording(){if(recorder&&recorder.state==='recording')recorder.stop();}
$('record').addEventListener('click',async()=>{if(recorder||busy)return;try{if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error('Microphone recording is unavailable; import an audio file instead.');stream=await navigator.mediaDevices.getUserMedia({audio:true});const chunks=[];recorder=new MediaRecorder(stream);recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{clearTimeout(timeout);stream.getTracks().forEach(t=>t.stop());stream=null;recorder=null;$('stop').disabled=true;controls();importAudio(new Blob(chunks,{type:chunks[0]?.type||'audio/webm'}));};recorder.start();$('stop').disabled=false;controls();notice('Recording locally. Automatically stops after 28 seconds.');timeout=setTimeout(finishRecording,28000);}catch(e){stream?.getTracks().forEach(t=>t.stop());stream=null;recorder=null;controls();notice('Microphone unavailable. Choose an audio file instead.');}});
$('stop').addEventListener('click',finishRecording);
async function base64(blob){const bytes=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);}
$('transcribe').addEventListener('click',()=>work(async g=>{const r=await api('/api/transcribe',{source:$('source').value,consent:$('audio-consent').checked,audio:await base64(wav)});if(g!==generation)return;$('original').value=r.original;clearOutput();notice('Transcription ready. Review it before translating.');}));
$('translate').addEventListener('click',()=>work(async g=>{const r=await api('/api/translate',{source:$('source').value,target:$('target').value,consent:$('text-consent').checked,text:$('original').value});if(g!==generation)return;caption(r.mode,r.translation);notice('Translation returned. Review before sharing.');}));
$('speak').addEventListener('click',()=>work(async g=>{const r=await api('/api/speak',{language:$('target').value,text:$('translated').value,consent:$('speech-consent').checked});if(g!==generation)return;clearSpeech();const bytes=Uint8Array.from(atob(r.audio),c=>c.charCodeAt(0));spokenBlob=new Blob([bytes],{type:'audio/wav'});spokenUrl=URL.createObjectURL(spokenBlob);$('spoken-preview').src=spokenUrl;$('spoken-preview').hidden=false;notice('Synthetic voice ready. Listen and review before sharing.');}));
$('download-audio').addEventListener('click',()=>{if(!spokenBlob||!spokenUrl)return;const a=document.createElement('a');a.href=spokenUrl;a.download='family-caption.wav';a.click();notice('Audio downloaded locally. Nothing sent.');});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('translated').value);notice('Copied locally. Send only when you are ready.');}catch{notice('Copy unavailable. Select the caption manually.');}});
$('download').addEventListener('click',()=>{const a=document.createElement('a');const b=new Blob([$('translated').value],{type:'text/plain;charset=utf-8'});a.href=URL.createObjectURL(b);a.download='family-caption.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);notice('Caption downloaded. Nothing sent.');});
$('reset').addEventListener('click',()=>{generation++;if(recorder){recorder.onstop=null;finishRecording();clearTimeout(timeout);stream?.getTracks().forEach(t=>t.stop());stream=null;recorder=null;$('stop').disabled=true;}clearMedia();$('original').value='';$('audio-consent').checked=false;$('text-consent').checked=false;clearOutput();notice('Local note cleared.');});
refresh();
