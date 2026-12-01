// Local-only browser test. Synthetic release policy; no external navigation/download.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const files={'/required-update.html':['required-update.html','text/html'],'/required-update.mjs':['required-update.mjs','text/javascript'],'/update-policy.mjs':['update-policy.mjs','text/javascript'],'/sw.js':['cutover-service-worker.js','text/javascript']};
const portal='https://smss-exam-portal-v47.web.app/';
const active={schema:1,active:true,productionVerified:true,deviceUpgradeVerified:true,portal,versionCode:470002,apk:'https://github.com/Babu3211/School-Exam-Portal/releases/download/v47-android-470002/SMSS-Exam-Portal-V47.apk',sha256:'a'.repeat(64)};
let policy={...active,active:false},unavailable=false;
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 res.setHeader('Cache-Control','no-store');
 if(p==='/update-policy.json'){res.setHeader('Content-Type','application/json');if(unavailable){res.statusCode=503;res.end('{}')}else res.end(JSON.stringify(policy));return}
 if(files[p]){res.setHeader('Content-Type',files[p][1]);res.end(readFileSync(new URL(files[p][0],import.meta.url)));return}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><h1>OLD PORTAL SYNTHETIC</h1>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const root='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 await page.goto(root+'/required-update.html');
 const apk=page.locator('#apk'),web=page.locator('#web'),status=page.locator('#status');
 await page.waitForFunction(()=>!document.querySelector('#retry').disabled);
 assert.equal(await apk.isVisible(),false);assert.equal(await web.isVisible(),false);
 policy={...active};
 await page.locator('#retry').click();await apk.waitFor({state:'visible'});
 assert.equal(await apk.getAttribute('href'),active.apk);assert.equal(await web.getAttribute('href'),portal);
 policy={...active,apk:'https://evil.example/fake.apk'};
 await page.locator('#retry').click();await page.waitForFunction(()=>!document.querySelector('#retry').disabled);
 assert.equal(await apk.isVisible(),false);assert.equal(await apk.getAttribute('href'),null);
 policy={...active};unavailable=true;
 await page.locator('#retry').click();await page.waitForFunction(()=>!document.querySelector('#retry').disabled);
 assert.equal(await apk.isVisible(),false);assert.match(await status.textContent(),/उपलब्ध छैन/);
 unavailable=false;
 // Register staged worker on localhost, simulate old cached academic shell.
 await page.evaluate(async()=>{const c=await caches.open('smss-pwa-synthetic');await c.put('/old/marks',new Response('<h1>OLD CACHED MARKS</h1>',{headers:{'Content-Type':'text/html'}}));await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.goto(root+'/old/marks?cache=1');
 assert.equal(page.url(),root+'/required-update.html');
 await apk.waitFor({state:'visible'});assert.equal(await apk.getAttribute('href'),active.apk);
 await context.setOffline(true);
 await page.goto(root+'/old/marks').catch(()=>{});
 assert.doesNotMatch(await page.locator('body').innerText().catch(()=>''),/OLD CACHED MARKS|OLD PORTAL SYNTHETIC/);
 await context.close();
 console.log('PASS real mobile Chromium gate: inactive, verified link, bad URL refusal, outage, deep navigation and offline old-cache refusal');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
