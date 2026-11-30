import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {compareFirstTermHistory} from './diagnostics/first-term-history-evidence.mjs';
import {createReviewedFirstTermSettings} from './server-reviewed-first-term-settings-create.mjs';
const local=['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST);
if(!local){
 if(process.env.V47_REQUIRE_PUBLICATION_EMULATOR==='true')throw Error('Settings emulator required');
 console.log('SKIP isolated settings transaction test in ordinary unit runner');
}else{
 const requireAdmin=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
 const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app'),{getFirestore}=requireAdmin('firebase-admin/firestore');
 const projectId='smss-v47-marks-local-ci',schoolId='87654321';
 const app=initializeApp({projectId},'reviewed-settings-test'),db=getFirestore(app);
 const root=db.doc('schools/'+schoolId);
 try{
 const subjects=[],settings=[],marks=[],exams=[],manifests=[];
 const expectedScopes=[{classId:'6',subject:'Computer Science'},{classId:'7',subject:'Computer Science'}];
 const batch=db.batch();
 const add=(collection,list,id,fields)=>{list.push({id,fields});batch.set(root.collection(collection).doc(id),fields)};
 batch.set(root,{id:schoolId,active:true,rosterManifestMode:'ready'});
 for(const classId of ['6','7','8','9','10'])add('class_roster_manifests',manifests,classId,{schoolId,classId,ids:['6','7'].includes(classId)?['p'+classId]:[]});
 for(const {classId,subject} of expectedScopes){
  const subjectId='computer'+classId,examId='exam'+classId,maximum=classId==='6'?25:75;
  const components=[{name:'Participation',fullMarks:maximum/5},{name:'Practical/Project',fullMarks:maximum*2/5},{name:'First Term Examination',fullMarks:maximum*2/5}];
  add('subjects',subjects,subjectId,{schoolId,class:classId,name:subject,active:true});
  add('mark_settings',settings,'legacy'+classId,{schoolId,classGroup:'6-8',className:classId,subject,components,totalFullMarks:maximum});
  add('exams',exams,examId,{schoolId,class:classId,term:'1st',termKey:'first',academicYear:'2083',active:true});
  add('marks',marks,'mark'+classId,{schoolId,class:classId,subject,subjectId,term:'1st',termKey:'first',academicYear:'2083',examId,studentId:'p'+classId,isAbsent:false,scores:components.map(c=>({...c,obtained:c.fullMarks})),totalFullMarks:maximum,totalObtained:maximum});
 }
 await batch.commit();
 const history=await compareFirstTermHistory({schoolId,subjects,settings,marks,exams,manifests});
 assert.equal(history.completeCount,2);
 const args={firestore:db,projectId,schoolId,expectedDigest:history.completeDigest,expectedScopes,approval:'CREATE REVIEWED FIRST TERM SETTINGS ONLY'};
 const before=async()=>Object.fromEntries(await Promise.all(['marks','exams','subjects','class_roster_manifests','class_mark_drafts','official_marks_pointers'].map(async name=>[name,(await root.collection(name).get()).docs.map(d=>[d.id,d.data()])])));
 const preserved=await before();
 await assert.rejects(createReviewedFirstTermSettings({...args,approval:''}),/scope/);
 await assert.rejects(createReviewedFirstTermSettings({...args,expectedDigest:'0'.repeat(64)}),/plan changed/);
 await assert.rejects(createReviewedFirstTermSettings({...args,expectedScopes:[expectedScopes[0],{classId:'8',subject:'Computer Science'}]}),/scope changed/);
 assert.equal((await root.collection('mark_settings').get()).size,2);
 const result=await createReviewedFirstTermSettings(args);
 assert.equal(result.createdCount,2);assert.equal(result.publicationAuthorized,false);
 const created=await root.collection('mark_settings').get();
 assert.equal(created.size,4);
 for(const {classId} of expectedScopes){
  const item=(await root.collection('mark_settings').doc(classId+'_computer'+classId+'_1st').get()).data();
  assert.equal(item.components.reduce((a,c)=>a+c.fullMarks,0),classId==='6'?25:75);
 }
 for(const s of settings)assert.deepEqual((await root.collection('mark_settings').doc(s.id).get()).data(),s.fields);
 await assert.rejects(createReviewedFirstTermSettings(args),/plan changed/);
 assert.equal((await root.collection('mark_settings').get()).size,4);
 assert.deepEqual(await before(),preserved);
 console.log('PASS reviewed first-term Settings transaction: two school-configured maxima, stale/wrong scope/repeat refusal, atomic create only, original records unchanged');
 }finally{await deleteApp(app)}
}
