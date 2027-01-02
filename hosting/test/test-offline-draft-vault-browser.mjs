// Isolated Chromium fixture: invented schools, invented users, invented rows only.
// Does not load the live portal or contact any API.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const code=readFileSync(new URL('../offline-draft-vault.mjs',import.meta.url));
const server=createServer((req,res)=>{
  if(req.url==='/offline-replay-contract.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(readFileSync(new URL('../offline-replay-contract.mjs',import.meta.url)));}
  if(req.url==='/vault.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(code);}
  res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><h1>Invented offline vault fixture</h1>');
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.SMSS_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  let page=await context.newPage();await page.goto(base);
  const scope={schoolId:'999999999',uid:'invented-user-a'}, phrase='fixture-only-separate-passphrase-2099';
  await page.evaluate(async ({scope,phrase})=>{
    window.vaultModule=await import('/vault.mjs');
    window.vault=await vaultModule.openExperimentalDraftVault({scope,phrase,create:true});
  },{scope,phrase});
  await context.setOffline(true);
  const ids=await page.evaluate(async ()=>{
    const academic={basis:{recordVersion:'3'},payload:{student:'INVENTED_STUDENT_PRIVATE_FIXTURE',mark:45}};
    const results=await Promise.all([vault.add({module:'marks',...academic}),vault.add({module:'attendance',basis:{recordVersion:'8'},payload:{present:true}})]);
    vault.lock();return results;
  });
  assert.equal(new Set(ids).size,2);
  assert.equal(await page.evaluate(async()=>{try{await vault.list();return false;}catch{return true;}}),true);
  await page.close();
  await context.setOffline(false);
  page=await context.newPage();await page.goto(base);
  const data=await page.evaluate(async ({scope,phrase})=>{
    window.vaultModule=await import('/vault.mjs');
    window.vault=await vaultModule.openExperimentalDraftVault({scope,phrase});
    const drafts=await vault.list();
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('smss-v47-offline-draft-vault-experimental-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const raw=await new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();
    return {drafts, encrypted:raw.every(r=>r.ciphertext instanceof ArrayBuffer&&r.iv.byteLength===12&&Object.keys(r).sort().join(',')==='ciphertext,id,iv,owner'), serialized:JSON.stringify(raw)};
  },{scope,phrase});
  assert.equal(data.drafts.length,2);assert.deepEqual(new Set(data.drafts.map(d=>d.id)),new Set(ids));
  assert.equal(data.drafts.find(d=>d.module==='marks').payload.mark,45);
  assert(data.encrypted);assert(!data.serialized.includes('INVENTED_STUDENT_PRIVATE_FIXTURE'));assert(!data.serialized.includes(scope.uid));
  const isolated=await page.evaluate(async ({scope,phrase})=>{
    const open=vaultModule.openExperimentalDraftVault;
    const tryOpen=async options=>{try{const v=await open(options);v.lock();return false;}catch{return true;}};
    const denied=await tryOpen({scope,phrase:'incorrect-separate-passphrase'});
    const wrongSchool=await tryOpen({scope:{...scope,schoolId:'999999998'},phrase});
    const other=await open({scope:{...scope,uid:'invented-user-b'},phrase,create:true});
    const empty=(await other.list()).length===0;other.lock();
    let invalid=false;try{await vault.add({module:'salary',basis:{},payload:{amount:3}});}catch{invalid=true;}
    return {denied,wrongSchool,empty,invalid};
  },{scope,phrase});
  assert.deepEqual(isolated,{denied:true,wrongSchool:true,empty:true,invalid:true});
  // With 2 existing drafts, 98 more fit. Concurrent additions serialize; the 101st must fail closed
  // and all committed drafts stay available. Never remove drafts to make space.
  const bounded=await page.evaluate(async()=>{
    const make=()=>vault.add({module:'attendance',basis:{version:'invented'},payload:{present:true}});
    await Promise.all(Array.from({length:98},make));
    let rejected=false;try{await make();}catch{rejected=true;}
    return {rejected,count:(await vault.list()).length};
  });
  assert.deepEqual(bounded,{rejected:true,count:100});
  // Tamper with ciphertext on disk; decryption must fail instead of returning a partial result.
  const damaged=await page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('smss-v47-offline-draft-vault-experimental-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    await new Promise((resolve,reject)=>{
      const t=db.transaction('drafts','readwrite'),s=t.objectStore('drafts'),r=s.openCursor();
      r.onsuccess=()=>{const cursor=r.result, row=cursor.value, bytes=new Uint8Array(row.ciphertext);bytes[0]^=1;cursor.update(row);};
      t.oncomplete=resolve;t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error);
    });
    db.close();
    try{await vault.list();return false;}catch{vault.lock();return true;}
  });
  assert(damaged);
  console.log('PASS experimental encrypted IndexedDB draft vault: offline add, close/reopen, school/user separation, lock, wrong key, storage bound, tamper refusal; no replay');
  await context.close();
}finally{
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
