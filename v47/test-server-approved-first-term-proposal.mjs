import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildFirstTermSettingsProposal,firstTermSettingsReviewSheet} from './diagnostics/first-term-settings-proposal.mjs';
import {createApprovedFirstTermProposal} from './server-approved-first-term-proposal.mjs';
const projectId='smss-v47-marks-local-ci',schoolId='87654322';
const local=['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST);
if(!local){
 if(process.env.V47_REQUIRE_PUBLICATION_EMULATOR==='true')throw Error('Exact emulator required');
 console.log('SKIP approved Settings transaction in ordinary unit runner; dedicated emulator job required');
}else{
const requireAdmin=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireAdmin('firebase-admin/app'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId},'approved-68-settings-test'),db=getFirestore(app),root=db.doc('schools/'+schoolId);
try{
 const subjects=[],settings=[],batch=db.batch();
 batch.set(root,{id:schoolId,active:true,rosterManifestMode:'ready'});
 const add=(name,list,id,fields)=>{list.push({id,fields});batch.set(root.collection(name).doc(id),fields)};
 const counts=[6,6,7,8,7,8,8,8,8,8];
 const missing=new Set(['2_0','3_0','4_0','4_1']),protectedSet=new Set(['6_0','7_0']);
 for(let n=1;n<=10;n++)for(let i=0;i<counts[n-1];i++){
  const classId=String(n),id='s'+n+'_'+i,key=n+'_'+i,subject='Synthetic Subject '+i;
  add('subjects',subjects,id,{schoolId,class:classId,name:subject,active:true});
  if(missing.has(key))continue;
  const group=n<=3?'1-3':n<=5?'4-5':n<=8?'6-8':'9-10';
  const components=n<=5?[{name:'No. of Learning Achievement',fullMarks:5},{name:'Full Marks',fullMarks:20},{name:'Obtained Learning Achievement',fullMarks:20}]:[{name:'Participation',fullMarks:4},{name:'Practical/Project',fullMarks:36},{name:'First Term Examination',fullMarks:10}];
  add('mark_settings',settings,'legacy_'+key,{schoolId,classGroup:group,className:classId,subject,components});
  if(protectedSet.has(key))add('mark_settings',settings,classId+'_'+id+'_1st',{id:classId+'_'+id+'_1st',schoolId,classId,subjectId:id,examId:'1st',active:true,components:[{key:'x',name:'Original',fullMarks:73}]});
 }
 batch.set(root.collection('marks').doc('sentinel'),{untouched:true});
 await batch.commit();
 const input={schoolId,subjects,settings},plan=buildFirstTermSettingsProposal(input),sheet=firstTermSettingsReviewSheet(input);
 assert.equal(plan.proposed.length,68);
 const expectedRows=sheet.rows.map(r=>[r.classId,r.subject,r.status]);
 const args={firestore:db,projectId,schoolId,expectedDigest:plan.summary.digest,expectedRows,approval:'CREATE EXACT REVIEWED 68 FIRST TERM SETTINGS ONLY'};
 const size=async()=>(await root.collection('mark_settings').get()).size;
 await assert.rejects(createApprovedFirstTermProposal({...args,approval:''}),/approved scope/);
 await assert.rejects(createApprovedFirstTermProposal({...args,expectedDigest:'0'.repeat(64)}),/plan changed/);
 await assert.rejects(createApprovedFirstTermProposal({...args,expectedRows:expectedRows.map((r,i)=>i===0?[r[0],'Different subject',r[2]]:r)}),/plan changed/);
 assert.equal(await size(),settings.length);
 const result=await createApprovedFirstTermProposal(args);
 assert.equal(result.createdCount,68);assert.equal(result.verified,true);assert.equal(result.publicationAuthorized,false);
 assert.equal(await size(),settings.length+68);
 for(const s of settings)assert.deepEqual((await root.collection('mark_settings').doc(s.id).get()).data(),s.fields);
 for(const s of plan.proposed)assert.deepEqual((await root.collection('mark_settings').doc(s.settings.id).get()).data(),s.settings);
 for(const key of missing){const [n,i]=key.split('_');assert.equal((await root.collection('mark_settings').doc(n+'_s'+n+'_'+i+'_1st').get()).exists,false)}
 assert.deepEqual((await root.collection('marks').doc('sentinel').get()).data(),{untouched:true});
 await assert.rejects(createApprovedFirstTermProposal(args),/plan changed/);
 assert.equal(await size(),settings.length+68);
 console.log('PASS 68 exact approved Settings atomic create, 2 existing protected, 4 excluded, stale/repeat refused, postflight verified');
}finally{await deleteApp(app)}

}
