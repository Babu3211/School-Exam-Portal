import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createSchoolBell} from '../school-bell.mjs';
const schoolId='100000001',uid='fixture-admin';
const db=new Map([['schools/'+schoolId,{id:schoolId,active:true}],['schools/'+schoolId+'/members/'+uid,{uid,schoolId,active:true,role:'school_admin'}]]);
const storage={transaction:async (_,f)=>f({read:async paths=>new Map(paths.map(p=>[p,db.has(p)?{data:structuredClone(db.get(p))}:null])),write:async m=>{for(const [p,d] of m)db.set(p,structuredClone(d))}})};
const handlers=createSchoolBell({storage});
const fixture=`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><div id=host></div><script type=module>
import {mountNativeSchoolBell} from '/school-bell-view.mjs';
mountNativeSchoolBell({host:document.querySelector('#host'),connection:{auth:{currentUser:{uid:'${uid}',getIdToken:async()=>'fixture'}}},member:{uid:'${uid}',schoolId:'${schoolId}',role:'school_admin'},isCurrent:()=>true});
</script>`;
const server=http.createServer(async(req,res)=>{
 try{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end(fixture)}
  if(['/school-bell-view.mjs','/school-bell-contract.mjs'].includes(req.url)){res.setHeader('Content-Type','text/javascript');return res.end(await readFile(new URL('../../v47'+req.url,import.meta.url)))}
  if(req.url.startsWith('/__smss/bell:')){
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
 assert.equal(await page.getByRole('button',{name:'जडान कोड बनाउनुहोस्'}).isVisible(),false);
 await page.getByRole('button',{name:'नमुना समयतालिका'}).click();
 assert.equal(await page.locator('.bell-row').count(),10);
 assert.equal(await page.getByRole('button',{name:'यो घण्टी हटाउनुहोस्'}).first().isVisible(),false);
 assert.equal(await page.getByLabel('पिरियड 1 को नाम').inputValue(),'प्रार्थना');
 assert.equal(await page.getByLabel('पिरियड 1 को समय').inputValue(),'10:00');
 await page.getByRole('button',{name:'पिरियड 2 का थप विकल्प'}).click();
 const extra=page.locator('.bell-row').nth(1).locator('.bell-extra');
 await extra.getByLabel('सेकेन्ड').fill('7');
 await extra.getByLabel('आवाज').selectOption('double');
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
 for(const width of [320,375,390,768]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow at '+width);
 }
 await page.setViewportSize({width:390,height:844});
 if(process.env.BELL_SCREENSHOT)await page.screenshot({path:process.env.BELL_SCREENSHOT,fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('School Bell mobile browser: schedule editing, pairing, ring/stop, and role-scoped API passed.');
}finally{if(browser)await browser.close();server.close()}
