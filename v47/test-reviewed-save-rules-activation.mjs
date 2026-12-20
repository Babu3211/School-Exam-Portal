import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {authorize,operate,reviewedSources,blob,root,prior,release,baselineBlob,candidateBlob,assertCanonicalSaveOperation} from './diagnostics/reviewed-save-rules-activation.mjs';
import {integratedCandidateRules} from './experiments/spark-reviewed-class-save/integrated-candidate-rules.mjs';
const generatedCandidate=integratedCandidateRules();
assert.ok(generatedCandidate.includes('match /spark_reviewed_class_saves/{id}'));
assert.throws(()=>reviewedSources(),/Exact reviewed source or indexes changed/,'Stale reviewed Rules or indexes must block activation');
const candidate='next fixture',old='old fixture',active=root+'/rulesets/next',unknown=root+'/rulesets/unknown';
async function scenario(op,mode='ok'){
 let pointer=op==='restore'?active:prior,reads=0,patches=0,creates=0,checks=0;
 if(mode==='unknown')pointer=unknown;
 const call=async(method,path,body)=>{
  if(method==='GET'&&path===release){if(++reads===2&&mode==='race')pointer=unknown;return {rulesetName:pointer}}
  if(method==='GET')return {source:{files:[{content:path===prior?old:path===active?(mode==='bad-source'?'invalid':candidate):'unknown'}]}};
  if(method==='POST'){creates++;assert.equal(body.source.files[0].content,candidate);return {name:active}}
  assert.equal(method,'PATCH');assert.equal(path,release);patches++;assert.equal(body.updateMask,'rulesetName');
  if(mode==='denied')throw Error('403');
  pointer=body.release.rulesetName;return {rulesetName:pointer};
 };
 const allSchoolsOpen=async()=>{checks++;if(mode==='frozen'||mode==='freeze-race'&&checks===2)throw Error('School frozen');return {schoolsChecked:2,allOpen:true}};
 const run=()=>operate({call,allSchoolsOpen,op,candidate,expectedActive:active,oldHash:blob(old),newHash:blob(candidate)});
 if(mode==='ok'){const r=await run();assert.equal(r.changed,op!=='inspect');assert.equal(pointer,op==='activate'?active:prior)}
 else await assert.rejects(run);
 assert.equal(patches,mode==='ok'&&op!=='inspect'||mode==='denied'?1:0);
 assert.equal(creates,op==='activate'&&['ok','race','bad-source','denied','freeze-race'].includes(mode)?1:0);
}
for(const op of ['inspect','activate','restore'])await scenario(op);
for(const mode of ['frozen','freeze-race','unknown','race','bad-source','denied'])await scenario('activate',mode);
for(const mode of ['frozen','unknown','race','bad-source','denied'])await scenario('restore',mode);
assert.throws(()=>authorize({},'activate'));
assertCanonicalSaveOperation('inspect',candidateBlob);
assertCanonicalSaveOperation('activate',baselineBlob);
for(const op of ['activate','restore'])assert.throws(()=>assertCanonicalSaveOperation(op,candidateBlob),/retired/);
assert.throws(()=>assertCanonicalSaveOperation('inspect','unknown'),/Unknown canonical/);
let apiCalls=0;
const retiredCall=async()=>{apiCalls++;throw Error('Unexpected API')};
for(const op of ['activate','restore'])await assert.rejects(operate({call:retiredCall,allSchoolsOpen:async()=>{},op,candidate:generatedCandidate,canonicalHash:candidateBlob}),/Historical Save Rules mutation retired/);
assert.equal(apiCalls,0);
const activeCandidate=root+'/rulesets/f695f077-62e7-4daa-8905-c450e03c3dc6';
const archivedSource=readFileSync(new URL('./diagnostics/reviewed-save-prior-firestore.rules',import.meta.url),'utf8');
const currentSource=generatedCandidate;
const inspect=pointer=>operate({op:'inspect',candidate:currentSource,canonicalHash:candidateBlob,allSchoolsOpen:async()=>({allOpen:true}),call:async(method,name)=>{assert.equal(method,'GET');return name===release?{rulesetName:pointer}:{source:{files:[{content:name===prior?archivedSource:currentSource}]}}}});
await assert.rejects(inspect(activeCandidate),/Exact operation\/source required/);
await assert.rejects(inspect(prior),/Exact operation\/source required/);
console.log('PASS stale Save Rules candidate fails closed before any production API operation');
console.log('PASS activation/rollback transaction guards and source-drift rejection; no live API');

const workflow=readFileSync(new URL('../.github/workflows/v47-reviewed-save-rules-activation.yml',import.meta.url),'utf8');
assert.ok(!/npm ci\b/.test(workflow),'No committed root lockfile: use the reviewed repository install command');
assert.ok(workflow.includes('npm install --no-package-lock --no-audit --no-fund --ignore-scripts'));
assert.ok(workflow.includes('test-integrated-candidate.mjs'));
assert.ok(workflow.includes('npx --no-install firebase emulators:exec --project demo-v47-spark-reviewed-class-save'));
