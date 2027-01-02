import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createSchoolBell} from '../school-bell.mjs';
import {BELL_SOUNDS,VOICE_SOUNDS,voiceForLabel,VOICE_PACK_VERSION} from '../../v47/school-bell-contract.mjs';
import {createHash} from 'node:crypto';
import {bellPreviewSamples} from '../../v47/school-bell-view.mjs';
const classic=bellPreviewSamples('classic'),double=bellPreviewSamples('double'),soft=bellPreviewSamples('soft');
for(const samples of [classic,double,soft]){assert.equal(samples.length,44100);assert(samples.some(x=>Math.abs(x)>.1));assert(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<.5))}
assert.notDeepEqual(classic,soft);assert.deepEqual(double.slice(0,17640),classic.slice(0,17640));
assert.notDeepEqual(double.slice(17640),classic.slice(17640));assert.throws(()=>bellPreviewSamples('unknown'));
const manifest=JSON.parse(await readFile(new URL('../../v47/school-bell-voice-pack.txt',import.meta.url),'utf8'));
assert.equal(manifest.version,VOICE_PACK_VERSION);assert.equal(manifest.ringCount,5);
assert.equal(manifest.ringStartMs,40);assert.equal(manifest.ringIntervalMs,900);assert.equal(manifest.ringDurationMs,720);assert.equal(manifest.speechStartMs,4850);
const sampleAt=ms=>44+32*ms;
const rms=(bytes,start,end)=>{
 let sum=0,n=0;for(let i=sampleAt(start);i<Math.min(sampleAt(end),bytes.length);i+=2){const x=bytes.readInt16LE(i)/32768;sum+=x*x;n++}return Math.sqrt(sum/n);
};
let commonPrefix;
for(const tone of BELL_SOUNDS){
 const bytes=await readFile(new URL('../../v47/school-bell-'+tone+'.wav',import.meta.url));
 assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,16),'WAVEfmt ');assert.equal(bytes.toString('ascii',36,40),'data');
 assert.equal(bytes.readUInt32LE(40),bytes.length-44);assert.equal(bytes.readInt16LE(20),1);assert.equal(bytes.readInt16LE(22),1);assert.equal(bytes.readInt16LE(34),16);
 if(VOICE_SOUNDS.includes(tone)){
  assert.equal(manifest.files[tone].bytes,bytes.length);assert.equal(manifest.files[tone].sha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(bytes.readUInt32LE(24),16000);assert(bytes.length>160000);assert(bytes.length<480000);
  const prefix=bytes.subarray(44,sampleAt(manifest.speechStartMs));
  if(commonPrefix)assert.deepEqual(prefix,commonPrefix);else commonPrefix=prefix;
  let firstRing;
  for(let i=0;i<manifest.ringCount;i++){
   const start=manifest.ringStartMs+i*manifest.ringIntervalMs,end=start+manifest.ringDurationMs;
   const ring=bytes.subarray(sampleAt(start),sampleAt(end));
   if(firstRing)assert.deepEqual(ring,firstRing);else firstRing=ring;
   assert(rms(bytes,start,start+200)>.04,'audible bell strike');
   const next=i===4?manifest.speechStartMs:start+manifest.ringIntervalMs;
   assert.equal(rms(bytes,end,next),0,'separate silent interval after strike');
  }
  assert(rms(bytes,manifest.speechStartMs,(bytes.length-44)/32)>.025,'speech audio after five rings');
 }
}
assert.equal(Object.keys(manifest.files).length,VOICE_SOUNDS.length);
assert.equal(voiceForLabel('First period'),'voice-period1');assert.equal(voiceForLabel('खाजा छुट्टी'),'voice-lunch-start');assert.equal(voiceForLabel('unknown'),null);
const schoolId='100000001',uid='fixture-admin';
const db=new Map([['schools/'+schoolId,{id:schoolId,active:true}],['schools/'+schoolId+'/members/'+uid,{uid,schoolId,active:true,role:'school_admin'}]]);
const storage={transaction:async (_,f)=>f({read:async paths=>new Map(paths.map(p=>[p,db.has(p)?{data:structuredClone(db.get(p))}:null])),write:async m=>{for(const [p,d] of m)db.set(p,structuredClone(d))}})};
const handlers=createSchoolBell({storage});
let commandRequests=0;
const fixture=`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><div id=host></div><script type=module>
import {mountNativeSchoolBell} from '/school-bell-view.mjs';
mountNativeSchoolBell({host:document.querySelector('#host'),connection:{auth:{currentUser:{uid:'${uid}',getIdToken:async()=>'fixture'}}},member:{uid:'${uid}',schoolId:'${schoolId}',role:'school_admin'},isCurrent:()=>true});
</script>`;
const server=http.createServer(async(req,res)=>{
 try{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end(fixture)}
  if(['/school-bell-view.mjs','/school-bell-contract.mjs'].includes(req.url)){res.setHeader('Content-Type','text/javascript');return res.end(await readFile(new URL('../../v47'+req.url,import.meta.url)))}
  if(/^\/school-bell-[a-z0-9-]+\.wav$/.test(req.url)){const file=await readFile(new URL('../../v47'+req.url,import.meta.url));res.setHeader('Content-Type','audio/wav');res.setHeader('Content-Length',file.length);return res.end(file)}
  if(req.url.startsWith('/__smss/bell:')){
   if(req.url==='/__smss/bell:command')commandRequests++;
   const parts=[];for await(const p of req)parts.push(p);
   const out=await handlers[req.url.slice('/__smss/'.length)]({body:JSON.parse(Buffer.concat(parts).toString()),user:async()=>req.headers.authorization==='Bearer fixture'?{uid}:null});
   res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(out));
  }
  res.writeHead(404);res.end();
 }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:e.message}}))}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.BELL_CHROMIUM?{executablePath:process.env.BELL_CHROMIUM,args:['--no-sandbox']}: {})});
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'+ घण्टी थप्नुहोस्'}).waitFor();
 await page.getByText('कम्प्युटर जोडिएको छैन').waitFor();
 assert.equal(await page.getByRole('checkbox',{name:'स्वचालित घण्टी'}).isChecked(),false);
 assert.equal(await page.getByRole('button',{name:'अहिले बजाउनुहोस्'}).isEnabled(),false);
 // Local audio preview is usable without a paired/online player, and must
 // never send a real bell command, create a device, or modify the schedule.
 const beforePreview=structuredClone(db);
 const choice=page.getByLabel('आवाज',{exact:true}).first();
 for(const tone of ['classic','double','soft','voice-period1','voice-lunch-end']){
  await choice.selectOption(tone);
  await page.getByRole('button',{name:'आवाज सुन्नुहोस्',exact:true}).click();
  await page.getByText('नमुना यही उपकरणमा बज्दैछ।',{exact:true}).waitFor();
  if(tone==='double'){
   await page.getByText('नमुना सकियो।',{exact:true}).waitFor();
  }else{
   await page.getByRole('button',{name:'नमुना रोक्नुहोस्',exact:true}).click();
   await page.getByText('नमुना रोकियो।',{exact:true}).waitFor();
  }
  assert.equal(await page.getByRole('button',{name:'आवाज सुन्नुहोस्',exact:true}).getAttribute('aria-pressed'),'false');
 }
 await choice.selectOption('classic');
 assert.equal(commandRequests,0);assert.deepEqual(db,beforePreview);
 assert.equal(await page.getByRole('button',{name:'अहिले बजाउनुहोस्'}).isEnabled(),false);
 assert.equal(await page.getByRole('button',{name:'जडान कोड बनाउनुहोस्'}).isVisible(),false);
 await page.getByRole('button',{name:'नमुना समयतालिका'}).click();
 assert.equal(await page.locator('.bell-row').count(),10);
 assert.equal(await page.getByRole('button',{name:'यो घण्टी हटाउनुहोस्'}).first().isVisible(),false);
 assert.equal(await page.getByLabel('पिरियड 1 को नाम').inputValue(),'प्रार्थना');
 assert.equal(await page.getByLabel('पिरियड 1 को समय').inputValue(),'10:00');
 await page.getByRole('button',{name:'पिरियड 2 का थप विकल्प'}).click();
 const extra=page.locator('.bell-row').nth(1).locator('.bell-extra');
 assert.equal(await extra.getByLabel('आवाज').inputValue(),'voice-period1');
 assert.equal(await extra.getByLabel('सेकेन्ड').isEnabled(),false);
 await extra.getByLabel('आवाज').selectOption('double');
 await extra.getByLabel('सेकेन्ड').fill('7');
 await extra.getByRole('checkbox',{name:'शुक्र',exact:true}).uncheck();
 await page.getByRole('button',{name:'पिरियड 2 का थप विकल्प'}).click();
 await page.getByRole('checkbox',{name:'स्वचालित घण्टी'}).check();
 await page.getByText('बिदा',{exact:true}).click();
 await page.getByLabel('बिदाको मिति').fill('2027-01-15');
 await page.getByRole('button',{name:'बिदा थप्नुहोस्'}).click();
 await page.getByRole('button',{name:'सुरक्षित गर्नुहोस्'}).click();
 await page.getByText('सुरक्षित भयो। कम्प्युटर अनलाइन भएपछि लागू हुन्छ।').waitFor();
 await page.getByText('कम्प्युटर जडान (एकपटक मात्र)',{exact:true}).click();
 await page.getByRole('button',{name:'जडान कोड बनाउनुहोस्'}).click();
 const pairing=page.getByLabel('जडान कोड');await pairing.waitFor({state:'visible'});const token=await pairing.inputValue();assert.match(token,/^[a-f0-9]{64}$/);
 const device=await handlers['bell:poll']({body:{schoolId,deviceToken:token}});assert.equal(device.schedule.enabled,true);assert.equal(device.schedule.entries.length,10);
 assert.equal(device.schedule.entries[0].sound,'classic');const upgraded=await handlers['bell:poll']({body:{schoolId,deviceToken:token,voicePack:1}});assert.equal(upgraded.schedule.entries[0].sound,'voice-assembly');assert.equal(upgraded.schedule.entries[2].sound,'voice-period2');assert.equal((await handlers['bell:get']({body:{schoolId},user:async()=>({uid})})).voicePack,1);
 const v2=await handlers['bell:poll']({body:{schoolId,deviceToken:token,voicePack:2}});assert.equal(v2.schedule.entries[0].sound,'voice-assembly');assert.equal((await handlers['bell:get']({body:{schoolId},user:async()=>({uid})})).voicePack,2);
 assert.deepEqual(device.schedule.holidays,['2027-01-15']);
 assert.equal(device.schedule.entries[1].seconds,7);assert.equal(device.schedule.entries[1].sound,'double');
 assert.deepEqual(device.schedule.entries[1].days,[0,1,2,3,4]);
 await page.getByText('कम्प्युटर जडान (एकपटक मात्र)',{exact:true}).click();
 assert.equal(await pairing.isVisible(),false);assert.equal(await pairing.inputValue(),'');
 await page.getByRole('button',{name:'पुनः लोड'}).click();
 await page.getByText('समयतालिका पुनः लोड भयो।').waitFor();
 assert.equal(await page.getByRole('button',{name:'अहिले बजाउनुहोस्'}).isEnabled(),true);
 await page.getByRole('button',{name:'अहिले बजाउनुहोस्'}).click();
 await page.getByText('आदेश पठाइयो। कम्प्युटरको जवाफ पर्खनुहोस्।').waitFor();
 assert.equal((await handlers['bell:poll']({body:{schoolId,deviceToken:token}})).command.kind,'ring');
 const stopped=page.waitForResponse(r=>r.url().endsWith('/__smss/bell:command')&&r.ok());
 await page.getByRole('button',{name:'रोक्नुहोस्'}).click();
 await stopped;
 assert.equal((await handlers['bell:poll']({body:{schoolId,deviceToken:token}})).command.kind,'stop');
 assert.equal(commandRequests,2,'only explicit school Ring and Stop may send commands');
 for(const width of [320,375,390,768]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow at '+width);
 }
 await page.setViewportSize({width:390,height:844});
 if(process.env.BELL_SCREENSHOT)await page.screenshot({path:process.env.BELL_SCREENSHOT,fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('School Bell mobile browser: local sound preview with zero controller writes, schedule editing, pairing, ring/stop, and role-scoped API passed.');
}finally{if(browser)await browser.close();server.close()}
