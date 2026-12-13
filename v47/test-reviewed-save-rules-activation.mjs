import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {authorize,operate,reviewedSources,blob,root,prior,release} from './diagnostics/reviewed-save-rules-activation.mjs';
assert.ok(reviewedSources().includes('match /spark_reviewed_class_saves/{id}'));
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
console.log('PASS exact reviewed Save Rules activation/rollback, frozen school, race, wrong pointer and denial guards; no live API');

const workflow=readFileSync(new URL('../.github/workflows/v47-reviewed-save-rules-activation.yml',import.meta.url),'utf8');
assert.ok(!/npm ci\b/.test(workflow),'No committed root lockfile: use the reviewed repository install command');
assert.ok(workflow.includes('npm install --no-package-lock --no-audit --no-fund --ignore-scripts'));
assert.ok(workflow.includes('test-integrated-candidate.mjs'));
assert.ok(workflow.includes('npx --no-install firebase emulators:exec --project demo-v47-spark-reviewed-class-save'));
