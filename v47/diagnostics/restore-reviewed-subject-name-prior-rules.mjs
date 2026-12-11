// V47-only guarded release pointer recovery. No document, Auth, Hosting or IAM access.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const project='smss-exam-portal-v47', root='projects/'+project;
const release=root+'/releases/cloud.firestore';
const old=root+'/rulesets/92f9d141-ed5b-4cb2-886a-da655721bff3';
const oldHash='4f68d55de3f1b0b0310169a725fdca2473b4ef02';
const newHash='a4a081c0449f79f1304f91777fb532d18dab3e23';
if(oldHash===newHash)throw Error('Prior and target Rules must differ');
const valid=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.slice((root+'/rulesets/').length));
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
export async function rollback(call,expected,expectedOld=oldHash,expectedNew=newHash){
 if(!valid(expected)||expected===old)throw Error('Exact activated V47 ruleset required');
 async function fingerprint(name){
   if(!valid(name))throw Error('Invalid ruleset scope');
   const files=(await call('GET',name)).source?.files;
   if(!Array.isArray(files)||files.length!==1||typeof files[0].content!=='string')throw Error('Invalid source');
   return blob(files[0].content);
 }
 if(await fingerprint(old)!==expectedOld)throw Error('Prior source mismatch');
 const before=await call('GET',release);
 if(before.rulesetName===old)return 'already restored; no write';
 if(before.rulesetName!==expected||await fingerprint(expected)!==expectedNew)throw Error('Unexpected live ruleset; stop');
 if((await call('GET',release)).rulesetName!==expected)throw Error('Concurrent release change; stop');
 const updated=await call('PATCH',release,{release:{name:release,rulesetName:old},updateMask:'rulesetName'});
 if(updated.rulesetName!==old)throw Error('Unconfirmed update; inspect state, do not retry automatically');
 if((await call('GET',release)).rulesetName!==old||await fingerprint(old)!==expectedOld)throw Error('Unconfirmed readback; inspect state, do not retry automatically');
 return 'restored exact previous V47 Rules';
}
function authorize(env){
 const sha=env.GITHUB_SHA??'', expected=env.V47_EXPECTED_ACTIVE_RULESET;
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||!['Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-subject-name-rules.yml@refs/heads/smss-v47-multischool-work','Babu3211/School-Exam-Portal/.github/workflows/v47-exact-rules-rollback.yml@refs/heads/smss-v47-multischool-work'].includes(env.GITHUB_WORKFLOW_REF)||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||!/^[a-f0-9]{40}$/.test(sha)||env.V47_REVIEWED_COMMIT!==sha||!valid(expected)||expected===old||env.V47_ROLLBACK_APPROVAL!=='RESTORE V47 SUBJECT NAME PRIOR RULES '+sha+' '+expected||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Separate exact rollback authorization required');
 return expected;
}
async function selfTest(){
 const active=root+'/rulesets/test-active';
 const h0=blob('old fixture'),h1=blob('new fixture');
 for(const mode of ['normal','already','wrong-current','wrong-prior','wrong-active','race','denied','bad-readback']){
   let current=mode==='already'?old:mode==='wrong-current'?root+'/rulesets/other':active;
   let reads=0,patches=0;
   const call=async(method,name,body)=>{
     if(method==='GET'&&name===old)return {source:{files:[{content:mode==='wrong-prior'?'bad':'old fixture'}]}};
     if(method==='GET'&&name===active)return {source:{files:[{content:mode==='wrong-active'?'bad':'new fixture'}]}};
     if(method==='GET'&&name===release){reads++;if(mode==='race'&&reads===2)current=root+'/rulesets/other';return {rulesetName:mode==='bad-readback'&&reads===3?active:current};}
     assert.equal(method,'PATCH');assert.equal(name,release);assert.equal(body.release.rulesetName,old);assert.equal(body.updateMask,'rulesetName');patches++;
     if(mode==='denied')throw Error('403');
     current=old;return {rulesetName:old};
   };
   if(['normal','already'].includes(mode)){await rollback(call,active,h0,h1);assert.equal(current,old);}
   else await assert.rejects(rollback(call,active,h0,h1));
   assert.equal(patches,['normal','denied','bad-readback'].includes(mode)?1:0,mode);
   console.log('PASS '+mode);
 }
 await assert.rejects(rollback(async()=>{throw Error('unexpected call')},'projects/other/rulesets/x',h0,h1),/Exact activated/);
 assert.throws(()=>authorize({}),/authorization/);
 console.log('PASS foreign project and missing authorization. Synthetic only.');
}
async function main(){
 if(process.argv.includes('--self-test'))return selfTest();
 const expected=authorize(process.env);
 const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
 if(key.type!=='service_account'||key.project_id!==project)throw Error('V47-only credential required');
 const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
 const credential=cert(key);
 async function call(method,name,body){
   const {access_token}=await credential.getAccessToken();
   const response=await fetch('https://firebaserules.googleapis.com/v1/'+name,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(!response.ok)throw Error(method+' Rules API HTTP '+response.status+'; inspect before retry');
   return response.json();
 }
 console.log(await rollback(call,expected));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main().catch(e=>{console.error(e.message);process.exitCode=1});
