// Build the actual existing V47 finance sample pages from an exact reviewed checkout.
// Isolated public demo only: no live Firebase gate, real staff, finance roles or write routes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
const [source,out]=process.argv.slice(2);
assert.ok(source&&out);
const root=resolve(source,'v47'),publicDir=resolve(out);
mkdirSync(resolve(publicDir,'finance'),{recursive:true});
const staff=[['demo-t1','Demo Teacher 01','permanent','Secondary'],['demo-t2','Demo Teacher 02','relief','Basic'],['demo-s1','Demo Accountant','schoolAssistant','School Assistant']].map(([id,nameEnglish,appointmentType,levelCategory])=>({id,data:{schoolId:'999999999',staffId:id,nameEnglish,appointmentType,levelCategory,position:levelCategory,status:'active',active:true}}));
for(const [name,file,entry] of [['accounting','dashboard-preview.html','dashboard-preview.mjs'],['salary','salary-setup-preview.html','salary-setup-preview.mjs']]){
 const abs=resolve(root,'accounting',entry);
 const bootstrap=`
 import * as page from ${JSON.stringify(abs)};
 const gate=document.getElementById('accountingGate'),workspace=document.getElementById('accountingWorkspace');
 const denyRealLinks=e=>{const a=e.target.closest?.('a[href]');if(!a)return;const href=a.getAttribute('href')||'';if(!href.startsWith('#')&&!(a.hasAttribute('download')&&href.startsWith('blob:')))e.preventDefault()};
 document.addEventListener('click',denyRealLinks,true);
 document.querySelectorAll('a[href]').forEach(a=>{const h=a.getAttribute('href');if(!h.startsWith('#')){a.removeAttribute('href');a.setAttribute('aria-disabled','true');a.title='Demo only — use the main demo navigation';}});
 (async()=>{
 try{
 ${name==='salary'?`await page.openSalarySetup({schoolId:'999999999',readStaff:async()=>structuredClone(${JSON.stringify(staff)}),readProfile:async()=>({schoolId:'999999999',nameEnglish:'Demo School',nameNepali:'नमुना विद्यालय',addressEnglish:'Fictional address'})});`:''}
 workspace.hidden=false;workspace.inert=false;gate.hidden=true;
 document.documentElement.dataset.demoReady='true';
 }catch(e){gate.textContent='Demo workspace unavailable: '+e.message;gate.hidden=false;document.documentElement.dataset.demoReady='false';console.error(e);}
 })();`;
 const result=await build({stdin:{contents:bootstrap,resolveDir:root,sourcefile:'demo-bootstrap.mjs'},bundle:true,write:false,metafile:true,format:'iife',platform:'browser',target:'es2022',logLevel:'warning',plugins:[{name:'public-demo-local-only',setup(b){
 b.onResolve({filter:/.*/},args=>{if(args.kind==='entry-point')return;const value=args.path;if(!value.startsWith('.')&&!value.startsWith(root+'/'))throw Error('External dependency refused: '+value);const p=resolve(args.resolveDir,value);if(!p.startsWith(root+'/')||/firebase|server-|dashboard-gate|finance-hosted-salary-draft-access|finance-browser-salary-client|finance-session/i.test(p))throw Error('Live dependency refused: '+p);return {path:p};});
 // Sandboxed demo pages use an opaque origin; changing the history URL is unnecessary.
 b.onLoad({filter:/salary-setup-preview\.mjs$/},args=>({contents:readFileSync(args.path,'utf8').replace("history.replaceState(null,'',location.pathname+location.search+'#'+view)","void 0"),loader:'js',resolveDir:dirname(args.path)}));
 }}]});
 const js=result.outputFiles[0].text;
 assert.doesNotMatch(js,/<\/script/i);
 assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/);
 assert.doesNotMatch(js,/\b(?:localStorage|sessionStorage|indexedDB)\b/);
 const sha=createHash('sha256').update(js).digest('base64');
 const csp="default-src 'none'; script-src 'sha256-"+sha+"'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'";
 let html=readFileSync(resolve(root,'accounting',file),'utf8');
 const old='<script type="module" src="./dashboard-gate.mjs"></script>';
 assert.equal(html.split(old).length,2);
 html=html.replace('</head>',()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>body::before{content:"DEMO ONLY — काल्पनिक विवरण, वास्तविक कारोबार होइन";display:block;background:#fff4d7;color:#684b18;padding:10px;text-align:center;font-weight:700} [hidden]{display:none!important}</style></head>');
 html=html.replace(old,()=>'<script>'+js+'</script>');
 assert.equal([...html.matchAll(/<script\b/g)].length,1);
 writeFileSync(resolve(publicDir,'finance',name+'.html'),html);
 console.log('Built isolated actual V47 '+name+' sample UI from '+Object.keys(result.metafile.inputs).length+' local dependencies');
}
