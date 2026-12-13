// Actual Admin SDK execution REHEARSAL, restricted to local emulator fixtures.
// No production switch, HTTP route, Auth deletion or live authorization.
import {createHash} from 'node:crypto';
import {readDeleteInventory} from './delete-inventory-reader.mjs';
import {buildStudentCascadeMutations} from './student-cascade-mutations.mjs';
import {buildSubjectCascadeMutations,buildMemberCascadeMutations} from './subject-member-cascade-mutations.mjs';
import {buildStaffDepartureMutations} from './staff-departure-mutations.mjs';
import {sameFirestoreRecord} from '../../v47/firestore-record-equality.mjs';
const projectId='smss-v47-emulator-tests',fixtureSchool='44331122';
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const collections={student:'students',subject:'subjects',staff:'staff',role:'members'};
const confirms={student:'DELETE ',subject:'DELETE SUBJECT ',staff:'DELETE STAFF ',role:'DELETE ROLE '};
const guard=({firestore,schoolId,kind,targetId})=>{
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187'||process.env.GCLOUD_PROJECT!==projectId||firestore?.projectId!==projectId||schoolId!==fixtureSchool)throw Error('Local Admin SDK deletion rehearsal only');
 if(!Object.hasOwn(collections,kind)||!valid(targetId))throw Error('Invalid rehearsal scope');
};
async function scan(args){
 guard(args);
 const {firestore,schoolId,kind,targetId,auth,idToken}=args,root='schools/'+schoolId;
 const school=await firestore.doc(root).get();
 if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.academicWriteFrozen!==true)throw Error('Frozen fixture school required');
 const inv=await readDeleteInventory({firestore,schoolId,auth,idToken,maxDocuments:400});
 if(inv.blockers.length)throw Error('Unreviewed inventory blockers');
 const path=root+'/'+collections[kind]+'/'+targetId;
 const target=inv.records.find(r=>r.path===path);
 if(!target)throw Error('Verified rehearsal target missing');
 const next=await firestore.doc(root).get();
 if(!next.exists||!sameFirestoreRecord(next.data(),school.data())||!next.updateTime.isEqual(school.updateTime))throw Error('Stale school fence');
 const confirmation=confirms[kind]+schoolId+'/'+targetId;
 const build=records=>{
  const common={schoolId,records,confirmation,classId:target.data.class,actorUid:inv.actorUid};
  if(kind==='student')return buildStudentCascadeMutations({...common,studentId:targetId});
  if(kind==='subject')return buildSubjectCascadeMutations({...common,subjectId:targetId});
  if(kind==='staff')return buildStaffDepartureMutations({...common,staffId:targetId});
  return buildMemberCascadeMutations({...common,uid:targetId});
 };
 const candidate=build(inv.records);
 const digest=createHash('sha256').update(JSON.stringify([inv.inventoryFingerprint,kind,targetId,inv.actorUid])).digest('hex');
 return {inv,school,confirmation,build,candidate,digest};
}
export async function reviewAdminSdkDeleteRehearsal(args){
 const p=await scan(args);
 return {fixtureOnly:true,digest:p.digest,deleteCount:p.candidate.mutations.filter(m=>m.operation==='delete').length,replaceCount:p.candidate.mutations.filter(m=>m.operation==='replace').length,productionAuthorized:false};
}
export async function executeAdminSdkDeleteRehearsal(args){
 guard(args);
 if(args.confirmation!==confirms[args.kind]+args.schoolId+'/'+args.targetId)throw Error('Exact rehearsal confirmation required');
 const p=await scan(args);
 if(args.reviewDigest!==p.digest)throw Error('Stale rehearsal inventory');
 const {firestore,schoolId,auth,idToken}=args,root='schools/'+schoolId;
 const changes=await firestore.runTransaction(async tx=>{
  const current=await tx.get(firestore.doc(root));
  if(!current.exists||current.data()?.academicWriteFrozen!==true||!current.updateTime.isEqual(p.school.updateTime))throw Error('Stale school fence');
  const member=await tx.get(firestore.doc(root+'/members/'+p.inv.actorUid));
  const m=member.data();
  if(!member.exists||m?.schoolId!==schoolId||m.uid!==p.inv.actorUid||m.role!=='school_admin'||m.active!==true)throw Error('Admin authorization changed');
  const refs=p.inv.records.map(r=>firestore.doc(r.path));
  const snaps=await tx.getAll(...refs);
  if(snaps.length!==refs.length)throw Error('Incomplete transaction reads');
  const records=snaps.map((snap,i)=>{
   if(!snap.exists||snap.ref.path!==p.inv.records[i].path||!sameFirestoreRecord(snap.data(),p.inv.records[i].data))throw Error('Stale rehearsal record');
   return {path:snap.ref.path,data:snap.data()};
  });
  const batch=p.build(records),seen=new Set();
  for(const change of batch.mutations){
   if(seen.has(change.path)||!records.some(r=>r.path===change.path)||!['delete','replace'].includes(change.operation)||change.operation==='replace'&&change.data?.schoolId!==schoolId)throw Error('Invalid rehearsal mutation');
   seen.add(change.path);
  }
  for(const change of batch.mutations){
   const ref=firestore.doc(change.path);
   if(change.operation==='delete')tx.delete(ref);else tx.set(ref,change.data);
  }
  return batch.mutations;
 });
 // A failed readback is NOT rollback; report committed separately.
 let verified=false;
 try{
  const after=await readDeleteInventory({firestore,schoolId,auth,idToken,maxDocuments:400});
  const map=new Map(after.records.map(r=>[r.path,r.data])),delta=new Map(changes.map(r=>[r.path,r]));
  const expected=p.inv.records.filter(r=>delta.get(r.path)?.operation!=='delete');
  verified=after.blockers.length===0&&after.actorUid===p.inv.actorUid&&map.size===expected.length&&expected.every(r=>map.has(r.path)&&sameFirestoreRecord(map.get(r.path),delta.get(r.path)?.data??r.data));
 }catch{/* committed, but verification unavailable */}
 return {fixtureOnly:true,committed:true,verified,deleteCount:changes.filter(r=>r.operation==='delete').length,replaceCount:changes.filter(r=>r.operation==='replace').length,productionAuthorized:false};
}
