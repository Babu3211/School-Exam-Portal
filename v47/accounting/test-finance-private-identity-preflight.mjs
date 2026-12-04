import assert from 'node:assert/strict';
import {inspectPrivateFinanceIdentities,requirePrivateIdentityEnvironment} from './finance-private-identity-preflight.mjs';
const project='smss-exam-portal-v47',schoolId='000000073',fiscalYear='2083/84',env={V47_FIREBASE_PROJECT_ID:project};
const input={schoolId,fiscalYear,makerToken:'aa.bb.cc',approverToken:'dd.ee.ff'};
const identity=uid=>({uid,sub:uid,aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'password'}});
const grant=(uid,role)=>({schoolId,uid,role,active:true});
const root='schools/'+schoolId;
const data=[{id:schoolId,active:true},grant('maker','accountant'),grant('checker','approver'),{schoolId,fiscalYear,status:'open',mode:'sandbox'}];
let reads=0,verifications=0;
const auth={app:{options:{projectId:project}},async verifyIdToken(t,revoked){assert.equal(revoked,true);verifications++;return identity(t===input.makerToken?'maker':'checker');}};
function db(rows=data){return {projectId:project,doc:p=>p,async runTransaction(fn,opts){assert.deepEqual(opts,{readOnly:true});return fn({async getAll(...paths){assert.deepEqual(paths,[root,root+'/accounting_members/maker',root+'/accounting_members/checker',root+'/accounting_years/2083-84']);reads+=paths.length;return rows.map(v=>({exists:v!==undefined,data:()=>v}));}});}}}
const run=(extra={})=>inspectPrivateFinanceIdentities({auth,db:db(),input,env,...extra});
const result=await run();assert.equal(reads,4);assert.equal(verifications,2);assert.equal(result.activeFinanceGrantsVerified,true);assert.equal(result.yearOpen,true);
for(const k of ['productionLedgerVerified','postingAuthorized','executionAllowed'])assert.equal(result[k],false);
for(const v of [schoolId,'maker','checker',input.makerToken,input.approverToken])assert.ok(!JSON.stringify(result).includes(v));
assert.equal((await run({db:db([...data.slice(0,3),undefined])})).yearPresent,false);
for(const e of [{...env,GITHUB_ACTIONS:'true'},{...env,CI:'true'},{...env,FIRESTORE_EMULATOR_HOST:'localhost'},{...env,FIREBASE_AUTH_EMULATOR_HOST:'localhost'},{...env,GOOGLE_CLOUD_PROJECT:'other'},{}])assert.throws(()=>requirePrivateIdentityEnvironment(e));
for(const rows of [[{...data[0],active:false},...data.slice(1)],[data[0],{...data[1],active:false},...data.slice(2)],[data[0],data[1],{...data[2],role:'accountant'},data[3]],[...data.slice(0,3),{...data[3],schoolId:'000000074'}]])await assert.rejects(()=>run({db:db(rows)}));
await assert.rejects(()=>run({input:{...input,approverToken:input.makerToken}}));
await assert.rejects(()=>run({auth:{...auth,verifyIdToken:async()=>identity('maker')}}));
await assert.rejects(()=>run({auth:{...auth,verifyIdToken:async()=>({...identity('maker'),aud:'other'})}}));
await assert.rejects(()=>run({auth:{...auth,verifyIdToken:async()=>{throw Error('revoked')}}}));
// Malformed or anonymous provider claims must fail before reading any school data.
for(const firebase of [undefined,{}, {sign_in_provider:''},{sign_in_provider:' '},{sign_in_provider:' anonymous '},{sign_in_provider:'password '},{sign_in_provider:123},{sign_in_provider:'anonymous'},{sign_in_provider:'password',tenant:'unexpected'}]){
 const before=reads;
 await assert.rejects(()=>run({auth:{...auth,verifyIdToken:async t=>({...identity(t===input.makerToken?'maker':'checker'),firebase})}}));
 assert.equal(reads,before);
}
const beforeNumeric=reads;
await assert.rejects(()=>run({input:{...input,schoolId:123456789}}));
assert.equal(reads,beforeNumeric);
console.log('PASS private finance identity preflight: four scoped reads, revoked-token checks, independent grants, denied writes and no sensitive output');
