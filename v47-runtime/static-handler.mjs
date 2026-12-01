// Same-origin static assets for a school-owned V47 Node runtime.
// Serve built public files and explicitly reviewed Accounting preview routes only.
// Never expose source, credentials, rules or backend-only Accounting modules.
import {realpath,readdir,lstat,readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
const types=Object.freeze({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'});
const allowed=name=>/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(name)&&!name.includes('..')&&
 !/^(?:test-|server-|build-|release-|audit-|firebase\.|firestore\.|node_modules)/i.test(name)&&
 !/credential|service.account|private.key|secret|package(?:-lock)?\.json/i.test(name)&&Object.hasOwn(types,extname(name));
const accountingPublic=new Set(["accounting/salary-setup-preview.html","accounting/salary-setup-preview.mjs","accounting/salary-setup-sample.mjs","accounting/salary-document-sample.mjs","accounting/bank-letter-docx-renderer.mjs","accounting/salary-scale-revisions.mjs","accounting/salary-registered-staff.mjs","accounting/salary-staff-roster-review.mjs","accounting/nepal-payroll-settings-ui.mjs","accounting/nepal-payroll-2083.mjs","accounting/dashboard-preview.html","accounting/dashboard-gate.mjs","accounting/preview-access.mjs","accounting/dashboard-preview.mjs","accounting/unified-preview.mjs","accounting/voucher-draft.mjs","accounting/advance-preview.mjs","accounting/deposit-preview.mjs","accounting/journal-preview.mjs","accounting/stock-salary-ui.mjs","accounting/inventory-preview.mjs","accounting/payroll-preview.mjs","accounting/review-ui.mjs","accounting/review-with-projection.mjs","accounting/review-preview.mjs","accounting/settings-preview.mjs","accounting/report-preview.mjs","accounting/manual-2076-coverage.mjs","accounting/bank-reconciliation-ui.mjs","accounting/bank-reconciliation-preview.mjs","accounting/transaction-import-ui.mjs","accounting/transaction-import-preview.mjs","accounting/finance-login.html","accounting/finance-login-console.mjs","accounting/finance-firebase-identity.mjs","accounting/finance-session.mjs"]);
export async function createV47StaticHandler(dist){
 const root=await realpath(dist);
 const publicNames=new Set((await readdir(root,{withFileTypes:true})).filter(e=>e.isFile()&&allowed(e.name)).map(e=>e.name));
 const accountingDirectory=join(root,'accounting');
 try{
  const info=await lstat(accountingDirectory);
  if(info.isDirectory()&&await realpath(accountingDirectory)===accountingDirectory){
   for(const e of await readdir(accountingDirectory,{withFileTypes:true})){
    const name='accounting/'+e.name;
    if(e.isFile()&&allowed(e.name)&&accountingPublic.has(name))publicNames.add(name);
   }
  }
 }catch(error){if(error.code!=='ENOENT')throw error;}
 if(!publicNames.has('index.html')||!publicNames.has('manifest.webmanifest'))throw Error('Build the isolated V47 Hosting dist first');
 return async(req,res)=>{
  const end=(status,body='')=>{res.statusCode=status;res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(req.method==='HEAD'?undefined:body)};
  if(!['GET','HEAD'].includes(req.method))return end(405,'Method not allowed');
  const raw=req.url;
  if(typeof raw!=='string'||raw.length>2048||!raw.startsWith('/')||raw.startsWith('//'))return end(400,'Invalid path');
  const path=raw.split('?')[0];
  // Only exact flat paths or the explicitly reviewed Accounting paths.
  const name=path==='/'?'index.html':path.slice(1);
  if(!(allowed(name)||accountingPublic.has(name))||!publicNames.has(name))return end(404,'Not found');
  try{
   const file=join(root,name),info=await lstat(file);
   if(!info.isFile()||await realpath(file)!==file)return end(404,'Not found');
   const content=await readFile(file);
   res.setHeader('Content-Type',types[extname(name)]);
   res.setHeader('Content-Length',String(content.length));
   res.setHeader('Referrer-Policy','no-referrer');
   return end(200,content);
  }catch{return end(404,'Not found')}
 };
}
