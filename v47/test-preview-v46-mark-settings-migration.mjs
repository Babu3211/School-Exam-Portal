import assert from 'node:assert/strict';
import {previewV46MarkSettingsMigration} from './preview-v46-mark-settings-migration.mjs';
const legacy={classGroup:'9-10',subject:'Computer',components:[{name:'Participation',fullMarks:7},{name:'Practical/Project',fullMarks:63},{name:'Term',fullMarks:30}]};
const args={legacy,schoolId:'12345',classId:'9',subjectId:'computer',examId:'final',verifiedSubjectName:'Computer'};
const result=previewV46MarkSettingsMigration(args);
assert.equal(result.writeAuthorized,false);
assert.equal(result.requiresManualApproval,true);
assert.deepEqual(result.settings.components.map(x=>x.fullMarks),[7,63,30]);
assert.deepEqual(result.settings.components.map(x=>x.key),['component_1','component_2','component_3']);
assert.equal(Object.isFrozen(result.settings.components[0]),true);
await assert.rejects(async()=>previewV46MarkSettingsMigration({...args,examId:''}),/Explicit verified/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,classId:'6'}),/class group/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,verifiedSubjectName:'Math'}),/subject name/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,legacy:{...legacy,className:'10'}}),/another class/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,legacy:{...legacy,components:[{name:'Participation',fullMarks:0}]}}),/positive full marks/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,legacy:{...legacy,totalFullMarks:99}}),/total full marks mismatch/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,legacy:{...legacy,components:Array.from({length:7},(_,i)=>({name:'Part '+i,fullMarks:1}))}}),/six-part limit/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,legacy:{...legacy,components:[{name:'Oversize',fullMarks:5001}]}}),/positive full marks/);
assert.throws(()=>previewV46MarkSettingsMigration({...args,classId:'1',legacy:{classGroup:'1-3',subject:'Computer',components:[{name:'No. of Learning Achievement',fullMarks:3},{name:'Full Marks',fullMarks:12},{name:'Obtained Learning Achievement',fullMarks:12}]}}),/dedicated IEMIS migration/);
console.log('V47 read-only V46 mark settings schema preview passed');

import {prepareLegacySettingsEditor} from './preview-v46-mark-settings-migration.mjs';
{
 const schoolId='12345',classId='6',subjectId='math',examId='2nd';
 const subjects=[{id:subjectId,name:'Mathematics',active:true}];
 const base={schoolId,classGroup:'6-8',subject:'Math',components:[{name:'Assessment',fullMarks:137.5},{name:'Project',fullMarks:62.5}]};
 const group={id:'old_group',fields:{...base,components:[{name:'Assessment',fullMarks:50}]}};
 const exact={id:'old_class',fields:{...base,className:'6'}};
 const scope={schoolId,classId,subjectId,examId,subjects};
 const result=prepareLegacySettingsEditor({...scope,records:[group,exact]});
 assert.equal(result.sourceId,'old_class');assert.equal(result.sourceScope,'Class-specific');assert.deepEqual(result.settings.components.map(c=>c.fullMarks),[137.5,62.5]);assert.equal(result.writeAuthorized,false);
 assert.equal(prepareLegacySettingsEditor({...scope,records:[group]}).sourceScope,'Group fallback');
 assert.throws(()=>prepareLegacySettingsEditor({...scope,records:[group,{...exact,fields:{...exact.fields,components:[]}}]}),/components/i);
 assert.throws(()=>prepareLegacySettingsEditor({...scope,records:[exact,{...exact,id:'duplicate'}]}),/Multiple preferred/);
 assert.throws(()=>prepareLegacySettingsEditor({...scope,subjects:[...subjects,{id:'other',name:'Math',active:true}],records:[exact]}),/ambiguous/);
 assert.throws(()=>prepareLegacySettingsEditor({...scope,records:[{...exact,fields:{...exact.fields,schoolId:'99999'}}]}),/Foreign/);
 assert.throws(()=>prepareLegacySettingsEditor({...scope,records:[{...exact,fields:{...exact.fields,term:'1st'}}]}),/No matching/);
}
{
 const scope={schoolId:'12345',classId:'1',subjectId:'math',examId:'final',subjects:[{id:'math',name:'Mathematics',active:true}]};
 const fields={schoolId:'12345',classGroup:'1-3',className:'1',subject:'गणित',components:[{name:'No. of Learning Achievement',fullMarks:3},{name:'Full Marks',fullMarks:12},{name:'Obtained Learning Achievement',fullMarks:12}]};
 const result=prepareLegacySettingsEditor({...scope,records:[{id:'primary',fields}]});
 assert.deepEqual(result.settings.components.map(c=>[c.key,c.fullMarks]),[['count',3],['obtained',12]]);
 assert.equal(Object.hasOwn(result.settings,'examId'),false,'common Settings must not depend on selected term');
}
console.log('PASS V46 source precedence editor: saved maxima, scope, duplicates, primary derived field and explicit term');

// Legacy audit and browser editor must recognize the same class spellings.
{
 const schoolId='12345',classId='9',subjectId='computer',examId='final';
 const scope={schoolId,classId,subjectId,examId,subjects:[{id:subjectId,name:'Computer',active:true}]};
 const base={schoolId,classGroup:'9-10',subject:'Computer',components:[{name:'Project',fullMarks:137.5}]};
 const group={id:'group',fields:{...base,components:[{name:'Project',fullMarks:50}]}};
 for(const className of ['कक्षा ९','कक्षा९','Class 9','class9','९',9,' 9 ']){
  const exact={id:'exact',fields:{...base,className}};
  const result=prepareLegacySettingsEditor({...scope,records:[group,exact]});
  assert.equal(result.sourceId,'exact');assert.equal(result.settings.components[0].fullMarks,137.5);assert.equal(result.writeAuthorized,false);
  assert.throws(()=>prepareLegacySettingsEditor({...scope,records:[exact,{id:'duplicate',fields:{...base,className:'9'}}]}),/Multiple preferred/);
 }
 for(const className of [0,false,'8','कक्षा ११','unknown',' ',{},[]])assert.throws(()=>prepareLegacySettingsEditor({...scope,records:[group,{id:'bad',fields:{...base,className}}]}),/Invalid legacy class-specific scope/);
 for(const className of [undefined,null,''])assert.equal(prepareLegacySettingsEditor({...scope,records:[{id:'group',fields:{...base,className}}]}).sourceScope,'Group fallback');
 assert.equal(prepareLegacySettingsEditor({...scope,records:[group,{id:'other',fields:{...base,className:'कक्षा १०'}}]}).sourceId,'group');
}
console.log('PASS normalized legacy class identity: exact precedence, duplicates, malformed scope refused, valid group fallback');

 {
  const {explainLegacySettingsReview}=await import('./preview-v46-mark-settings-migration.mjs');
  const schoolId='12345',classId='2',subjectId='sero',examId='1st';
  const subjects=[{id:subjectId,name:'Hamro Serofero',active:true}];
  const parts=[{name:'No. of Learning Achievement',fullMarks:33},{name:'Full Marks',fullMarks:132},{name:'Obtained Learning Achievement',fullMarks:132}];
  const records=['Hamro Serofero','सेरोफेरो'].map((subject,i)=>({id:'old'+i,fields:{schoolId,classGroup:'1-3',className:classId,subject,components:parts}}));
  const args={schoolId,classId,subjectId,examId,subjects,records};
  const before=structuredClone(args);
  let error;try{prepareLegacySettingsEditor(args)}catch(e){error=e}
  assert.match(error.message,/Multiple preferred/);
  const detail=explainLegacySettingsReview(args,error);
  assert.equal(detail.reason,'multiple');assert.deepEqual(detail.sources.map(s=>s.fullMarks),[132,132]);
  assert.deepEqual(detail.sources.map(s=>s.name),['Hamro Serofero','सेरोफेरो']);
  assert.deepEqual(args,before);
  assert.throws(()=>prepareLegacySettingsEditor(args),/Multiple preferred/);
  assert.deepEqual(explainLegacySettingsReview({...args,records:[]},new Error('No matching saved legacy settings')).sources,[]);
  assert.equal(explainLegacySettingsReview({...args,records:[]},new Error('No matching saved legacy settings')).reason,'missing');
  assert.deepEqual(explainLegacySettingsReview({...args,records:[{...records[0],fields:{...records[0].fields,schoolId:'99999'}},records[1]]},error).sources,[]);
  console.log('PASS unresolved Settings review: duplicate bilingual sources visible without selecting, primary derived maximum correct, missing/foreign data protected');
 }


{
 const {prepareReviewableLegacySettingsEditor}=await import('./preview-v46-mark-settings-migration.mjs');
 const schoolId='12345',classId='2',subjectId='sero',examId='1st';
 const subjects=[{id:subjectId,name:'Hamro Serofero',active:true}];
 const parts=[{name:'No. of Learning Achievement',fullMarks:33},{name:'Full Marks',fullMarks:132},{name:'Obtained Learning Achievement',fullMarks:132}];
 const records=['Hamro Serofero','सेरोफेरो'].map((subject,i)=>({id:'old'+i,fields:{schoolId,classGroup:'1-3',className:classId,subject,components:parts,totalFullMarks:297}}));
 const args={schoolId,classId,subjectId,examId,subjects,records};
 const before=structuredClone(args);
 const result=prepareReviewableLegacySettingsEditor(args);
 assert.equal(result.equivalentSources,true);
 assert.equal(result.sourceId,null);assert.deepEqual(result.sourceIds,['old0','old1']);
 assert.deepEqual(result.settings.components.map(c=>c.fullMarks),[33,132]);
 assert.equal(result.writeAuthorized,false);assert.equal(result.requiresManualApproval,true);
 assert.deepEqual(prepareReviewableLegacySettingsEditor({...args,records:[...records].reverse()}),result);
 assert.deepEqual(args,before);
 assert.throws(()=>prepareLegacySettingsEditor(args),/Multiple preferred/);
 const changed=structuredClone(records);changed[1].fields.components=[{name:parts[0].name,fullMarks:30},{name:parts[1].name,fullMarks:120},{name:parts[2].name,fullMarks:120}];changed[1].fields.totalFullMarks=270;
 assert.throws(()=>prepareReviewableLegacySettingsEditor({...args,records:changed}),/Multiple preferred/);
 const invalid=structuredClone(records);invalid[1].fields.totalFullMarks=0;
 assert.throws(()=>prepareReviewableLegacySettingsEditor({...args,records:invalid}),/Multiple preferred/);
 assert.throws(()=>prepareReviewableLegacySettingsEditor({...args,records:[...records,{id:'bad',fields:{...records[0].fields,className:'unknown'}}]}),/Invalid legacy class-specific/);
 assert.throws(()=>prepareReviewableLegacySettingsEditor({...args,records:[...records,{id:'foreign',fields:{...records[0].fields,schoolId:'99999'}}]}),/Foreign/);
 const group={id:'group',fields:{...records[0].fields,className:'',components:changed[1].fields.components,totalFullMarks:270}};
 assert.deepEqual(prepareReviewableLegacySettingsEditor({...args,records:[group,...records]}).sourceIds,['old0','old1']);
 console.log('PASS Admin review of identical bilingual settings without source selection; conflicting, invalid and foreign sources refused; strict editor unchanged');
}


// Owner-confirmed distinct subjects: Science and Technology is not Environment Science.
// Never borrow achievement counts or component maxima across these subjects.
{
 const {legacySettingsSubjectKey:key,prepareReviewableLegacySettingsEditor:review}=await import('./preview-v46-mark-settings-migration.mjs');
 const sciences=['Science','Science and Technology','Science & Technology','विज्ञान','विज्ञान तथा प्रविधि','अनिवार्य विज्ञान तथा प्रविधि'];
 const environments=['Environment Science','Environmental Science','वातावरण विज्ञान','ऐच्छिक प्रथम: वातावरण विज्ञान','Optional I: Environmental Science'];
 for(const grade of ['1','2','3','4','5','6','7','8','9','10'])for(const a of sciences)for(const b of environments)assert.notEqual(key(a,grade),key(b,grade),grade+': '+a+' vs '+b);
 const schoolId='12345',classId='3',examId='1st',subjectId='science';
 const subjects=[{id:subjectId,name:'Science',active:true},{id:'environment',name:'Environment Science',active:true}];
 const parts=n=>[{name:'No. of Learning Achievement',fullMarks:n},{name:'Full Marks',fullMarks:4*n},{name:'Obtained Learning Achievement',fullMarks:4*n}];
 const fields={schoolId,classGroup:'1-3',className:'3'};
 const environment={id:'old_environment',fields:{...fields,subject:'Environment Science',components:parts(48)}};
 const science={id:'old_science',fields:{...fields,subject:'Science and Technology',components:parts(12)}};
 const scope={schoolId,classId,examId,subjectId,subjects};
 assert.throws(()=>review({...scope,records:[environment]}),/No matching saved legacy settings/);
 const result=review({...scope,records:[environment,science]});
 assert.equal(result.sourceId,science.id);
 assert.deepEqual(result.settings.components.map(c=>c.fullMarks),[12,48]);
 assert.equal(result.writeAuthorized,false);
 assert.throws(()=>review({...scope,subjectId:'environment',records:[science]}),/No matching saved legacy settings/);
 const separate=review({...scope,subjectId:'environment',records:[science,environment]});
 assert.equal(separate.sourceId,environment.id);
 assert.deepEqual(separate.settings.components.map(c=>c.fullMarks),[48,192]);
 console.log('PASS separate Science and Technology / Environment Science identities across grades and exact source-only achievement maxima');
}
