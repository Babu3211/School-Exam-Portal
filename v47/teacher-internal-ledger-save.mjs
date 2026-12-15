import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {teacherInternalScope,planTeacherInternalLedger} from './teacher-internal-ledger-plan.mjs';
import {sameFirestoreRecord as same} from './firestore-record-equality.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
function refs(db,api,actor,scope){
 const {schoolId,classId,subjectId}=scope,id=completeClassDraftId(scope),settingsId=classId+'_'+subjectId,uid=actor.uid;
 const p=(...parts)=>api.doc(db,'schools',schoolId,...parts);
 return {school:p(),member:p('members',uid),manifest:p('class_roster_manifests',classId),settings:p('mark_settings',settingsId),subject:p('subjects',subjectId),assignment:p('teacher_assignments',schoolId+':'+uid+':'+classId+':'+subjectId),source:p('teacher_mark_drafts',uid,'class_drafts',id),saved:p('spark_reviewed_class_saves',id)};
}
const read=async(get,r)=>{const snap=await get(r);return snap.exists()?snap.data():null};
function session(actor,auth,scope,check){
 check();if(actor?.role!=='teacher'||actor.active!==true||actor.schoolId!==scope.schoolId||auth.currentUser?.uid!==actor.uid)throw Error('Teacher session changed');
}
export async function prepareTeacherInternalSave({db,api,auth,actor,scope,loadedContext,subjectName,check=()=>{}}){
 session(actor,auth,scope,check);
 const r=refs(db,api,actor,scope),get=x=>api.getDocFromServer(x);
 const school=await read(get,r.school);session(actor,auth,scope,check);
 if(!teacherInternalScope({actor,school,...scope,subjectName,loadedContext}))return null;
 const prior=await read(get,r.saved);session(actor,auth,scope,check);
 if(prior&&(prior.savedBy!==actor.uid||prior.draft?.format!=='smss-v47-teacher-class-draft-v1'))throw Error('Existing school ledger retained. Admin must resolve before this teacher can update it.');
 if(prior&&(!Number.isSafeInteger(prior.saveRevision)||prior.saveRevision<1))throw Error('Invalid saved ledger revision');
 return {expectedSaveRevision:prior?.saveRevision??0};
}
export async function finalizeTeacherInternalSave({db,api,auth,actor,scope,loadedContext,expectedSaveRevision,expectedDraftRevision,check=()=>{}}){
 session(actor,auth,scope,check);
 const r=refs(db,api,actor,scope);
 const result=await api.runTransaction(db,async tx=>{
  const get=x=>read(y=>tx.get(y),x);
  const [school,member,manifest,settings,subject,assignment,stored,prior]=await Promise.all([r.school,r.member,r.manifest,r.settings,r.subject,r.assignment,r.source,r.saved].map(get));
  session(actor,auth,scope,check);
  if(member?.uid!==actor.uid||member.schoolId!==scope.schoolId||member.role!=='teacher'||member.active!==true)throw Error('Teacher membership revoked');
  if(manifest?.version!==loadedContext?.rosterVersion||!same(settings?.components,loadedContext?.components))throw Error('Loaded roster or settings changed');
  const plan=planTeacherInternalLedger({actor,...scope,school,manifest,settings,subject,assignment,stored,prior,expectedSaveRevision,expectedDraftRevision});
  if(!plan.unchanged)tx.set(r.saved,{...plan.data,savedAt:api.serverTimestamp()});
  return {saveRevision:plan.saveRevision,rosterCount:plan.rosterCount,stored,manifest,settings};
 },{maxAttempts:1});
 session(actor,auth,scope,check);
 const saved=await read(x=>api.getDocFromServer(x),r.saved);
 session(actor,auth,scope,check);
 if(saved?.saveRevision!==result.saveRevision||!same(saved.draft,result.stored))throw Error('Ledger readback not confirmed; reload before retrying');
 const verified=verifyReviewedClassSnapshot({...scope,manifest:result.manifest,settings:result.settings,saved});
 if(verified.adminReviewed!==false||verified.rosterCount!==result.rosterCount)throw Error('Teacher ledger verification failed');
 return Object.freeze({schoolInternalSaved:true,saveRevision:verified.saveRevision,rosterCount:verified.rosterCount,publicationAllowed:false});
}
