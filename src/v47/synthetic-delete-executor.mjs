// Executable transaction rehearsal for the isolated CI Firestore fixture.
// No production endpoint, no production project ID, no global Auth deletion.
// Known fixture inventory only: it does NOT guarantee absence of new documents
// outside the reviewed fixture list during concurrent production writes.
import {sameFirestoreRecord} from '../../v47/firestore-record-equality.mjs';
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {buildStudentCascadeMutations} from './student-cascade-mutations.mjs';
import {buildSubjectCascadeMutations,buildMemberCascadeMutations} from './subject-member-cascade-mutations.mjs';
import {buildExamCascadeMutations} from './staff-exam-cascade-mutations.mjs';
import {buildStaffDepartureMutations} from './staff-departure-mutations.mjs';
const fixtureProject='smss-v47-emulator-tests';
const fixtureSchools=new Set(['33445566','55443322','99112233','99223344']);
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const exists=s=>typeof s?.exists==='function'?s.exists():s?.exists===true;
export async function executeReviewedSyntheticDelete({db,api,schoolId,actorUid,kind,targetId,classId,expected,confirmation}){
 validateSchoolId(schoolId);
 if(db?.app?.options?.projectId!==fixtureProject||!fixtureSchools.has(schoolId))throw Error('Synthetic emulator fixture project only');
 if(!safe(actorUid)||!safe(targetId)||!['student','subject','role','staff','exam'].includes(kind))throw Error('Invalid fixture target');
 if(!Array.isArray(expected)||!expected.length||expected.length>400||typeof api?.runTransaction!=='function'||typeof api?.doc!=='function'||typeof api?.getDoc!=='function')throw Error('Bounded verified fixture inventory required');
 const root='schools/'+schoolId,seen=new Set();
 for(const r of expected){
  const p=typeof r?.path==='string'?r.path.split('/'):[];
  if(p.length<4||p.length%2!==0||p[0]!=='schools'||p[1]!==schoolId||p.some(x=>!x||x==='.'||x==='..')||p[2].startsWith('accounting_')||r.data?.schoolId!==schoolId||seen.has(r.path))throw Error('Foreign, finance or duplicate fixture record');
  seen.add(r.path);
 }
 const ref=p=>api.doc(db,p);
 const candidate=records=>{
  const a={schoolId,classId,records,confirmation};
  if(kind==='student')return buildStudentCascadeMutations({...a,studentId:targetId});
  if(kind==='subject')return buildSubjectCascadeMutations({...a,subjectId:targetId});
  if(kind==='role')return buildMemberCascadeMutations({...a,uid:targetId,actorUid});
  if(kind==='staff')return buildStaffDepartureMutations({...a,staffId:targetId,actorUid});
  return buildExamCascadeMutations({...a,term:targetId});
 };
 // Reject cancellation or unsupported dependencies before any transaction.
 candidate(expected);
 const result=await api.runTransaction(db,async tx=>{
  const [school,member,...snapshots]=await Promise.all([tx.get(ref(root)),tx.get(ref(root+'/members/'+actorUid)),...expected.map(r=>tx.get(ref(r.path)))]);
  const s=school.data(),m=member.data();
  if(!exists(school)||s?.id!==schoolId||s.active!==true||!exists(member)||m?.schoolId!==schoolId||m.uid!==actorUid||m.role!=='school_admin'||m.active!==true)throw Error('Verified fixture School Admin required');
  const records=snapshots.map((snap,i)=>{
   if(!exists(snap)||snap.ref?.path!==expected[i].path||!sameFirestoreRecord(snap.data(),expected[i].data))throw Error('Stale deletion inventory');
   return {path:expected[i].path,data:snap.data()};
  });
  const batch=candidate(records);
  const paths=new Set();
  for(const change of batch.mutations){
   if(!seen.has(change.path)||paths.has(change.path)||!['delete','replace'].includes(change.operation)||change.operation==='replace'&&change.data?.schoolId!==schoolId)throw Error('Unverified fixture mutation');
   paths.add(change.path);
  }
  for(const change of batch.mutations){
   if(change.operation==='delete')tx.delete(ref(change.path));else tx.set(ref(change.path),change.data);
  }
  return batch.mutations;
 });
 // A post-commit read failure cannot imply rollback. Verify the complete
 // known fixture inventory, including every untouched record.
 let verified=false;
 try{
  const changes=new Map(result.map(r=>[r.path,r]));
  for(const r of expected){
   const snap=await api.getDoc(ref(r.path)),change=changes.get(r.path);
   if(change?.operation==='delete'){if(exists(snap))throw Error('Delete verification failed');}
   else if(!exists(snap)||!sameFirestoreRecord(snap.data(),change?.data??r.data))throw Error('Preservation verification failed');
  }
  verified=true;
 }catch{/* committed but post-commit verification unavailable */}
 return {fixtureOnly:true,committed:true,verified,deleted:result.filter(r=>r.operation==='delete').length,replaced:result.filter(r=>r.operation==='replace').length,inventoryComplete:false,productionAuthorized:false};
}
