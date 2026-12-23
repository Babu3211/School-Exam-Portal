import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['v47/build-hosting.mjs'],{stdio:'inherit'});
const names=await readdir('v47/dist');
const accountingNames=await readdir('v47/dist/accounting');
const expectedAccounting=['salary-setup-preview.mjs','salary-reference-scale-ui.mjs','salary-reference-school-catalog.mjs','salary-reference-layout.mjs','salary-reference-import-ui.mjs','fund-export-readiness-display.mjs','salary-setup-sample.mjs','salary-document-sample.mjs','salary-scale-revisions.mjs','salary-registered-staff.mjs','salary-staff-roster-review.mjs','nepal-payroll-settings-ui.mjs','nepal-payroll-2083.mjs','dashboard-preview.html','dashboard-gate.mjs','preview-access.mjs','dashboard-preview.mjs','unified-preview.mjs','voucher-draft.mjs','advance-preview.mjs','deposit-preview.mjs','journal-preview.mjs','stock-salary-ui.mjs','inventory-preview.mjs','payroll-preview.mjs','review-ui.mjs','review-with-projection.mjs','review-preview.mjs','settings-preview.mjs','report-preview.mjs','manual-2076-coverage.mjs','receipt-control-review.mjs','receipt-control-ui.mjs','receipt-form3-review.mjs','receipt-form3-ui.mjs','expense-support-review.mjs','expense-support-ui.mjs','procurement-review.mjs','procurement-ui.mjs','budget-asset-review.mjs','budget-asset-ui.mjs','annual-budget-stock-review.mjs','annual-budget-stock-ui.mjs','fee-expenditure-review.mjs','fee-expenditure-ui.mjs','source-report-review.mjs','source-report-ui.mjs','deposit-financial-review.mjs','bank-reconciliation-ui.mjs','bank-reconciliation-preview.mjs','transaction-import-ui.mjs','transaction-import-preview.mjs','finance-login.html','finance-login-console.mjs','finance-firebase-identity.mjs','finance-session.mjs','finance-hosted-salary-draft-access.mjs','finance-hosted-salary-draft-lookup-ui.mjs','finance-browser-salary-client.mjs','finance-browser-salary-form-bridge.mjs'];
for(const n of accountingNames)assert(expectedAccounting.includes(n),'Only reviewed Accounting preview assets may be hosted: '+n);
const publicNames=new Set([...names,...accountingNames.map(n=>'accounting/'+n)]);
// Friendly aliases point only to existing canonical modules; no authentication bypass.
const hostingConfig=JSON.parse(await readFile('v47/firebase.json','utf8'));
assert.deepEqual(hostingConfig.hosting.redirects,[
 {source:'/users-roles.html',destination:'/school-admin.html',type:302},
 {source:'/certificates.html',destination:'/school-archive.html',type:302}
]);
for(const route of hostingConfig.hosting.redirects)assert(publicNames.has(route.destination.slice(1)),'Redirect target not hosted');
// Only the public Online Result address (/result/<IEMIS ID>) is rewritten.
assert.deepEqual(hostingConfig.hosting.rewrites,['/result','/result/*'].map(source=>({source,destination:'/result.html'})),'No catch-all route may hide missing modules');


for(const name of ['school-archive.html','school-archive-reader.mjs','school-archive-console.mjs','native-school-archive-view.mjs','archive-certificate-layout.mjs','native-school-admin-view.mjs','index.html','admin.html','school-login.html','school-login.mjs','students.html','staff.html','staff-console.mjs','grade-ledger.html','grade-sheet.html','mark-ledger.html','mark-entry-ledger.html','question-paper.html','question-paper-console.mjs','question-paper-cdc-preview.mjs','cdc-source-register-2083.json','cdc-grade8-science-practice-pack-v1.json','cdc-grade10-science-practice-pack-v1.json','grade-report-console.mjs','attendance.html','student-import-preview.html','v46-iemis-student-import-panel.mjs','require-xlsx-preview-file.mjs','pwa-install.mjs','v47-service-worker.js','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'])
 assert(names.includes(name),'Missing public entry '+name);
for(const name of names){
 assert(!name.startsWith('test-')&&!name.startsWith('build-')&&!name.startsWith('release-')&&!name.startsWith('server-')&&!name.startsWith('audit-'),'Private development module leaked: '+name);
 assert(!name.startsWith('firebase.'),'Firebase configuration leaked: '+name);
 assert(!name.includes('..')&&!name.includes('/'),'Invalid public filename: '+name);
 assert(!['firebase.json','firestore.rules','firestore.indexes.json','build-hosting.mjs','test-production-marks-guard.mjs','release-readiness-gate.mjs'].includes(name),'Private file leaked: '+name);
}
const manifest=JSON.parse(await readFile('v47/dist/manifest.webmanifest','utf8'));
assert(Array.isArray(manifest.icons)&&manifest.icons.length>0,'V47 PWA must retain its icons');
for(const icon of manifest.icons){assert(typeof icon.src==='string'&&icon.src.startsWith('./'),'External V47 manifest icon forbidden');assert(names.includes(icon.src.slice(2)),'PWA icon missing from hosting bundle: '+icon.src)}
// The V47 installed application must preserve the exact V46-approved branding
// and actual PNG icon bytes. A preview-only SVG or renamed app is not parity.
const v46Manifest=JSON.parse(readFileSync('manifest.webmanifest','utf8'));
assert.equal(manifest.name,v46Manifest.name,'Installed app name differs from V46');
assert.equal(manifest.short_name,v46Manifest.short_name,'Installed short name differs from V46');
assert.deepEqual(manifest.icons,v46Manifest.icons,'Installed icon sizes and paths differ from V46');
const sha256=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
for(const filename of ['icon-192.png','icon-512.png','apple-touch-icon.png']){
 assert(names.includes(filename),'Missing installed-app icon: '+filename);
 assert.equal(sha256('v47/dist/'+filename),sha256(filename),'Installed V47 app icon differs from V46: '+filename);
}
const hub=await readFile('v47/dist/index.html','utf8');
assert(hub.includes('SMSS Exam Portal'),'Incorrect V47 homepage');
const build=hub.match(/id="portalBuild"[^>]*>Build ([a-f0-9]{7}|local)<\/small>/);
assert.ok(build,'Visible build label missing');
if(process.env.GITHUB_ACTIONS==='true')assert.equal(build[1],process.env.GITHUB_SHA.slice(0,7));
assert(hub.includes('href="./apple-touch-icon.png"'),'Missing iOS installed-app icon');
for(const name of names.filter(n=>n.endsWith('.html'))){
 const html=await readFile('v47/dist/'+name,'utf8');
 assert(!/babu3211\.github\.io\/School-Exam-Portal|exam-portal-smss-95016\.web\.app/i.test(html),'V46 production URL leaked: '+name);
 for(const match of html.matchAll(/(?:src|href)\s*=\s*["']\.\/([^"'?#]+)(?:[?#][^"']*)?["']/g))
  assert(publicNames.has(match[1]),name+' links missing file '+match[1]);
 for(const match of html.matchAll(/(?:\bfrom\s*|\bimport\s*\(|\bimport\s*)["']\.\/([^"']+)["']/g))
  assert(names.includes(match[1].split(/[?#]/)[0]),name+' inline module missing file '+match[1]);
}
for(const name of names.filter(n=>n.endsWith('.mjs'))){
 const code=await readFile('v47/dist/'+name,'utf8');
 for(const match of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(|\bimport\s*)["']\.\/([^"']+)["']/g))
  assert(publicNames.has(match[1].split(/[?#]/)[0]),name+' imports missing module '+match[1]);
}

// Validate all nested Accounting page and module dependencies, including parent links.
for(const filename of accountingNames){
 const source=await readFile('v47/dist/accounting/'+filename,'utf8');
 for(const match of source.matchAll(/(?:src|href)\s*=\s*["'](\.\.?\/[^"'?#]+)(?:[?#][^"']*)?["']|(?:\bfrom\s*|\bimport\s*\(|\bimport\s*)["'](\.\.?\/[^"']+)["']/g)){
  const ref=(match[1]??match[2]).split(/[?#]/)[0];
  const resolved=ref.startsWith('../')?ref.slice(3):'accounting/'+ref.slice(2);
  assert(publicNames.has(resolved),'Accounting reference missing: '+filename+' '+ref);
 }
}
// A fragment-only entry route still requires the underlying HTML asset.
// Accounting menu now opens the V47 school accounts page (2076 manual); sample preview no longer linked.
assert.equal([...hub.matchAll(/href="\.\/accounts\.html#[^"]+"/g)].length,8,'All Accounting deep links');
// The preview deploy counts the same links: keep both numbers equal so a menu change cannot fail only at deploy time.
assert.match(await readFile('.github/workflows/v47-preview-hosting.yml','utf8'),new RegExp('accounts\\.html#\'\\) == '+[...hub.matchAll(/href="\.\/accounts\.html#/g)].length+','),'Preview workflow must expect the same Accounts menu count');
assert(!hub.includes('href="./accounting/dashboard-preview.html'));
assert(!accountingNames.includes('dashboard-preview.html'));
for(const n of ['accounts.html','accounts-console.mjs','accounts-core.mjs','accounts-reports.mjs','accounts-store.mjs'])assert(names.includes(n),'Missing '+n);
assert((await readFile('v47/dist/accounts.html','utf8')).includes('id="accountsWork" hidden'));
assert(hub.includes('href="./salary.html#staff"'));
assert(!accountingNames.includes('salary-setup-preview.html'),'Sample-only salary preview replaced by the V47 Salary Book');
const salaryBookPage=await readFile('v47/dist/salary.html','utf8');
assert(salaryBookPage.includes('id="salaryWork" hidden'));
assert(salaryBookPage.includes('Word (.docx)'));
assert(names.includes('salary.html')&&names.includes('salary-console.mjs')&&names.includes('salary-calc.mjs')&&names.includes('salary-book-store.mjs'));
assert(!accountingNames.includes('finance-persistent-emulator.html'));
// Original-format public DOC generator no longer depends on the private DOCX renderer.
assert(!accountingNames.includes('bank-letter-docx-renderer.mjs'));

// Save presentation is a shared, isolated browser asset for every hosted page.
const {classifySaveLabel}=await import('./save-control-presentation.mjs');
for(const label of ['Save','Save Student','Save Changes','सुरक्षित गर्नुहोस्','सेभ गर्नुहोस्'])
 assert.deepEqual(classifySaveLabel(label),{save:true,shorten:true},label);
for(const label of ['Save Complete Class Draft (Not Published)','Save/Publish unavailable — development','Individual Save disabled','Review & Save complete class atomically (server)','स्केल सुरक्षित गर्नुहोस् (नमुना)'])
 assert.deepEqual(classifySaveLabel(label),{save:true,shorten:false},label);
for(const label of ['Read Saved Settings','View Saved Draft','Delete','Publish','Download saved Excel'])
 assert.deepEqual(classifySaveLabel(label),{save:false,shorten:false},label);
assert(names.includes('save-control-presentation.mjs'));
for(const filename of [...names.filter(n=>n.endsWith('.html')),...accountingNames.filter(n=>n.endsWith('.html')).map(n=>'accounting/'+n)]){
 const html=await readFile('v47/dist/'+filename,'utf8');
 const path=(filename.startsWith('accounting/')?'../':'./')+'save-control-presentation.mjs';
 assert.equal(html.split('src="'+path+'"').length,2,'Exactly one Save presentation on '+filename);
 assert.ok(html.includes('<script type="module" src="'+path+'"></script></body>')||html.includes('<script type="module" src="'+path+'"></script></BODY>'),'Save module must precede intact closing body on '+filename);
 assert.ok(!html.includes('for(const name of assets)await copyFile'),'Build source leaked into '+filename);
}
console.log('PASS shared Save control presentation and guarded operation labels');

// Google must find the public first page and About page only, always under the school domain.
const publicOrigin='https://smss.babukrishnakhanal.com.np/';
assert.match(await readFile('v47/dist/robots.txt','utf8'),/^User-agent: \*\nAllow: \/\n\nSitemap: https:\/\/smss\.babukrishnakhanal\.com\.np\/sitemap\.xml\n$/);
assert.deepEqual([...(await readFile('v47/dist/sitemap.xml','utf8')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),[publicOrigin,publicOrigin+'about.html']);
assert(hub.includes('<link rel="canonical" href="'+publicOrigin+'">'),'Canonical address missing');
assert.match(hub,/<title>Online Result[^<]*Grade Sheet[^<]*SMSS Exam Portal<\/title>/);
assert.match(hub,/<meta name="description" content="[^"]{80,}">/);
assert(hub.includes('<meta name="google-site-verification" content="xsYnMDeXDfWLkbCfsTINsAxR4nYAG8UuoMjgaa97-s4">'),'Search Console ownership lapses without this tag');
assert(!/<meta\s+name=["']robots["']/i.test(hub),'First page must stay indexable');
// The owner wants a clean login page: search text lives on About, reached by one small link.
assert(!hub.includes('public-info')&&hub.split('href="./about.html"').length===2,'Login page keeps one About link and no public text box');
const about=await readFile('v47/dist/about.html','utf8');
assert(about.includes('<link rel="canonical" href="'+publicOrigin+'about.html">')&&!/<meta\s+name=["']robots["']/i.test(about),'About page must be indexable');
for(const filename of [...names.filter(n=>n.endsWith('.html')&&!['index.html','about.html'].includes(n)),...accountingNames.filter(n=>n.endsWith('.html')).map(n=>'accounting/'+n)])
 assert.match(await readFile('v47/dist/'+filename,'utf8'),/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i,'Module page must stay out of search: '+filename);
console.log('PASS search discovery: two indexable pages, module pages noindex');

console.log('PASS V47 isolated hosting bundle smoke test ('+names.length+' public files)');
