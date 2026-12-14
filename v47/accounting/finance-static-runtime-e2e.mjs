import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {mkdtemp,writeFile,mkdir,symlink,rm,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createV47StaticHandler} from '../../v47-runtime/static-handler.mjs';
const root=resolve('v47/dist');
let n=0;const ok=x=>{assert.ok(x);n++};
async function exercise(handler,checks){
 const server=createServer(handler);server.listen(0,'127.0.0.1');await once(server,'listening');
 const get=(path,method='GET')=>new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port:server.address().port,path,method},res=>{const chunks=[];res.on('data',d=>chunks.push(d));res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(chunks),headers:res.headers}));});req.on('error',reject);req.end();
 });
 try{await checks(get)}finally{await new Promise(resolve=>server.close(resolve));}
}
await exercise(await createV47StaticHandler(root),async get=>{
 const html=await get('/accounting/dashboard-preview.html?schoolId=000000031');ok(html.status===200);ok(html.body.includes(Buffer.from('accountingWorkspace')));ok(html.headers['x-content-type-options']==='nosniff');
 const module=await get('/accounting/dashboard-gate.mjs');ok(module.status===200);ok(module.headers['content-type'].includes('javascript'));
 ok((await get('/accounting/finance-login.html')).status===200);
 for(const path of ['/accounting/salary-setup-preview.html','/accounting/salary-setup-preview.mjs','/accounting/salary-setup-sample.mjs','/accounting/nepal-payroll-settings-ui.mjs','/accounting/nepal-payroll-2083.mjs'])ok((await get(path)).status===200);
 for(const path of ['/accounting/nepal-payroll-profile-emulator.mjs','/accounting/nepal-payroll-profile-page-emulator.mjs','/accounting/finance-persistent-emulator.html','/accounting/finance-persistent-emulator.mjs'])ok((await get(path)).status===404);
 ok((await get('/index.html')).status===200);ok((await get('/manifest.webmanifest')).status===200);
 const head=await get('/accounting/dashboard-preview.html','HEAD');ok(head.status===200);ok(head.body.length===0);
 for(const path of ['/accounting/finance-bounded-backup-preview.mjs','/accounting/finance-encrypted-backup-preview.mjs','/accounting/finance-backup-preview.mjs','/accounting/finance-spark-capacity.mjs','/accounting/nepal-payroll-ird-historical-layout-review.mjs','/accounting/nepal-payroll-cit-pension-review.mjs','/accounting/nepal-payroll-savings-growth-fatwari-review.mjs','/accounting/nepal-payroll-teacher-insurance-fatwari-review.mjs','/accounting/nepal-payroll-ssf-collection-review.mjs','/accounting/nepal-payroll-epf-fatwari-review.mjs','/accounting/nepal-payroll-posting-emulator.mjs','/accounting/nepal-payroll-posting-rehearsal.mjs','/accounting/finance-private-operator-review.mjs','/accounting/finance-private-operator-emulator.mjs','/accounting/finance-private-intake-ui.mjs','/accounting/finance-intake-approval-plan.mjs','/accounting/finance-intake-backup-preview.mjs','/accounting/finance-intake-approval-emulator.mjs','/accounting/test-finance-private-operator-review.mjs','/accounting/nepal-payroll-fund-identifiers-emulator.mjs','/accounting/nepal-payroll-ird-review-emulator.mjs','/accounting/nepal-payroll-documents-ui.mjs','/accounting/nepal-legacy-excel-review.mjs','/accounting/legacy-excel-reader-fixture.mjs','/accounting/check-legacy-excel-reader.py','/accounting/finance-storage-plan.mjs','/accounting/finance-transaction-emulator.mjs','/accounting/finance-auth-transaction-emulator.mjs','/accounting/finance-access-rules.fragment','/accounting/test-voucher-draft.mjs','/accounting/../index.html','/accounting/%2e%2e/index.html','/accounting%2fdashboard-preview.html','/accounting//dashboard-preview.html','/accounting/nested/dashboard-preview.html','/firestore.rules','/firebase.json'])ok((await get(path)).status===404);
 ok((await get('/accounting/dashboard-preview.html','POST')).status===405);
});
const tmp=await mkdtemp(join(tmpdir(),'v47-accounting-static-'));
try{
 await writeFile(join(tmp,'index.html'),'index');await writeFile(join(tmp,'manifest.webmanifest'),'{}');await mkdir(join(tmp,'accounting'));
 await writeFile(join(tmp,'accounting','finance-storage-plan.mjs'),'PRIVATE');
 await writeFile(join(tmp,'accounting','unknown.mjs'),'PRIVATE');
 await symlink(join(tmp,'index.html'),join(tmp,'accounting','dashboard-preview.html'));
 await exercise(await createV47StaticHandler(tmp),async get=>{
  ok((await get('/index.html')).status===200);ok((await get('/accounting/finance-storage-plan.mjs')).status===404);ok((await get('/accounting/unknown.mjs')).status===404);ok((await get('/accounting/dashboard-preview.html')).status===404);
 });
}finally{await rm(tmp,{recursive:true,force:true})}
console.log('PASS '+n+' local runtime Accounting static security assertions');
