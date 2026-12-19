// Offline rehearsal only: runs the reviewed activation code against an in-memory
// Rules API, with no network, credentials, live project or document access.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';

const root='projects/smss-exam-portal-v47';
const release=root+'/releases/cloud.firestore';
const prior=root+'/rulesets/92f9d141-ed5b-4cb2-886a-da655721bff3';
const candidate=root+'/rulesets/candidate-test';
const foreign=root+'/rulesets/concurrent-test';
const oldHash='4f68d55de3f1b0b0310169a725fdca2473b4ef02';
const newHash='a4a081c0449f79f1304f91777fb532d18dab3e23';
const old=execFileSync('git',['cat-file','blob',oldHash],{encoding:'utf8'});
// Rehearse the exact previously approved source, not a new candidate.
const next=execFileSync('git',['cat-file','blob',newHash],{encoding:'utf8'});
const workingRules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const indexes=readFileSync(new URL('../firestore.indexes.json',import.meta.url),'utf8');
const hash=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
assert.notEqual(oldHash,newHash,'Live prior and candidate must be distinct');
assert.equal(hash(old),oldHash);
assert.equal(hash(next),newHash);
assert.equal(hash(indexes),'ebd93a0a86214beb4796eff367161f1a33dbe8c7'); // Indexes unchanged from V47 base.
const activationURL=new URL('./activate-reviewed-subject-name-rules.mjs',import.meta.url);
const source=readFileSync(activationURL,'utf8')
  .replace(/^import .*;$/gm,'')
  .replaceAll('import.meta.url','activationURL');
assert.ok(!/^import /m.test(source));
const sha='a'.repeat(40);
const env={
 GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'Babu3211/School-Exam-Portal',
 GITHUB_WORKFLOW_REF:'Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-subject-name-rules.yml@refs/heads/smss-v47-multischool-work',
 GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',
 GITHUB_REF:'refs/heads/smss-v47-multischool-work',GITHUB_SHA:sha,
 V47_REVIEWED_COMMIT:sha,V47_RULES_APPROVAL:'ACTIVATE REVIEWED V47 SUBJECT NAME RULES '+sha,
 V47_OWNER_EVIDENCE:'BACKUP QUOTA AND ROLLBACK VERIFIED',V47_EXPECTED_RULES_BLOB:newHash,
 GOOGLE_APPLICATION_CREDENTIALS:'fake-credential'
};
async function scenario(mode){
 let active=mode==='already'?candidate:mode==='unknown'?foreign:prior;
 const rules=new Map([[prior,mode==='wrong-prior-hash'?'unreviewed prior source':old],[candidate,next],[foreign,'unreviewed source']]);
 const mutations=[];const errors=[];let gets=0;
 const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
 const mockFetch=async(url,opts)=>{
   assert.ok(url.startsWith('https://firebaserules.googleapis.com/v1/'));
   const path=url.slice('https://firebaserules.googleapis.com/v1/'.length);
   const method=opts.method;
   if(method==='GET'&&path===release){
     gets++;
     if(mode==='race'&&gets===2)active=foreign;
     if(mode==='readback-failure'&&gets===3)return response({},503);
     return response({name:release,rulesetName:active});
   }
   if(method==='GET'&&rules.has(path))return response({source:{files:[{name:'firestore.rules',content:rules.get(path)}]}});
   if(method==='POST'&&path===root+'/rulesets'){
     mutations.push('create');
     const body=JSON.parse(opts.body);
     assert.equal(hash(body.source.files[0].content),newHash);
     if(mode==='create-denied')return response({},403);
     if(mode==='bad-created')rules.set(candidate,old);
     return response({name:candidate});
   }
   if(method==='PATCH'&&path===release){
     mutations.push('patch');
     const body=JSON.parse(opts.body);
     assert.equal(body.updateMask,'rulesetName');
     assert.equal(body.release.name,release);
     assert.ok(rules.has(body.release.rulesetName));
     if(mode==='patch-denied')return response({},403);
     active=body.release.rulesetName;
     return response({name:release,rulesetName:active});
   }
   throw Error('Unexpected simulated API operation: '+method+' '+path);
 };
 const proc={env:{...env,...(mode==='missing-approval'?{V47_RULES_APPROVAL:''}:{}),...(mode==='registered-workflow'?{GITHUB_WORKFLOW_REF:'Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-subject-attendance-rules.yml@refs/heads/smss-v47-multischool-work'}:{}),...(mode==='wrong-workflow'?{GITHUB_WORKFLOW_REF:'Babu3211/School-Exam-Portal/.github/workflows/other.yml@refs/heads/smss-v47-multischool-work'}:{})},exitCode:0};
 const context={activationURL:activationURL.href,URL,Buffer,AbortSignal,createHash,
   createRequire:()=>name=>{assert.equal(name,'firebase-admin/app');return {cert:()=>({getAccessToken:async()=>({access_token:'fake-token'})})}},
   readFileSync:(path)=>{
     if(path==='fake-credential')return JSON.stringify({type:'service_account',project_id:'smss-exam-portal-v47'});
     const filename=fileURLToPath(path);
     if(filename.endsWith('/firestore.rules'))return mode==='unreviewed-source'?workingRules+'\n// unreviewed':next;
     if(filename.endsWith('/firestore.indexes.json'))return indexes;
     throw Error('Unexpected fixture path');
   },fetch:mockFetch,process:proc,console:{log(){},error(msg){errors.push(msg)}}};
 try{await runInNewContext('(async()=>{'+source+'\n})()',context,{timeout:2000});}
 catch(e){errors.push(e.message);proc.exitCode=1;}
 return {get active(){return active},mutations,errors,exitCode:proc.exitCode,
   rollback:async()=>{
     // Rehearse a guarded release-pointer restore, not a live rollback action.
     const before=await mockFetch('https://firebaserules.googleapis.com/v1/'+release,{method:'GET'});
     assert.equal((await before.json()).rulesetName,candidate);
     const saved=await mockFetch('https://firebaserules.googleapis.com/v1/'+prior,{method:'GET'});
     assert.equal(hash((await saved.json()).source.files[0].content),oldHash);
     const restored=await mockFetch('https://firebaserules.googleapis.com/v1/'+release,{method:'PATCH',body:JSON.stringify({release:{name:release,rulesetName:prior},updateMask:'rulesetName'})});
     assert.equal((await restored.json()).rulesetName,prior);
     const after=await mockFetch('https://firebaserules.googleapis.com/v1/'+release,{method:'GET'});
     assert.equal((await after.json()).rulesetName,prior);
   }};
}
{
 const rejected=await scenario('unreviewed-source');
 assert.equal(rejected.exitCode,1);
 assert.deepEqual(rejected.mutations,[]);
 assert.equal(rejected.active,prior);
 assert.ok(rejected.errors.length>0,'Changed canonical Rules must be rejected with a diagnostic');
 console.log('PASS changed source cannot use exact candidate approval');
}
// The activation script is intentionally pinned to the exact reviewed Indexes blob.
// Current canonical Indexes have changed, so even the registered workflow must fail closed.
for(const mode of ['registered-workflow','normal','already','wrong-workflow','missing-approval','unknown','wrong-prior-hash','race','create-denied','bad-created','patch-denied','readback-failure']){
 const result=await scenario(mode);
 assert.equal(result.exitCode,1,mode+': stale reviewed Indexes must block activation');
 assert.deepEqual(result.mutations,[],mode+': stale Indexes must block every API mutation');
 if(mode==='wrong-workflow'||mode==='missing-approval')assert.ok(result.errors.length>0,mode+': approval/workflow guard must reject');
 else assert.ok(result.errors.some(message=>String(message).includes('Indexes changed; stop')),mode+': expected stale Indexes diagnostic');
 if(mode==='already')assert.equal(result.active,candidate);
 else if(mode==='unknown')assert.equal(result.active,foreign);
 else assert.equal(result.active,prior);
 console.log('PASS stale reviewed Indexes block activation: '+mode);
}
console.log('PASS exact-source activation remains blocked until Indexes receive fresh explicit approval. No live Rules mutation.');
