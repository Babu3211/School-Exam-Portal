// Read-only CI evidence inventory. This is not a deployment or approval gate.
// A successful regression job can coexist with a deliberately blocked release.
// Fetch metadata from GitHub; never accept a status asserted by a local JSON file.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const repository='Babu3211/School-Exam-Portal';
const branch='smss-v47-multischool-work';
const required=Object.freeze([
 {id:'regression',path:'.github/workflows/v47-full-verification.yml',job:'full-v47'},
 {id:'browser',path:'.github/workflows/v47-browser-emulator-e2e.yml',job:'chromium-two-schools'},
 {id:'core',path:'.github/workflows/v47-core-regressions.yml'},
 {id:'import-security',path:'.github/workflows/v47-import-security.yml'},
 {id:'hosting-build',path:'.github/workflows/v47-preview-build.yml'}
]);
const validSha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const validId=n=>Number.isSafeInteger(n)&&n>0;
export async function inventoryReleaseCI({commit,get}){
 if(!validSha(commit)||typeof get!=='function')throw Error('Exact source SHA and authenticated metadata reader required');
 const runs=[];
 for(let page=1;page<=5;page++){
  const data=await get('/actions/runs?head_sha='+commit+'&branch='+branch+'&event=push&per_page=100&page='+page);
  if(!Array.isArray(data?.workflow_runs))throw Error('GitHub workflow metadata unavailable');
  runs.push(...data.workflow_runs);
  if(data.workflow_runs.length<100)break;
  if(page===5)throw Error('Workflow inventory exceeded bounded pagination');
 }
 const results=[];
 for(const item of required){
  const eligible=runs.filter(r=>r.head_sha===commit&&r.head_branch===branch&&r.event==='push'&&r.path===item.path&&validId(r.id)&&r.repository?.full_name?.toLowerCase()===repository.toLowerCase()).sort((a,b)=>b.id-a.id);
  const run=eligible[0];
  if(!run){results.push({id:item.id,status:'NOT_VERIFIED'});continue}
  const evidence={id:item.id,runId:run.id,url:'https://github.com/'+repository+'/actions/runs/'+run.id};
  if(run.status!=='completed'){results.push({...evidence,status:'PENDING'});continue}
  if(item.job){
   const data=await get('/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100');
   if(!Array.isArray(data?.jobs)||data.total_count>100)throw Error('GitHub job metadata unavailable or incomplete');
   const matching=data.jobs.filter(j=>j.name===item.job&&j.run_id===run.id&&validId(j.id));
   const job=matching.length===1?matching[0]:null;
   results.push({...evidence,jobId:job?.id,status:job?.status==='completed'&&job.conclusion==='success'?'PASS':'NOT_VERIFIED'});
  }else results.push({...evidence,status:run.conclusion==='success'?'PASS':'NOT_VERIFIED'});
 }
 return {commit,repository,branch,automatedEvidenceComplete:results.every(r=>r.status==='PASS'),results,productionReady:false,authorization:'NONE',remaining:[
  'Exact deployed preview and real-school role/permission acceptance',
  'School-confirmed current term Settings and migration reconciliation',
  'Real IEMIS and official CDC/grade output acceptance',
  'Spark publication operator and separately authorized exact publication evidence',
  'Current quotas, recovery, live Rules and owner release approval',
  'Production Hosting and physical APK launch/required-update acceptance'
 ]};
}
async function cli(){
 const args=process.argv.slice(2);
 if(args.length!==0&&(args.length!==2||args[0]!=='--commit'))throw Error('Usage: node v47/audit-release-ci-evidence.mjs [--commit <40-character SHA>]');
 const commit=args[1]??execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const get=async path=>{
  const response=await fetch('https://api.github.com/repos/'+repository+path,{headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('GitHub public read-only metadata HTTP '+response.status);
  return response.json();
 };
 const report=await inventoryReleaseCI({commit,get});
 console.log(JSON.stringify(report,null,2));
 // This CLI reports CI collection success only, never production readiness.
 if(!report.automatedEvidenceComplete)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await cli();
