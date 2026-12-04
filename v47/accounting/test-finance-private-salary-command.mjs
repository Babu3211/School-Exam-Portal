import assert from 'node:assert/strict';
import {verifyPrivateFinanceActor,requirePrivateFinanceWriteRelease} from './finance-private-write-boundary.mjs';
import {commitPrivateSalaryDraft} from './finance-private-salary-draft-candidate.mjs';
import {commitPrivateSalaryDraftReview} from './finance-private-salary-draft-review.mjs';
import {validatePrivateSalaryCommand,runPrivateSalaryCommand} from './finance-private-salary-command.mjs';
const project='smss-exam-portal-v47',env={V47_FIREBASE_PROJECT_ID:project},idToken='a.b.c';
const user={uid:'synthetic-user',sub:'synthetic-user',aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'password'}};
let calls=0;
const auth={app:{options:{projectId:project}},async verifyIdToken(t,revoke){calls++;assert.equal(t,idToken);assert.equal(revoke,true);return user;}};
const db={projectId:project,runTransaction(){throw Error('Must not transact');}};
const args={auth,db,idToken,env};
assert.deepEqual(await verifyPrivateFinanceActor(args),{uid:user.uid});assert.equal(calls,1);
for(const x of [{...args,env:{...env,CI:'true'}},{...args,env:{...env,FIRESTORE_EMULATOR_HOST:'127.0.0.1:8081'}},{...args,db:{projectId:'wrong'}},{...args,idToken:'bad'},{...args,auth:{...auth,verifyIdToken:async()=>({...user,firebase:{sign_in_provider:'anonymous'}})}},{...args,auth:{...auth,verifyIdToken:async()=>({...user,firebase:{sign_in_provider:'password',tenant:'other'}})}},{...args,auth:{...auth,verifyIdToken:async()=>({...user,sub:'other'})}}])await assert.rejects(()=>verifyPrivateFinanceActor(x));
for(const firebase of [undefined,{}, {sign_in_provider:' '},{sign_in_provider:' anonymous '},{sign_in_provider:'password '},{sign_in_provider:123}]){
 await assert.rejects(()=>verifyPrivateFinanceActor({...args,auth:{...auth,verifyIdToken:async()=>({...user,firebase})}}));
}
assert.throws(()=>requirePrivateFinanceWriteRelease({...env,RELEASE_ENABLED:'true'}));
const input={action:'save-draft',idToken,request:{schoolId:'000000073'}};
assert.equal(validatePrivateSalaryCommand(input),input);
for(const x of [{...input,action:'activate'},{...input,actorUid:'fake'},{...input,request:[]},{...input,idToken:undefined}])assert.throws(()=>validatePrivateSalaryCommand(x));
const n=calls;await assert.rejects(()=>commitPrivateSalaryDraft({...args,request:{}}));await assert.rejects(()=>commitPrivateSalaryDraftReview({...args,request:{}}));await assert.rejects(()=>runPrivateSalaryCommand({...args,input}));assert.equal(calls,n);
console.log('PASS private salary command boundary: shared production auth verification, exact command contract, hard-disabled save and review before credentials or transactions');
