import assert from 'node:assert/strict';
import {loadResolvedAssessmentSettingsVersion} from './resolve-assessment-settings-version.mjs';
import {prepareAssessmentSettingsVersion,assessmentSettingsVersionId} from './assessment-settings-versioning.mjs';
const settings={id:'9_computer_final',schoolId:'300160003',classId:'9',subjectId:'computer',examId:'final',active:true,
 components:[{key:'written',name:'Written',fullMarks:100}]};
const v2=prepareAssessmentSettingsVersion({settings,components:[{key:'written',name:'Written',fullMarks:80},{key:'project',name:'Project',fullMarks:20}],version:2,createdBy:'adminA',createdAt:{seconds:2},previousVersionId:assessmentSettingsVersionId(settings.id,1)});
const head={format:'smss-v47-assessment-settings-head-v1',settingsId:settings.id,schoolId:settings.schoolId,classId:settings.classId,subjectId:settings.subjectId,examId:settings.examId,activeVersion:2,versionId:v2.versionId,updatedBy:'adminA'};
function fixture({headValue=null,versionValue=null,orphan=false}={}){
 const calls=[];const api={
  doc:(_db,...p)=>p,collection:(_db,...p)=>p,limit:n=>({limit:n}),query:(path,...constraints)=>({path,constraints}),
  getDoc:async path=>{calls.push(['get',path]);if(path[2]==='mark_settings_heads')return {exists:()=>headValue!==null,data:()=>headValue};if(path[4]==='versions')return {exists:()=>versionValue!==null,data:()=>versionValue};throw Error('Unexpected doc '+path.join('/'))},
  getDocs:async q=>{calls.push(['list',q.path]);return {docs:orphan?[{id:'orphan'}]:[]}}
 };return {api,calls};
}
let checks=0;
{
 const f=fixture();const v=await loadResolvedAssessmentSettingsVersion({db:{},api:f.api,settings,revalidate:async()=>{checks++}});
 assert.equal(v.version,1);assert.equal(v.createdBy,'legacy_import');assert.equal(v.components[0].fullMarks,100);
 assert.equal(f.calls.filter(x=>x[0]==='list').length,1);
}
{
 const f=fixture({headValue:head,versionValue:v2});
 const v=await loadResolvedAssessmentSettingsVersion({db:{},api:f.api,settings,revalidate:async()=>{}});
 assert.equal(v.version,2);assert.equal(v.versionId,v2.versionId);assert.deepEqual(v.components.map(x=>x.fullMarks),[80,20]);
}
{
 const f=fixture({orphan:true});
 await assert.rejects(loadResolvedAssessmentSettingsVersion({db:{},api:f.api,settings,revalidate:async()=>{}}),/Orphan/);
}
{
 const f=fixture({headValue:head,versionValue:{...v2,schoolId:'999999999'}});
 await assert.rejects(loadResolvedAssessmentSettingsVersion({db:{},api:f.api,settings,revalidate:async()=>{}}),/version mismatch|integrity/i);
}
{
 const f=fixture({headValue:{...head,versionId:'wrong'},versionValue:v2});
 await assert.rejects(loadResolvedAssessmentSettingsVersion({db:{},api:f.api,settings,revalidate:async()=>{}}),/pointer version mismatch/);
}
let n=0;const f=fixture();await assert.rejects(loadResolvedAssessmentSettingsVersion({db:{},api:f.api,settings,revalidate:async()=>{if(++n===2)throw Error('Session changed')}}),/Session changed/);
assert(checks>=3);
console.log('PASS version-aware Assessment Settings read: legacy v1, immutable active version, orphan/mismatch fail-closed, session revalidation');
