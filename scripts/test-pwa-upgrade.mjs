import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {decideAndroidUpdate} from '../android-update-notice.mjs';
const html=await readFile('index.html','utf8');
const androidConfig=JSON.parse(await readFile('android-app/capacitor.config.json','utf8'));
assert.equal(androidConfig.server.url,'https://smss.babukrishnakhanal.com.np/','Next signed Android build must open V47 production');
assert.match(html,/exam-portal-smss-95016\.web\.app/,'V46 browser entry must detect the old Hosting origin');
assert.match(html,/smss-exam-portal-v47\.web\.app/,'V46 browser entry must target V47');
assert.match(html,/location\.replace\(target\.href\)/,'V46 browser entry must navigate to V47');
assert.match(html,/isNativePlatform\?\.\(\)===true/,'Legacy native APK must check its update manifest before redirecting');
assert.match(html,/fetch\('\.\/android-update\.json',\{cache:'no-store'/,'Legacy native APK must use an uncached update manifest');
assert.match(html,/manifest\?\.enabled!==true/,'Legacy native APK must open V47 until a signed update is published');
assert.match(html,/addEventListener\('DOMContentLoaded',routeLegacyEntry/,'Wait for Capacitor bridge before deciding legacy APK route');
const updateManifest={enabled:true,channel:'official',packageId:'com.smss.examportal',allowVerifiedLegacy:true,required:true,versionCode:20001,downloadUrl:'https://github.com/Babu3211/School-Exam-Portal/releases/download/android-v1.0.121/SMSS-Exam-Portal.apk'};
const updateContext={origin:'https://exam-portal-smss-95016.web.app',platform:'android',native:true,manifest:updateManifest};
assert.deepEqual(decideAndroidUpdate({...updateContext,installedVersion:10107}),{url:updateManifest.downloadUrl,versionCode:20001,required:true},'Legacy V46 APK must receive mandatory V47 update');
assert.deepEqual(decideAndroidUpdate({...updateContext,installedVersion:null,legacyVerified:true}),{url:updateManifest.downloadUrl,versionCode:20001,required:true},'Explicitly verified legacy wrapper without App version API must still receive mandatory update');
assert.equal(decideAndroidUpdate({...updateContext,installedVersion:null,legacyVerified:false}),null,'Unknown native wrappers must not be guessed as SMSS legacy installs');
assert.equal(decideAndroidUpdate({...updateContext,installedVersion:20001}),null,'Already-current V47 APK must not be prompted');
assert.equal(decideAndroidUpdate({...updateContext,installedVersion:20002}),null,'Newer APK must not be downgraded');
assert.equal(decideAndroidUpdate({...updateContext,origin:'https://smss-exam-portal-v47.web.app',installedVersion:10107}),null,'V47 origin must not show legacy updater');
assert.equal(decideAndroidUpdate({...updateContext,platform:'ios',installedVersion:10107}),null,'iOS must not receive Android APK update');
assert.equal(decideAndroidUpdate({...updateContext,manifest:{...updateManifest,packageId:'other.app'},installedVersion:10107}),null,'Other Android packages must not receive SMSS update');
const entry=await readFile('iemis-entry.js','utf8');
const ledger=await readFile('iemis-ledger.js','utf8');
const androidRelease=await readFile('.github/workflows/android-release.yml','utf8');
assert.ok(androidRelease.includes("version = 20000 + int(os.environ['GITHUB_RUN_NUMBER'])"),'Signed V47 APK versionCode must exceed V46 test installs');
assert.ok(androidRelease.includes('versionName "47.0"'),'Signed APK must identify itself as V47');
assert.ok(androidRelease.includes('environment: production'),'Signed release and update activation must use production approval');
assert.ok(androidRelease.includes('[v46-v47-cutover]'),'The reviewed V46→V47 merge marker must automatically start the gated signed release');
const upgradeIndex=androidRelease.indexOf('Verify actual V46-to-V47 in-place install on isolated Android emulator');
const publishIndex=androidRelease.indexOf('gh release create "$TAG"');
const activateIndex=androidRelease.indexOf('Enable mandatory V46-to-V47 APK update only after signed release verification');
const hostingIndex=androidRelease.indexOf('Deploy V46 update manifest to Firebase Hosting only');
assert.ok(upgradeIndex>=0&&publishIndex>upgradeIndex&&activateIndex>publishIndex&&hostingIndex>activateIndex,'Only an emulator-verified, published signed APK may activate and deploy the mandatory V46 updater');
assert.ok(androidRelease.includes("'allowVerifiedLegacy':True")&&androidRelease.includes("'required':True"),'Verified legacy V46 APKs must receive a mandatory update');
assert.ok(androidRelease.includes('cmp index.html "$RUNNER_TEMP/live-v46-index.html"')&&androidRelease.includes('smss-exam-portal-v47.web.app'),'V46 Hosting release must verify the live redirect to V47');
const source=await readFile('sw.js','utf8');
const base='https://smss-test.example/';
const ledgerImport=html.match(/from ["'](\.\/iemis-ledger\.js\?v=[^"']+)["']/)?.[1];
const entryImport=html.match(/from ["'](\.\/iemis-entry\.js\?v=[^"']+)["']/)?.[1];
assert.ok(ledgerImport&&entryImport,'Updated page must use versioned module URLs.');
const qbImport=html.match(/src="(\.\/cdc-question-paper\.js\?v=[^"]+)"/)?.[1];
assert.ok(qbImport,'Question builder must bypass old unversioned cache');
assert.ok(source.includes("'"+qbImport+"'"),'Current question builder must be pre-cached');
assert.ok(entry.includes(ledgerImport),'Nested module import must share the ledger release URL.');
for(const f of ['scripts/fixtures/iemis-layout.html','scripts/fixtures/iemis-entry.html']){
 const fixture=await readFile(f,'utf8');
 assert.ok(fixture.includes(entryImport.replace('./','../')));
 if(f.includes('layout'))assert.ok(fixture.includes(ledgerImport.replace('./','../')));
}
const key=request=>new URL(typeof request==='string'?request:request.url,base).href;
const buckets=new Map([['smss-pwa-old',new Map([[key('./iemis-ledger.js'),'old module without the new export'],[key('./index.html'),'old app']])],['unrelated-cache',new Map([['keep','keep']])]]);
const listeners={};let online=true,claimed=false;const fetched=[];
const network=async request=>{if(!online)throw new Error('Offline test');const url=new URL(key(request));fetched.push(url.href);return new Response(url.pathname.startsWith('/qa/')?'synthetic QA':url.pathname==='/iemis-ledger.js'?ledger:url.pathname==='/iemis-entry.js'?entry:html);};
const caches={
 async open(name){if(!buckets.has(name))buckets.set(name,new Map());const bucket=buckets.get(name);return {async addAll(paths){for(const path of paths)bucket.set(key(path),await (await network(path)).text());},async put(request,response){bucket.set(key(request),await response.text());}};},
 async keys(){return [...buckets.keys()];},async delete(name){return buckets.delete(name);},
 async match(request){for(const bucket of buckets.values()){if(bucket.has(key(request)))return new Response(bucket.get(key(request)));}}
};
const self={location:new URL('sw.js',base),addEventListener:(name,fn)=>listeners[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{claimed=true;}}};
vm.runInNewContext(source,{self,caches,fetch:network,URL,Response});
const request=async (path,mode='cors',method='GET')=>{let pending;listeners.fetch({request:{url:new URL(path,base).href,method,mode},respondWith:p=>pending=p});return pending?await pending:undefined;};
// The OLD worker's cache-first strategy must not match a new release's import URL.
assert.match(await (await request(ledgerImport)).text(),/export function iemisLegacyTheory/);
assert.ok(fetched.includes(key(ledgerImport)));
await request(qbImport);assert.ok(fetched.includes(key(qbImport)),'Versioned Question Builder must bypass old cache');
let pending;listeners.install({waitUntil:p=>pending=p});await pending;
listeners.activate({waitUntil:p=>pending=p});await pending;
assert.equal(claimed,true);assert.equal(buckets.has('smss-pwa-old'),false);assert.equal(buckets.has('unrelated-cache'),true);
const before=await (await request('./index.html','navigate')).text();
for(const modulePath of ['./cdc-question-autogen.mjs','./cdc-grade9-paper-grid-guard.mjs','./cdc-grade9-grid-library.mjs']){
 const oldCount=fetched.filter(x=>x===key(modulePath)).length;
 await request(modulePath);await request(modulePath);
 assert.equal(fetched.filter(x=>x===key(modulePath)).length,oldCount+2,'Mutable ESM must refresh online');
}
const mutablePath='./cdc-question-paper.js';
const firstMutable=await (await request(mutablePath)).text();
assert.ok(fetched.includes(key(mutablePath)),'Mutable script must be fetched online');
const mutableCount=fetched.filter(x=>x===key(mutablePath)).length;
await request(mutablePath);
assert.equal(fetched.filter(x=>x===key(mutablePath)).length,mutableCount+1,'Mutable same-URL scripts must refresh on subsequent online visits');
await request('./qa/iemis-layout','navigate');
online=false;
for(const modulePath of ['./cdc-question-autogen.mjs','./cdc-grade9-paper-grid-guard.mjs','./cdc-grade9-grid-library.mjs'])assert.ok((await request(modulePath)).ok,'Question ESM must be available offline');
assert.equal(await (await request(mutablePath)).text(),firstMutable,'Refreshed mutable script must remain available offline');
assert.equal(await (await request('./','navigate')).text(),before,'QA navigation must never replace the offline app shell.');
assert.match(await (await request(ledgerImport)).text(),/export function iemisLegacyTheory/);
assert.match(await (await request(entryImport)).text(),/export class IemisEntryGrid/);
assert.equal(await request('https://external.example/file.js'),undefined,'External requests must not be cached.');
assert.equal(await request('./save','cors','POST'),undefined,'Writes must not be intercepted.');
console.log('PWA upgrade, nested versioned imports, offline release assets, QA isolation and unrelated-cache preservation passed.');
