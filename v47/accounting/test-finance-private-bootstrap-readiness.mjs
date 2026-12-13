import assert from 'node:assert/strict';
import {inspectFinanceBootstrap} from './finance-private-bootstrap-readiness.mjs';
const project='smss-exam-portal-v47',schoolId='000000073',fiscalYear='2083/84',root='schools/'+schoolId;
const env={V47_FIREBASE_PROJECT_ID:project},input={schoolId,fiscalYear,makerToken:'a.b.c',approverToken:'d.e.f'};
const user=uid=>({uid,sub:uid,aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'password'}});
const member=(uid,role)=>({schoolId,uid,role,active:true});
const paths=[root,root+'/members/maker',root+'/members/checker',root+'/accounting_members/maker',root+'/accounting_members/checker',root+'/accounting_salary_draft_control/2083-84'];
const docs=new Map([[paths[0],{id:schoolId,active:true}],[paths[1],member('maker','teacher')],[paths[2],member('checker','school_admin')]]);
const auth={app:{options:{projectId:project}},async verifyIdToken(t,revoke){assert.equal(revoke,true);return user(t===input.makerToken?'maker':'checker');}};
const db={projectId:project,doc:x=>x,async runTransaction(fn,opts){assert.deepEqual(opts,{readOnly:true});return fn({async getAll(...refs){assert.deepEqual(refs,paths);return refs.map(p=>({exists:docs.has(p),data:()=>docs.get(p)}));}});}};
const args={auth,db,input,env};let r=await inspectFinanceBootstrap(args);
assert.equal(r.makerGrant,'missing');assert.equal(r.approverGrant,'missing');assert.equal(r.salaryDraftControl,'missing');assert.equal(r.writeAuthorized,false);
docs.set(paths[3],member('maker','accountant'));docs.set(paths[4],member('checker','approver'));docs.set(paths[5],{schoolId,fiscalYear,status:'closed',schema:'salary-draft-intake-v1'});
r=await inspectFinanceBootstrap(args);assert.equal(r.makerGrant,'matches');assert.equal(r.approverGrant,'matches');assert.equal(r.salaryDraftControl,'closed');assert.ok(!JSON.stringify(r).includes(schoolId));
docs.set(paths[3],member('maker','approver'));r=await inspectFinanceBootstrap(args);assert.equal(r.makerGrant,'review_required');
docs.set(paths[5],{schoolId,fiscalYear,status:'open',schema:'wrong'});assert.equal((await inspectFinanceBootstrap(args)).salaryDraftControl,'review_required');
for(const x of [{...args,env:{...env,CI:'true'}},{...args,input:{...input,approverToken:input.makerToken}},{...args,db:{...db,projectId:'wrong'}},{...args,auth:{...auth,verifyIdToken:async()=>user('maker')}}])await assert.rejects(()=>inspectFinanceBootstrap(x));
docs.set(paths[2],member('checker','teacher'));await assert.rejects(()=>inspectFinanceBootstrap(args));
docs.set(paths[2],member('checker','school_admin'));docs.set(paths[1],member('maker','viewer'));await assert.rejects(()=>inspectFinanceBootstrap(args));
// Reject malformed provider claims before the first school read.
for(const firebase of [undefined,{}, {sign_in_provider:' '},{sign_in_provider:' anonymous '},{sign_in_provider:'password '},{sign_in_provider:123},{sign_in_provider:'anonymous'},{sign_in_provider:'password',tenant:'other'}]){
 let reads=0;
 const badAuth={...auth,verifyIdToken:async t=>({...user(t===input.makerToken?'maker':'checker'),firebase})};
 const denyRead={...db,async runTransaction(){reads++;throw Error('Unexpected school read');}};
 await assert.rejects(()=>inspectFinanceBootstrap({...args,auth:badAuth,db:denyRead}));
 assert.equal(reads,0);
}
console.log('PASS private finance bootstrap readiness: missing/conflicting grants and control, distinct verified members, six read-only documents, no private identifiers in output');
