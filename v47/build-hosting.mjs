// Build only browser-reachable V47 assets. Never publish tests, rules or backend-only modules.
import {mkdir,readdir,copyFile,rm,readFile,writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {BELL_SOUNDS} from './school-bell-contract.mjs';
import {copyWebFiles} from './build-iemis-connector.mjs';
const source=new URL('./',import.meta.url);
const dist=new URL('./dist/',import.meta.url);
const config=JSON.parse(await readFile(new URL('firebase.json',source),'utf8'));
if(config.hosting?.public!=='dist')throw new Error('V47 Hosting must use isolated dist');
const files=await readdir(source,{withFileTypes:true});
const available=new Set(files.filter(f=>f.isFile()).map(f=>f.name));
// Explicit public Accounting preview assets only; never publish arbitrary nested files.
const accountingPublic=new Set(["accounting/salary-setup-preview.html","accounting/salary-setup-preview.mjs","accounting/salary-reference-scale-ui.mjs","accounting/salary-reference-school-catalog.mjs","accounting/salary-reference-layout.mjs","accounting/salary-reference-import-ui.mjs","accounting/fund-export-readiness-display.mjs","accounting/salary-setup-sample.mjs","accounting/salary-document-sample.mjs","accounting/bank-letter-docx-renderer.mjs","accounting/salary-scale-revisions.mjs","accounting/salary-registered-staff.mjs","accounting/salary-staff-roster-review.mjs","accounting/nepal-payroll-settings-ui.mjs","accounting/nepal-payroll-2083.mjs","accounting/dashboard-preview.html","accounting/dashboard-gate.mjs","accounting/preview-access.mjs","accounting/dashboard-preview.mjs","accounting/unified-preview.mjs","accounting/voucher-draft.mjs","accounting/advance-preview.mjs","accounting/deposit-preview.mjs","accounting/journal-preview.mjs","accounting/stock-salary-ui.mjs","accounting/inventory-preview.mjs","accounting/payroll-preview.mjs","accounting/review-ui.mjs","accounting/review-with-projection.mjs","accounting/review-preview.mjs","accounting/settings-preview.mjs","accounting/report-preview.mjs","accounting/manual-2076-coverage.mjs","accounting/receipt-control-review.mjs","accounting/receipt-control-ui.mjs","accounting/receipt-form3-review.mjs","accounting/receipt-form3-ui.mjs","accounting/expense-support-review.mjs","accounting/expense-support-ui.mjs","accounting/procurement-review.mjs","accounting/procurement-ui.mjs","accounting/budget-asset-review.mjs","accounting/budget-asset-ui.mjs","accounting/annual-budget-stock-review.mjs","accounting/annual-budget-stock-ui.mjs","accounting/fee-expenditure-review.mjs","accounting/fee-expenditure-ui.mjs","accounting/source-report-review.mjs","accounting/source-report-ui.mjs","accounting/deposit-financial-review.mjs","accounting/bank-reconciliation-ui.mjs","accounting/bank-reconciliation-preview.mjs","accounting/transaction-import-ui.mjs","accounting/transaction-import-preview.mjs","accounting/finance-login.html","accounting/finance-login-console.mjs","accounting/finance-firebase-identity.mjs","accounting/finance-session.mjs","accounting/finance-hosted-salary-draft-access.mjs","accounting/finance-hosted-salary-draft-lookup-ui.mjs","accounting/finance-browser-salary-client.mjs","accounting/finance-browser-salary-form-bridge.mjs"]);
const accountingFiles=await readdir(new URL('accounting/',source),{withFileTypes:true});
for(const file of accountingFiles)if(file.isFile()&&accountingPublic.has('accounting/'+file.name))available.add('accounting/'+file.name);
const required=['index.html','school-login.html','school-login.mjs','admin.html','school-admin.html','students.html','attendance.html'];
for(const name of required)if(!available.has(name))throw new Error('Missing entry: '+name);
const blocked=name=>name.startsWith('test-')||name.startsWith('firebase.')||name.startsWith('build-')||name.startsWith('server-')||name.startsWith('release-')||name.startsWith('audit-')||['firebase.json','firestore.rules','firestore.indexes.json','run-unit-checks.mjs'].includes(name);
const assets=new Set();
const queue=files.filter(f=>f.isFile()&&(f.name.endsWith('.html')||f.name==='school-login.mjs'||f.name==='v47-service-worker.js')).map(f=>f.name);
const localRef=(ref,owner)=>{
 const nested=owner.startsWith('accounting/');
 if(!ref.startsWith('./')&&!(nested&&ref.startsWith('../')))return;
 const raw=decodeURIComponent(ref.split(/[?#]/)[0]);
 let name;
 if(nested){
  if(/^\.\/[-A-Za-z0-9_.]+$/.test(raw))name='accounting/'+raw.slice(2);
  else if(/^\.\.\/[-A-Za-z0-9_.]+$/.test(raw))name=raw.slice(3);
 }else if(raw.startsWith('./'))name=raw.slice(2);
 const permitted=typeof name==='string'&&(accountingPublic.has(name)||/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(name));
 if(!permitted||blocked(name)||!available.has(name))
  throw new Error(owner+' references unavailable or forbidden asset '+ref);
 queue.push(name);
};
while(queue.length){
 const name=queue.shift();
 if(assets.has(name))continue;
 if(blocked(name))throw new Error('Forbidden public asset '+name);
 if(!available.has(name))throw new Error('Missing public asset '+name);
 assets.add(name);
 const ext=extname(name);
 if(!['.html','.mjs','.js','.css','.webmanifest'].includes(ext))continue;
 const code=await readFile(new URL(name,source),'utf8');
 if(ext==='.webmanifest'){
  let manifest;
  try{manifest=JSON.parse(code)}catch{throw new Error('Invalid V47 PWA manifest')}
  if(!Array.isArray(manifest?.icons)||!manifest.icons.length)throw new Error('V47 PWA icons required');
  for(const icon of manifest.icons){
   if(typeof icon?.src!=='string'||!icon.src.startsWith('./'))throw new Error('V47 PWA icon must be local');
   localRef(icon.src,name);
  }
 }else if(ext==='.html'){
  for(const m of code.matchAll(/(?:src|href)\s*=\s*["'](\.\.?\/[^"'?#]+)(?:[?#][^"']*)?["']/g))localRef(m[1],name);
  // Inline <script type="module"> imports also need to be copied.
  for(const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(|\bimport\s*)["'](\.\.?\/[^"']+)["']/g))localRef(m[1],name);
 }else if(ext==='.mjs'||ext==='.js'){
  if(/(?:from\s*['"]node:|import\s*['"]node:)/.test(code))throw new Error('Node-only import reachable in V47 hosting: '+name);
  for(const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(|\bimport\s*)["']([^"']+)["']/g))localRef(m[1],name);
  // Fixed, public, non-personal bell audio pack; never include arbitrary audio files.
  if(name==='school-bell-view.mjs'){
   for(const tone of BELL_SOUNDS)localRef('./school-bell-'+tone+'.wav',name);
   localRef('./school-bell-windows.txt',name);
   localRef('./school-bell-voice-pack.txt',name);
  }
  // Only the explicitly reviewed public CDC reference is a runtime JSON asset.
  // Never copy arbitrary school data or diagnostic JSON into static Hosting.
  if(name==='primary-assessment-reference-console.mjs')localRef('./primary-assessment-reference-2083.json',name);
 }else{
  for(const m of code.matchAll(/url\(\s*["']?(\.\.?\/[^)"']+)/g))localRef(m[1],name);
 }
}
await rm(dist,{recursive:true,force:true});
await mkdir(dist,{recursive:true});
if([...assets].some(name=>accountingPublic.has(name)))await mkdir(new URL('accounting/',dist),{recursive:true});
// Explicit shared presentation asset; it imports no data or write services.
const savePresentation='save-control-presentation.mjs';
if(!available.has(savePresentation))throw Error('Missing shared Save presentation');
assets.add(savePresentation);
// Added to the module pages by hosting/build-release.mjs.
if(!available.has('page-door.mjs'))throw Error('Missing page door');
assets.add('page-door.mjs');
// The styles ask for them by their root address, the same in every release, and only when a Menu Style that shows them is chosen.
for(const name of ['menu-tiles.webp','menu-duo.webp','menu-pictures.webp','menu-neon.webp','menu-block.webp','menu-line.webp']){
 if(!available.has(name))throw Error('Missing menu pictures '+name);
 assets.add(name);
}
// Search discovery files are not linked from any page, so list them explicitly.
for(const name of ['robots.txt','sitemap.xml']){
 if(!available.has(name))throw Error('Missing search discovery file '+name);
 assets.add(name);
}
for(const name of assets)await copyFile(new URL(name,source),new URL(name,dist));
// V46's IEMIS importer files, at the addresses its Android and Windows apps know.
await copyWebFiles(dist);
// Apply to every hosted HTML page, including the explicitly allowed finance
// previews, without editing module-specific markup or authorization code.
for(const name of assets){
 if(!name.endsWith('.html'))continue;
 const url=new URL(name,dist);
 const html=await readFile(url,'utf8');
 const relative=name.startsWith('accounting/')?'../':'./';
 const script='<script type="module" src="'+relative+savePresentation+'"></script>';
 if(!/<\/body\s*>/i.test(html))throw Error('Missing body end for Save presentation: '+name);
 // Only the public first page and About page belong in search results; module and login shells do not.
 const indexable=name==='index.html'||name==='about.html'||/<meta\s+name=["']robots["']/i.test(html);
 if(!indexable&&!/<head\b[^>]*>/i.test(html))throw Error('Missing head for robots meta: '+name);
 const marked=indexable?html:html.replace(/<head\b[^>]*>/i,match=>match+'<meta name="robots" content="noindex">');
 await writeFile(url,marked.replace(/<\/body\s*>/i,match=>script+match));
}
// Bind the visible build label to the checked-out Git revision, not a mutable UI guess.
let revision='local';
try {const value=execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();if(/^[a-f0-9]{40}$/.test(value))revision=value;} catch {}
if(process.env.GITHUB_ACTIONS==='true'&&(!/^[a-f0-9]{40}$/.test(revision)||revision!==process.env.GITHUB_SHA))throw Error('Hosting revision mismatch');
const homepage=new URL('index.html',dist),html=await readFile(homepage,'utf8'),marker='>Build local</small>';
if(html.split(marker).length!==2)throw Error('Visible build label missing');
// Bind the dashboard and its changed academic dependencies to the visible revision.
// Preserve shared Firebase/session singleton imports and all finance assets.
const revisionLinks=(text,names)=>{
 for(const name of names){
  const ref='./'+name;
  if(!assets.has(name)||!text.includes(ref))throw Error('Missing academic build dependency '+name);
  text=text.replaceAll(ref,ref+'?build='+revision);
 }
 return text;
};
if(assets.has('v46-exam-screen.mjs')){
 for(const [file,refs] of [
  ['dashboard-console.mjs',['online-result.mjs','native-primary-assessment-view.mjs','native-marks-entry-view.mjs','native-grade-report-view.mjs','native-report-view.mjs']],
  ['native-report-view.mjs',['report-preview-console.mjs']],
  ['report-preview-console.mjs',['mark-summary-preview.mjs']],
  ['report-preview.html',['report-preview-console.mjs']],
  ['native-primary-assessment-view.mjs',['v46-primary-layout.mjs','primary-assessment-workspace.mjs','v46-assessment-page.mjs']],
  ['v46-assessment-page.mjs',['v46-assessment.mjs','v46-assessment-bridge.mjs']],
  ['v46-assessment.mjs',['v46-assessment-bridge.mjs']],
  ['native-marks-entry-view.mjs',['v46-exam-screen.mjs','v46-grid-workspace.mjs']],
  ['v46-grid-workspace.mjs',['registered-subject-picker.mjs','spark-reviewed-class-save.mjs','spark-reviewed-save-source.mjs']],
  ['grade-report-console.mjs',['registered-subject-picker.mjs','spark-draft-report.mjs','spark-committed-report.mjs','spark-reviewed-save-report.mjs','spark-reviewed-save-source.mjs']],
  ['spark-reviewed-save-report.mjs',['spark-reviewed-class-save.mjs']],
  ['native-grade-report-view.mjs',['v46-exam-screen.mjs','grade-report-console.mjs']]
 ]){
  const url=new URL(file,dist);
  await writeFile(url,revisionLinks(await readFile(url,'utf8'),refs));
 }
}
const entry=assets.has('v46-exam-screen.mjs')?revisionLinks(html,['dashboard-console.mjs','dashboard-layout.css']):html;
// Pages are hundreds of small files, each naming the next. Tell the browser at once what the first
// screen needs, and list what the daily pages need so it can be fetched quietly after that.
const preload=await modulePreloads(entry);
const labelled=entry.replace(marker,'>Build '+revision.slice(0,7)+'</small>');
if(!/<\/head\s*>/i.test(labelled))throw Error('Missing head for module preloads');
await writeFile(homepage,labelled.replace(/<\/head\s*>/i,match=>preload.first.map(url=>'<link rel="modulepreload" href="'+url+'">').join('')+
 '<script type="application/json" id="dailyModules">'+JSON.stringify(preload.daily)+'</script>'+match));
async function modulePreloads(page){
 // Opened rarely or by few people: these still load when they are opened.
 const rare=new Set(['native-school-report-view.mjs','question-paper-console.mjs','school-archive-console.mjs','native-school-archive-view.mjs','native-raw-diagnostics-view.mjs','marks-preview-console.mjs','ledger-exceptions-console.mjs','computer-marks-console.mjs','records-console.mjs','teacher-draft-review-console.mjs','primary-assessment-reference-console.mjs',
  // The School Admin's own pages are prepared by native-page-view.mjs.
  'salary-console.mjs','accounts-console.mjs','subject-manager-console.mjs','certificate-make.mjs','letters-console.mjs','admin-system-test.mjs','role-acceptance-test.mjs']);
 const name=url=>url.slice(2).split('?')[0],text=new Map();
 const links=async(url,pattern)=>{
  const file=name(url);if(!text.has(file))text.set(file,await readFile(new URL(file,dist),'utf8'));
  return [...text.get(file).matchAll(pattern)].map(m=>m[1]).filter(ref=>ref.startsWith('./')&&!ref.startsWith('./accounting/')&&assets.has(name(ref))&&name(ref).endsWith('.mjs'));
 };
 const fixed=/(?:\bfrom\s*|\bimport\s*)["']([^"']+)["']/g,later=/\bimport\s*\(\s*["']([^"']+)["']/g;
 const walk=async(start,seen)=>{const queue=[...start];while(queue.length){const url=queue.shift();if(seen.has(url))continue;seen.add(url);queue.push(...await links(url,fixed))}return seen};
 const entries=[...page.matchAll(/<script type="module" src="(\.\/[^"]+)"/g)].map(m=>m[1]);
 const first=await walk(entries,new Set()),daily=new Set(first);
 for(let queue=[...first];queue.length;){
  const before=new Set(daily),next=[];
  for(const url of queue)next.push(...(await links(url,later)).filter(ref=>!rare.has(name(ref))));
  await walk(next,daily);queue=[...daily].filter(url=>!before.has(url));
 }
 // The Firebase SDK is asked for only after all of these have run; name it now.
 const client=await readFile(new URL('school-firebase-client.mjs',dist),'utf8'),base=client.match(/const base='(https:\/\/www\.gstatic\.com\/firebasejs\/[0-9.]+\/)'/)?.[1];
 const sdk=[...client.matchAll(/import\(base\+'([a-z-]+\.js)'\)/g)].map(m=>base+m[1]);
 if(!base||sdk.length!==3)throw Error('Firebase SDK addresses not found');
 return {first:[...first,...sdk],daily:[...daily].filter(url=>!first.has(url))};
}
console.log('V47 browser-reachable hosting bundle:',assets.size,'files; build',revision);
