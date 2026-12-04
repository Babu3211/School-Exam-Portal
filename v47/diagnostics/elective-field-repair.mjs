// Exact, additive repair of two elective fields only; never marks or identities.
import {createHash} from 'node:crypto';
import {planStudentLegacyFieldRepair} from './student-legacy-field-repair-plan.mjs';
import assert from 'node:assert/strict';
const fields=['optionalSubject1','optionalSubject2'];
const scalar=v=>v?.stringValue;
export function prepareElectiveRepair({schoolId,source,target,versions,expectedByClass={'9':24,'10':18}}){
 const plan=planStudentLegacyFieldRepair({schoolId,source,target});
 const rows=[],byClass={'9':0,'10':0};
 for(const p of plan.patches){
  const t=target.get(p.id),cls=scalar(t?.class);
  if(!fields.some(k=>Object.hasOwn(p.fields,k)))continue;
  if(!Object.hasOwn(byClass,cls)||t?.active?.booleanValue!==true||
    !fields.every(k=>typeof scalar(p.fields[k])==='string'&&!Object.hasOwn(t,k))||
    typeof versions.get(p.id)!=='string'||!/^\d{4}-\d\d-\d\dT/.test(versions.get(p.id)))throw Error('Elective repair requires exact missing pair and active identity');
  rows.push({id:p.id,classId:cls,updateTime:versions.get(p.id),fields:Object.fromEntries(fields.map(k=>[k,p.fields[k]]))});
  byClass[cls]++;
 }
 rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const digest=createHash('sha256').update(JSON.stringify({schoolId,rows})).digest('hex');
 return {rows,summary:{byClass,count:rows.length,digest,expectedCountMatched:Object.keys(byClass).every(k=>byClass[k]===expectedByClass[k]),writeAuthorized:false}};
}
export function electiveCommitWrites({schoolId,plan,confirmation}){
 if(schoolId!=='300160003'||plan.summary.expectedCountMatched!==true||plan.summary.count!==42||
    plan.rows.length!==42||plan.summary.digest!==confirmation||!/^[a-f0-9]{64}$/.test(confirmation))throw Error('Exact reviewed elective repair required');
 const digest=createHash('sha256').update(JSON.stringify({schoolId,rows:plan.rows})).digest('hex');
 if(digest!==confirmation||new Set(plan.rows.map(r=>r.id)).size!==42)throw Error('Plan changed');
 return plan.rows.map(r=>{
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(r.id)||!['9','10'].includes(r.classId)||
   Object.keys(r.fields).sort().join(',')!==fields.join(',')||
   !fields.every(k=>typeof scalar(r.fields[k])==='string'&&scalar(r.fields[k]).trim()&&scalar(r.fields[k]).length<=500))throw Error('Invalid repair row');
  return {update:{name:'projects/smss-exam-portal-v47/databases/(default)/documents/schools/'+schoolId+'/students/'+r.id,fields:r.fields},
   updateMask:{fieldPaths:fields},currentDocument:{updateTime:r.updateTime}};
 });
}
export function selfTestElectiveRepair(){
 const str=stringValue=>({stringValue}),schoolId='300160003',source=new Map(),target=new Map(),versions=new Map();
 for(let i=0;i<42;i++){
  const id='synthetic'+i,cls=i<24?'9':'10';
  source.set(id,{studentName:str('Synthetic '+i),class:str(cls),studentIemisNo:str('I'+i),optionalSubject1:str('A'),optionalSubject2:str('B')});
  target.set(id,{name:str('Synthetic '+i),class:str(cls),schoolId:str(schoolId),studentIemisId:str('I'+i),active:{booleanValue:true}});
  versions.set(id,'2026-12-04T00:00:00Z');
 }
 const plan=prepareElectiveRepair({schoolId,source,target,versions});
 assert.equal(plan.summary.expectedCountMatched,true);
 const writes=electiveCommitWrites({schoolId,plan,confirmation:plan.summary.digest});
 assert.equal(writes.length,42);assert.deepEqual(writes[0].updateMask.fieldPaths,fields);
 assert.equal(writes[0].currentDocument.updateTime,'2026-12-04T00:00:00Z');
 assert.throws(()=>electiveCommitWrites({schoolId,plan,confirmation:'0'.repeat(64)}));
 const prior=target.get('synthetic0');target.set('synthetic0',{...prior,optionalSubject1:str('Existing')});
 assert.throws(()=>prepareElectiveRepair({schoolId,source,target,versions}));
 target.set('synthetic0',{...prior,name:str('Different')});
 const reduced=prepareElectiveRepair({schoolId,source,target,versions});
 assert.equal(reduced.summary.expectedCountMatched,false);
 assert.throws(()=>electiveCommitWrites({schoolId,plan:reduced,confirmation:reduced.summary.digest}));
 console.log('PASS exact 42-student elective-only repair, no overwrite, changed identity and approval guards');
}
