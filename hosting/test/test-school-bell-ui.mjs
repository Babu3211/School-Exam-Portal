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
 await page.getByText('Ready. Automatic mode starts disabled until configured.').waitFor();
 assert.equal(await page.getByRole('checkbox',{name:'Enable automatic bell'}).isChecked(),false);
 assert.equal(await page.getByRole('button',{name:'Ring now'}).isEnabled(),false);
 await page.getByRole('button',{name:'Load sample timetable'}).click();
 assert.equal(await page.getByRole('button',{name:'Remove',exact:true}).count(),10);
 await page.getByRole('checkbox',{name:'Enable automatic bell'}).check();
 await page.getByLabel('Gregorian holiday dates').fill('2027-01-15');
 await page.getByRole('button',{name:'Save schedule'}).click();
 await page.getByText('Saved. The player will sync when it is online.').waitFor();
 await page.getByRole('button',{name:'Create pairing code'}).click();
 const pairing=page.getByLabel('One-time pairing code');await pairing.waitFor({state:'visible'});const token=await pairing.inputValue();assert.match(token,/^[a-f0-9]{64}$/);
 const device=await handlers['bell:poll']({body:{schoolId,deviceToken:token}});assert.equal(device.schedule.enabled,true);assert.equal(device.schedule.entries.length,10);
 await page.getByRole('button',{name:'Refresh / discard edits'}).click();
 await page.getByText('Latest schedule loaded.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Ring now'}).isEnabled(),true);
 await page.getByRole('button',{name:'Ring now'}).click();
 await page.getByText('Command sent. Wait for the player status.').waitFor();
 assert.equal((await handlers['bell:poll']({body:{schoolId,deviceToken:token}})).command.kind,'ring');
 const stopped=page.waitForResponse(r=>r.url().endsWith('/__smss/bell:command')&&r.ok());
 await page.getByRole('button',{name:'Stop bell'}).click();
 await stopped;
 assert.equal((await handlers['bell:poll']({body:{schoolId,deviceToken:token}})).command.kind,'stop');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'mobile horizontal overflow');
 assert.deepEqual(errors,[]);
 console.log('School Bell mobile browser: schedule editing, pairing, ring/stop, and role-scoped API passed.');
}finally{if(browser)await browser.close();server.close()}
