import assert from 'node:assert/strict';
import {planInitialDraftGrants as plan} from './initial-grants-plan.mjs';
const schoolId='300160003',fiscalYear='2083/84',makerUid='demo-maker',approverUid='demo-head';
const member=(uid,role)=>({schoolId,uid,role,active:true});
const input={approval:{schoolId,fiscalYear,makerUid,approverUid,purpose:'salary-draft-only-closed',confirmed:true},school:{id:schoolId,active:true},makerMember:member(makerUid,'teacher'),approverMember:member(approverUid,'school_admin'),makerAuth:{uid:makerUid,disabled:false},approverAuth:{uid:approverUid,disabled:false},existingGrants:[],existingAssignments:[],existingControl:null};
const r=plan(input);assert.equal(r.createOnly.length,4);assert.equal(r.createOnly.at(-1).data.status,'closed');assert.equal(r.executionAllowed,false);assert.equal(r.academicRoleChanged,false);
for(const override of [{approval:{...input.approval,confirmed:false}},{approval:{...input.approval,approverUid:makerUid}},{makerMember:member(makerUid,'viewer')},{approverMember:member(approverUid,'teacher')},{makerAuth:{uid:makerUid,disabled:true}},{school:{id:'000000001',active:true}},{existingGrants:[{}]},{existingAssignments:[{}]},{existingControl:{status:'open'}},{existingControl:undefined}])assert.throws(()=>plan({...input,...override}));
console.log('PASS initial closed-only exact-pair plan; no role promotion, no execution');
