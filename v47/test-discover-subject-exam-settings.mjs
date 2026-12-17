import assert from 'node:assert/strict';
import {discoverVerifiedSubjectExamSettings} from './discover-subject-exam-settings.mjs';
const base={schoolId:'12345',subjectId:'computer',examId:'final',classId:'9'};
const record={id:'setting1',...base,active:true,components:[{key:'practical',name:'Practical',fullMarks:67},{key:'theory',name:'Theory',fullMarks:33}]};
let checks=0;
const api={doc:(_db,...path)=>path, getDoc:async ref=>({exists:()=>false}), collection:(_db,...path)=>path,where:(field,operator,value)=>({field,operator,value}),limit:n=>({limit:n}),query:(path,...constraints)=>({path,constraints}),getDocs:async q=>{if(q.path.at(-1)==='versions')return {docs:[]};assert.deepEqual(q.path,['schools','12345','mark_settings']);assert.deepEqual(q.constraints,[{field:'subjectId',operator:'==',value:'computer'},{field:'examId',operator:'==',value:'final'},{field:'classId',operator:'==',value:'9'},{field:'active',operator:'==',value:true},{limit:2}]);return {docs:[{id:'setting1',data:()=>record}]}}};
const args={db:{},api,...base,revalidate:async()=>{checks++}};
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:{getDocs:api.getDocs}}),/discovery required/);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:{collection:api.collection}}),/discovery required/);
const result=await discoverVerifiedSubjectExamSettings(args);
assert.equal(result.settingsId,'setting1');assert.equal(result.settingsVersion,1);assert.deepEqual(result.components.map(c=>c.fullMarks),[67,33]);assert.equal(checks,4);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,subjectId:'math',api:{...api,getDocs:async()=>({docs:[]})}}),/No active/);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:{...api,getDocs:async()=>({docs:[{id:'setting1',data:()=>record},{id:'setting2',data:()=>({...record,id:'setting2'})}]})}}),/Multiple active/);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:{...api,getDocs:async()=>({docs:[{id:'wrong',data:()=>record}]})}}),/identity/);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,schoolId:'school-alpha'}),/IEMIS school ID/);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:{...api,getDocs:async()=>({docs:[{id:'setting1',data:()=>({...record,schoolId:'99999'})}]})}}),/another school/);
await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:{...api,getDocs:async()=>({docs:[{id:'setting1',data:()=>({...record,subjectId:'math'})}]})}}),/unexpected record/);
let count=0;await assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,revalidate:async()=>{if(++count===2)throw new Error('Session changed')}}),/Session changed/);
console.log('V47 automatic school subject examination settings discovery passed');

// Explicit nonstandard maxima including decimals are read exactly as stored.
const custom={...record,components:[{key:'assessment',name:'Assessment',fullMarks:137.5},{key:'project',name:'Project',fullMarks:62.5}]};
const configured=await discoverVerifiedSubjectExamSettings({...args,api:{...api,getDocs:async()=>({docs:[{id:custom.id,data:()=>custom}]})}});
assert.deepEqual(configured.components.map(c=>c.fullMarks),[137.5,62.5]);
console.log('PASS arbitrary saved subject assessment maxima, not fixed 25/50/100');\n\n// A settings document with an orphan immutable version must fail closed.\nconst orphanApi={...api,getDocs:async q=>q.path.at(-1)==='versions'?{docs:[{id:'setting1_v2',data:()=>({})}]}:{docs:[{id:'setting1',data:()=>record}]}};\nawait assert.rejects(()=>discoverVerifiedSubjectExamSettings({...args,api:orphanApi}),/Orphan assessment settings versions/);\nconsole.log('PASS orphan version history is rejected before Mark Entry can load it');
