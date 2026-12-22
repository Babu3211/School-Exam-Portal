// Build an isolated, non-deploying V47 browser preview from reachable assets only.
import {readdirSync,readFileSync,mkdirSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {join,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url)),dest=join(root,'dist');
const all=new Set(readdirSync(root,{withFileTypes:true}).filter(e=>e.isFile()).map(e=>e.name));
// Only the same explicitly reviewed nested browser assets as build-hosting.mjs.
const accountingPublic=new Set(["accounting/salary-setup-preview.html","accounting/salary-setup-preview.mjs","accounting/salary-reference-scale-ui.mjs","accounting/salary-reference-school-catalog.mjs","accounting/salary-reference-layout.mjs","accounting/salary-reference-import-ui.mjs","accounting/fund-export-readiness-display.mjs","accounting/salary-setup-sample.mjs","accounting/salary-document-sample.mjs","accounting/bank-letter-docx-renderer.mjs","accounting/salary-scale-revisions.mjs","accounting/salary-registered-staff.mjs","accounting/salary-staff-roster-review.mjs","accounting/nepal-payroll-settings-ui.mjs","accounting/nepal-payroll-2083.mjs","accounting/dashboard-preview.html","accounting/dashboard-gate.mjs","accounting/preview-access.mjs","accounting/dashboard-preview.mjs","accounting/unified-preview.mjs","accounting/voucher-draft.mjs","accounting/advance-preview.mjs","accounting/deposit-preview.mjs","accounting/journal-preview.mjs","accounting/stock-salary-ui.mjs","accounting/inventory-preview.mjs","accounting/payroll-preview.mjs","accounting/review-ui.mjs","accounting/review-with-projection.mjs","accounting/review-preview.mjs","accounting/settings-preview.mjs","accounting/report-preview.mjs","accounting/manual-2076-coverage.mjs","accounting/bank-reconciliation-ui.mjs","accounting/bank-reconciliation-preview.mjs","accounting/transaction-import-ui.mjs","accounting/transaction-import-preview.mjs","accounting/finance-login.html","accounting/finance-login-console.mjs","accounting/finance-firebase-identity.mjs","accounting/finance-session.mjs","accounting/finance-hosted-salary-draft-access.mjs","accounting/finance-hosted-salary-draft-lookup-ui.mjs","accounting/finance-browser-salary-client.mjs","accounting/finance-browser-salary-form-bridge.mjs"]);
const nestedDir=readdirSync(root,{withFileTypes:true}).find(e=>e.name==='accounting'&&e.isDirectory());
if(nestedDir)for(const entry of readdirSync(join(root,'accounting'),{withFileTypes:true}))if(entry.isFile()&&accountingPublic.has('accounting/'+entry.name))all.add('accounting/'+entry.name);
const files=new Set(),queue=['index.html'];
const allowed=/^[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:html|css|mjs|js|json|webmanifest|png|svg|ico|jpg|jpeg|webp)$/;
if(!all.has('index.html')||!all.has('dashboard-console.mjs')||!all.has('v47-firebase-config.mjs'))throw Error('Required V47 files missing');
const config=readFileSync(join(root,'v47-firebase-config.mjs'),'utf8');
if(!/projectId:\s*['"]smss-exam-portal-v47['"]/.test(config))throw Error('Refusing non-V47 Firebase project');
if(!readFileSync(join(root,'index.html'),'utf8').includes('Development only'))throw Error('Development warning missing');
while(queue.length){
 const name=queue.shift();
 if(files.has(name))continue;
 if(!(allowed.test(name)||accountingPublic.has(name))||!all.has(name))throw Error('Missing or invalid browser asset: '+name);
 files.add(name);
 const ext=extname(name);
 if(!['.html','.css','.mjs','.js','.webmanifest'].includes(ext))continue;
 const source=readFileSync(join(root,name),'utf8');
 const dependencies=[];
 if(ext==='.webmanifest'){
  let manifest;
  try{manifest=JSON.parse(source)}catch{throw Error('Invalid PWA manifest JSON: '+name)}
  if(!manifest||typeof manifest!=='object'||!Array.isArray(manifest.icons)||!manifest.icons.length)throw Error('PWA manifest icons required: '+name);
  for(const icon of manifest.icons){
   if(typeof icon?.src!=='string'||!icon.src.startsWith('./'))throw Error('Invalid local PWA icon: '+name);
   dependencies.push(icon.src);
  }
 }
 if(ext==='.html'||ext==='.css'){
  for(const m of source.matchAll(/(?:src|href)=["'](\.\.?\/[^"'?#]+)["']/g))dependencies.push(m[1]);
  for(const m of source.matchAll(/url\(\s*["']?(\.\.?\/[^)'"?#]+)["']?\s*\)/g))dependencies.push(m[1]);
 }
 if(ext==='.html'||ext==='.mjs'||ext==='.js'){
  for(const m of source.matchAll(/\b(?:import|export)\s*(?:[^'";]*?\s+from\s*)?['"](\.\.?\/[^'"]+)['"]/g))dependencies.push(m[1]);
  for(const m of source.matchAll(/\bimport\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g))dependencies.push(m[1]);
  if((ext==='.mjs'||ext==='.js')&&/(?:from\s*['"]node:|import\s*['"]node:)/.test(source))throw Error('Node-only module reached from browser: '+name);
 }
 for(const ref of dependencies){
  let dependency;
  if(name.startsWith('accounting/')){
   if(/^\.\/[-A-Za-z0-9_.]+$/.test(ref))dependency='accounting/'+ref.slice(2);
   else if(/^\.\.\/[-A-Za-z0-9_.]+$/.test(ref))dependency=ref.slice(3);
  }else if(ref.startsWith('./'))dependency=ref.slice(2).replace(/\?v=[A-Za-z0-9-]+$/,'');
  if(typeof dependency!=='string'||!(allowed.test(dependency)||accountingPublic.has(dependency))||!all.has(dependency))throw Error(name+' references missing or invalid asset '+ref);
  queue.push(dependency);
 }
}
for(const name of ['dashboard-console.mjs','v47-firebase-config.mjs'])if(!files.has(name))throw Error('Dashboard dependency not reachable: '+name);
rmSync(dest,{recursive:true,force:true});mkdirSync(dest,{recursive:true});
for(const name of files){mkdirSync(dirname(join(dest,name)),{recursive:true});copyFileSync(join(root,name),join(dest,name));}
writeFileSync(join(dest,'PREVIEW-ONLY.txt'),'V47 development preview. Not approved for production deployment.\n');
console.log('V47 preview built: '+files.size+' reachable browser assets; no deployment.');
