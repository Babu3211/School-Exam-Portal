// Bounded, school-admin-only server inventory; no writes, no inferred enrollment.
import {inspectNebEnrollment} from './neb-enrollment-review.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId} from './school-paths.mjs';
export async function readNebAssignmentInventory({db,api,auth,actor,schoolId,classId,assertCurrent}){
 validateSchoolId(schoolId);
 const uid=actor?.uid;
 if(!uid||auth?.currentUser?.uid!==uid||actor.schoolId!==schoolId||actor.role!=='school_admin'||actor.active!==true||!['11','12'].includes(classId)||typeof assertCurrent!=='function')throw Error('Verified upper secondary School Admin required');
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid||actor.uid!==uid||actor.schoolId!==schoolId||actor.role!=='school_admin'||actor.active!==true)throw Error('School session changed')};
 const verify=async()=>{check();const session=await verifySchoolSession({schoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});check();if(session.role!=='school_admin')throw Error('School Admin revoked')};
 await verify();
 const serverApi={...api,getDocs:async q=>{check();const s=await api.getDocsFromServer(q);check();return s}};
 const [roster,catalog]=await Promise.all([loadCompleteClassRoster({db,api:serverApi,actor,schoolId,classId,activeOnly:true}),readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:check})]);check();
 if(catalog.some(s=>typeof s.active!=='boolean'))throw Error('Unknown subject activity');
 const subjects=catalog.filter(s=>s.active).map(s=>({...s,schoolId,class:classId}));
 // One explicitly requested server scan; cap at 2,000 to avoid exhausting
 // daily Spark quota in a single UI action. Larger schools fail closed.
 const rows=[],seen=new Set();let last=null;
 for(let page=0;page<21;page++){
  check();const constraints=[api.where('class','==',classId),api.orderBy('__name__'),api.limit(100)];if(last!==null)constraints.push(api.startAfter(last));
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'subject_assignments'),...constraints));check();
  if(!Array.isArray(snap.docs)||snap.docs.length>100)throw Error('Invalid assignment page');
  for(const doc of snap.docs){
   if(typeof doc.id!=='string'||seen.has(doc.id)||last!==null&&doc.id<=last||doc.ref?.path!==undefined&&doc.ref.path!=='schools/'+schoolId+'/subject_assignments/'+doc.id)throw Error('Assignment pagination changed');
   last=doc.id;seen.add(last);const data=doc.data();
   if(!data||data.schoolId!==schoolId||data.class!==classId||Object.hasOwn(data,'active')&&typeof data.active!=='boolean')throw Error('Invalid assignment scope or activity');
   if(seen.size>2000)throw Error('Assignment review exceeds 2000 record safety limit');
   if(data.active!==false)rows.push({...data,id:doc.id});
  }
  if(snap.docs.length<100)break;
 }
 await verify();
 const inventory=inspectNebEnrollment({schoolId,classId,students:roster.students,subjects,assignments:rows});check();
 return {inventory,students:roster.students.map(s=>({id:s.id,name:String(s.nameEnglish??s.name??s.id)})),subjects:subjects.map(s=>({id:s.id,name:s.name})),scanned:seen.size,observedOnly:true};
}
