// Run as the authorized project owner in Cloud Shell, not as the reset identity.
// Only deploy the reviewed generated rules to the reserved demo database.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const project='smss-v47-demo',number='821195485777';
assert.equal(process.argv[2],'--apply-dedicated-demo-only');
const actual=JSON.parse(execFileSync('gcloud',['projects','describe',project,'--format=json'],{encoding:'utf8'}));
assert.equal(actual.projectId,project);assert.equal(String(actual.projectNumber),number);
execFileSync(process.execPath,[new URL('./build-native-demo-rules.mjs',import.meta.url).pathname],{stdio:'inherit'});
const rules=readFileSync(new URL('./firestore.native-demo.generated.rules',import.meta.url),'utf8');
assert.ok(rules.includes("sid == '999999999'")&&rules.includes("get('publicEnabled', false)")&&rules.includes("get('registrationEnabled', false)"));
const token=execFileSync('gcloud',['auth','print-access-token','--quiet'],{encoding:'utf8'}).trim();
const base='https://firebaserules.googleapis.com/v1/projects/'+project;
async function call(path,method='GET',body){
 const res=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const value=await res.json();if(!res.ok)throw Error('Rules API '+res.status+': '+String(value.error?.message??'request failed').slice(0,500));return value;
}
const current=await call('/releases/cloud.firestore');
assert.equal(current.name,'projects/'+project+'/releases/cloud.firestore');
const created=await call('/rulesets','POST',{source:{files:[{name:'firestore.rules',content:rules}]}});
assert.ok(created.name.startsWith('projects/'+project+'/rulesets/'));
await call('/releases/cloud.firestore','PATCH',{release:{name:current.name,rulesetName:created.name},updateMask:'rulesetName'});
const verified=await call('/releases/cloud.firestore');assert.equal(verified.rulesetName,created.name);
console.log('PASS dedicated demo Firestore release verified; public access remains server-gated.');
