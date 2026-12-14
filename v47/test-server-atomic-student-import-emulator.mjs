// Actual Admin SDK transaction, exact local synthetic project only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {reviewOrImportStudents} from './server-atomic-student-import.mjs';
import {STUDENT_EXCEL_HEADERS as headers} from './v46-student-excel-schema.mjs';
const projectId='demo-smss-v47-browser';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081')throw Error('Local synthetic emulator required');
const req=createRequire(new URL('../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const app=initializeApp({projectId},'atomic-student-import-emulator'),db=getFirestore(app);
const schoolId='33333001',actorUid='import-admin',foreign='33333002',base='schools/'+schoolId,other='schools/'+foreign;
const path=(...parts)=>db.doc([base,...parts].join('/'));
const row=(id,admission,cls='5')=>headers.map(h=>({'IEMIS Code':schoolId,'Student IEMIS Id':id,'Admission Number':admission,'Student Name':'Synthetic '+id,'Class':cls}[h]??''));
const run=(cells,reviewDigest=null,uid=actorUid)=>reviewOrImportStudents({firestore:db,schoolId,actorUid:uid,cells,reviewDigest});
try{
 await path().create({id:schoolId,active:true,rosterManifestMode:'ready'});
 await db.doc(other).create({id:foreign,active:true});
 await db.doc(other+'/students/other').create({schoolId:foreign,name:'Foreign synthetic',class:'5',studentIemisId:'0002'});
 await path('members',actorUid).create({schoolId,uid:actorUid,role:'school_admin',active:true});
 await path('members','viewer').create({schoolId,uid:'viewer',role:'viewer',active:true});
 await path('students','old').create({schoolId,name:'Original synthetic',class:'5',studentIemisId:'0001',active:true});
 await path('class_roster_manifests','5').create({schoolId,classId:'5',version:1,ids:['old'],names:{old:'Original synthetic'}});
 const cells=[headers,row('0002','A2'),row('0003','A3')],review=await run(cells);
 assert.equal(review.committed,false);assert.equal((await db.collection(base+'/students').get()).size,1);
 await assert.rejects(run(cells,null,'viewer'));
 await path('members',actorUid).update({active:false});await assert.rejects(run(cells,review.reviewDigest));await path('members',actorUid).update({active:true});
 const results=await Promise.allSettled([run(cells,review.reviewDigest),run(cells,review.reviewDigest)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await db.collection(base+'/students').get()).size,3);
 const manifest=(await path('class_roster_manifests','5').get()).data();
 assert.equal(manifest.version,2);assert.equal(manifest.ids.length,3);assert.equal(Object.keys(manifest.names).length,3);
 assert.equal((await path('students','old').get()).data().name,'Original synthetic');
 assert.equal((await db.doc(other+'/students/other').get()).data().studentIemisId,'0002');
 await assert.rejects(run(cells));
 console.log('PASS real Admin SDK student import emulator: concurrent commit, role revocation, manifest and cross-school preservation');
}finally{await deleteApp(app)}
