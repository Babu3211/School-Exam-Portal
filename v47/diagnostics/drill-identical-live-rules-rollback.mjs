// Identical-source live release-pointer drill, NOT candidate activation.
// Only the known V47 prior Rules are cloned and restored. No document access.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const project='smss-exam-portal-v47', root='projects/'+project;
const release=root+'/releases/cloud.firestore';
const prior=root+'/rulesets/a1f80f19-e3c7-48b2-b9e2-2d37d8fe17f4';
const priorHash='69f20aff0abae49a3aee137bd9b758122733c3d8';
const valid=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.slice((root+'/rulesets/').length));
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');};
const evidence='PRIOR RULES FINGERPRINT VERIFIED; IDENTICAL SOURCE DRILL ONLY';
const prefix='AUTHORIZE V47 IDENTICAL RULES ROLLBACK DRILL ';

export async function drill(call, log=()=>{}, expectedHash=priorHash){
 async function active(){const r=await call('GET',release);if(!valid(r.rulesetName))throw Error('Invalid active Rules pointer');return r.rulesetName;}
 async function source(n){
   if(!valid(n))throw Error('Invalid V47 Ruleset');
   const files=(await call('GET',n)).source?.files;
   if(!Array.isArray(files)||files.length!==1||typeof files[0].name!=='string'||!files[0].name||typeof files[0].content!=='string'||blob(files[0].content)!==expectedHash)throw Error('Prior or cloned Rules source mismatch');
   return {files:[{name:files[0].name,content:files[0].content}]};
 }
 const update=async n=>call('PATCH',release,{release:{name:release,rulesetName:n},updateMask:'rulesetName'});
 if(await active()!==prior)throw Error('Unexpected live pointer; no write');
 const original=await source(prior);
 const clone=(await call('POST',root+'/rulesets',{source:original})).name;
 if(!valid(clone)||clone===prior)throw Error('Unexpected clone identifier; release unchanged');
 const copied=await source(clone);
 assert.deepEqual(copied,original,'Cloned source must be exactly identical');
 log('Verified identical clone: '+clone);
 if(await active()!==prior)throw Error('Live pointer changed; release unchanged by drill');
 await source(prior);
 let moved=false, restored=false, failure;
 try {
   const result=await update(clone);
   if(result.rulesetName!==clone||await active()!==clone)throw Error('Clone activation readback not confirmed');
   await source(clone);
   moved=true;
   log('Identical-source release pointer readback verified');
 }catch(e){failure=e;}
 finally{
   // Inspect after a possibly ambiguous PATCH. Never overwrite an unrelated release.
   try{
     const current=await active();
     if(current===clone){
       await source(prior);
       if(await active()!==clone)throw Error('Concurrent release change; inspect manually');
       const result=await update(prior);
       if(result.rulesetName!==prior)throw Error('Restoration response not confirmed');
     }else if(current!==prior){throw Error('Unrelated release pointer; no restoration attempted');}
     if(await active()!==prior)throw Error('Original pointer readback not confirmed');
     await source(prior);
     restored=true;
     log('Original V47 Rules pointer and source verified');
   }catch(e){failure=Error('RESTORE NOT VERIFIED; inspect live release before retry: '+e.message);}
 }
 if(failure)throw failure;
 if(!moved||!restored)throw Error('Full drill evidence missing');
 return 'PASS: real identical-source Rules pointer change and restoration; candidate Rules NOT activated; no document access';
}

function authorize(env){
 const sha=env.GITHUB_SHA??'';
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-subject-attendance-rules.yml@refs/heads/smss-v47-multischool-work'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||!/^[a-f0-9]{40}$/.test(sha)||env.V47_REVIEWED_COMMIT!==sha||env.V47_RULES_APPROVAL!==prefix+sha||env.V47_OWNER_EVIDENCE!==evidence||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact separate identical-source drill authorization required');
}
async function selfTest(){
 const oldText='old fixture', hash=blob(oldText), clone=root+'/rulesets/clone-test', foreign=root+'/rulesets/foreign';
 for(const mode of ['normal','wrong-prior','bad-clone','foreign-before','race-before','patch-denied','ambiguous-patch','foreign-after','restore-denied']){
   let current=mode==='foreign-before'?foreign:prior, gets=0, writes=0, creates=0;
   const call=async(method,n,body)=>{
     if(method==='GET'&&n===release){
       gets++;
       if(mode==='race-before'&&gets===2)current=foreign;
       if(mode==='foreign-after'&&gets===3)current=foreign;
       return {rulesetName:current};
     }
     if(method==='GET'&&n===prior)return {source:{files:[{name:'firestore.rules',content:mode==='wrong-prior'?'bad':oldText}]}};
     if(method==='GET'&&n===clone)return {source:{files:[{name:'firestore.rules',content:mode==='bad-clone'?'bad':oldText}]}};
     if(method==='POST'&&n===root+'/rulesets'){creates++;assert.equal(body.source.files[0].content,oldText);return {name:clone};}
     assert.equal(method,'PATCH');assert.equal(n,release);assert.equal(body.updateMask,'rulesetName');
     const target=body.release.rulesetName;writes++;assert.ok([clone,prior].includes(target));
     if(mode==='patch-denied'&&target===clone||mode==='restore-denied'&&target===prior)throw Error('denied');
     current=target;
     if(mode==='ambiguous-patch'&&target===clone)throw Error('response lost');
     return {rulesetName:current};
   };
   if(mode==='normal'){assert.match(await drill(call,()=>{},hash),/^PASS/);assert.equal(current,prior);assert.equal(writes,2);}
   else await assert.rejects(drill(call,()=>{},hash));
   if(['wrong-prior','bad-clone','foreign-before','race-before'].includes(mode))assert.equal(writes,0);
   if(['patch-denied','ambiguous-patch'].includes(mode))assert.equal(current,prior);
   if(mode==='foreign-after'){assert.equal(current,foreign);assert.equal(writes,1);}
   if(mode==='restore-denied')assert.equal(current,clone);
   if(['foreign-before','wrong-prior'].includes(mode))assert.equal(creates,0);
   console.log('PASS '+mode);
 }
 assert.throws(()=>authorize({}),/authorization/);
 console.log('PASS synthetic authorization and recovery safety; no cloud calls');
}
async function main(){
 if(process.argv.includes('--self-test'))return selfTest();
 authorize(process.env);
 const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
 if(key.type!=='service_account'||key.project_id!==project)throw Error('V47-only service account required');
 const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
 const credential=cert(key);
 async function call(method,n,body){
   if(![release,root+'/rulesets'].includes(n)&&!valid(n))throw Error('Unexpected API scope');
   const {access_token}=await credential.getAccessToken();
   const response=await fetch('https://firebaserules.googleapis.com/v1/'+n,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(!response.ok)throw Error(method+' Rules API HTTP '+response.status);
   return response.json();
 }
 console.log('Original Rules pointer: '+prior);
 console.log(await drill(call,console.log));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main().catch(e=>{console.error(e.message);process.exitCode=1});
