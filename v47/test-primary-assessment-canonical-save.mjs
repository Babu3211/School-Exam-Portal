import assert from 'node:assert/strict';
import {saveCanonicalCdcAssessment} from './primary-assessment-canonical-save.mjs';

const store=new Map();
const api={
 doc:(_db,...parts)=>({path:parts.join('/')}),
 getDocFromServer:async ref=>({exists:()=>store.has(ref.path),data:()=>store.get(ref.path)}),
 setDoc:async(ref,data)=>{if(store.has(ref.path))throw Error('create only');store.set(ref.path,data)},
 serverTimestamp:()=>({serverTime:true})
};
const args={
 db:{},api,auth:{currentUser:{uid:'teacherA'}},
 actor:{uid:'teacherA',schoolId:'300160001',role:'teacher',active:true},
 model:{schoolId:'300160001',grade:'4',subjectId:'math',subjectName:'Mathematics'},
 student:{id:'studentA',schoolId:'300160001',class:'4',section:'A',active:true},
 assertCurrent:()=>{}
};
const ordinary={kind:'observation',unit:'Geometry',unitEn:'Geometry',topic:'Measure angles',topicAlt:'Measure angles',date:'2083-08-10',level:3,stage:'regular',method:'',evidence:'',feedback:'Observed'};
const first=await saveCanonicalCdcAssessment({...args,records:[ordinary]});
assert.equal(first.count,1);
assert.equal(first.saved[0].collection,'cdc_observations');
const saved=[...store.values()][0];
assert.equal(saved.schoolId,'300160001');
assert.equal(saved.academicYear,'2083');
assert.equal(saved.createdBy,'teacherA');
assert.equal(saved.level,3);
assert.equal(saved.unitEn,'Geometry');
assert.equal(saved.topicAlt,'Measure angles');
assert.equal(saved.method,'');
assert.equal(saved.evidence,'');
assert.equal(saved.feedback,'Observed');
assert.equal(saved.createdAt.serverTime,true);
const retry=await saveCanonicalCdcAssessment({...args,records:[ordinary]});
assert.equal(retry.saved[0].alreadySaved,true);
assert.equal(store.size,1);
await assert.rejects(()=>saveCanonicalCdcAssessment({...args,records:[{...ordinary,date:'2083-13-01'}]}),/Invalid V46 ordinary observation/);
await assert.rejects(()=>saveCanonicalCdcAssessment({...args,actor:{...args.actor,role:'viewer'},records:[ordinary]}),/Verified CDC assessment scope/);
await assert.rejects(()=>saveCanonicalCdcAssessment({...args,auth:{currentUser:{uid:'otherUser'}},records:[ordinary]}),/Verified CDC assessment scope/);

const lower={...args,model:{...args.model,grade:'2',subjectId:'sero',subjectName:'Our Surroundings'},student:{...args.student,class:'2'}};
const indicator={kind:'indicator',unit:'Our community',outcomeId:'cdc2076-g2-7',stage:'regular',date:'2083-08-11',indicators:[true,false,true,false],usedTools:['a','','b','']};
const binary=await saveCanonicalCdcAssessment({...lower,records:[indicator]});
assert.equal(binary.saved[0].collection,'cdc_serofero_indicators');
const binaryData=[...store.entries()].find(([key])=>key.includes('/cdc_serofero_indicators/'))[1];
assert.deepEqual(binaryData.indicators,[true,false,true,false]);
assert.equal(binaryData.outcomeId,'cdc2076-g2-7');
await assert.rejects(()=>saveCanonicalCdcAssessment({...lower,records:[{...indicator,indicators:[true,false,true]}]}),/Invalid V46 four-indicator record/);
console.log('PASS canonical CDC writer: V46 payloads, append-only deterministic retry, tenant scope, date and indicator validation');
