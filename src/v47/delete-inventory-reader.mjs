// Trusted Admin SDK inventory reader for Delete review and execution. This
// module performs no writes. It traverses known school collections and nested
// paths, including missing parents that still own subcollections; the executor
// rechecks every inventoried collection query inside its write transaction.
import {createHash} from 'node:crypto';
import {validateSchoolId} from '../../v47/school-paths.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const flat=new Set(['members','dashboard_activity','students','staff','subjects','exams','classes','school_settings','teacher_assignments','subject_assignments','class_roster_manifests','class_mark_drafts','marks','component_marks','attendance','cdc_observations','cdc_serofero_indicators','certificates','primary_local_curricula','school_public_branding','school_gallery','user_roles','audit_logs','public_result_exams','public_result_lookup','public_results','mark_settings','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views']);
const nested=new Map([
 ['teacher_mark_drafts',['class_drafts']],
 ['class_mark_draft_reviews',['revisions']],
 ['subject_attendance',['subjects','days','students']],
 ['teacher_assessment_drafts',['classes','subjects','students','themes']],
 ['admin_assessment_drafts',['classes','subjects','students','themes']],
 ['marks_staging',['batches']]
]);
const stamp=s=>{
 const t=s?.updateTime;
 if(!t||!Number.isSafeInteger(t.seconds)||!Number.isInteger(t.nanoseconds)||t.nanoseconds<0||t.nanoseconds>=1000000000)throw Error('Missing verified document version');
 return t.seconds+':'+t.nanoseconds;
};
const samePath=(ref,path)=>ref?.path===path;
const isSegment=x=>typeof x==='string'&&x.length>0&&x.length<=1500&&!x.includes('/')&&x!=='.'&&x!=='..';
const freshAdmin=async({auth,firestore,schoolId,idToken,uid})=>{
 const decoded=await auth.verifyIdToken(idToken,true);
 if(!id(decoded?.uid)||decoded.firebase?.sign_in_provider==='anonymous'||uid&&decoded.uid!==uid)throw Error('Authenticated School Admin required');
 const schoolPath='schools/'+schoolId,memberPath=schoolPath+'/members/'+decoded.uid;
 const [school,member]=await Promise.all([firestore.doc(schoolPath).get(),firestore.doc(memberPath).get()]);
 const s=school.data(),m=member.data();
 if(!school.exists||!member.exists||s?.id!==schoolId||s.active!==true||m?.schoolId!==schoolId||m.uid!==decoded.uid||m.role!=='school_admin'||m.active!==true)throw Error('Active School Admin required');
 return {uid:decoded.uid,schoolVersion:stamp(school),memberVersion:stamp(member)};
};
export async function readDeleteInventory({auth,firestore,schoolId,idToken,maxDocuments=2000,assertCurrent=()=>{}}){
 validateSchoolId(schoolId);
 if(typeof auth?.verifyIdToken!=='function'||typeof firestore?.doc!=='function'||typeof idToken!=='string'||!idToken||!Number.isSafeInteger(maxDocuments)||maxDocuments<1||maxDocuments>10000)throw Error('Invalid trusted inventory request');
 if(typeof assertCurrent!=='function')throw Error('Invalid inventory cancellation guard');
 assertCurrent();const initial=await freshAdmin({auth,firestore,schoolId,idToken});assertCurrent();
 const root='schools/'+schoolId,records=[],versions=[],blockers=[],visited=new Set(),collections=new Set(),collectionPaths=new Set([...flat,...nested.keys()].map(name=>root+'/'+name));
 let documentVisits=0,collectionVisits=0;
 const check=()=>{assertCurrent();if(documentVisits>maxDocuments||collectionVisits>maxDocuments*3)throw Error('Inventory exceeds read budget; nothing may be deleted')};
 const collectionAllowed=(path,parent)=>{
  const name=path.split('/').at(-1);
  if(parent===root)return flat.has(name)||nested.has(name);
  const p=parent.slice(root.length+1).split('/'),levels=nested.get(p[0]);
  return !!levels&&p.length%2===0&&levels[p.length/2-1]===name;
 };
 const walk=async(ref)=>{
  if(!ref||typeof ref.listCollections!=='function')throw Error('Trusted nested collection reader required');
  if(ref.path!==root){
   const relative=ref.path.slice(root.length+1).split('/');
   if(relative.length%2!==0)throw Error('Invalid nested document path');
   const levels=nested.get(relative[0]),depth=relative.length/2-1,next=levels?.[depth];
   if(next)collectionPaths.add(ref.path+'/'+next);
  }
  check();const children=await ref.listCollections();check();
  if(!Array.isArray(children))throw Error('Invalid collection inventory');
  for(const c of children){
   collectionVisits++;check();
   const name=c.id,path=ref.path+'/'+name;
   if(!isSegment(name)||!samePath(c,path)||collections.has(path))throw Error('Invalid or duplicate collection scope');
   collections.add(path);
   // Finance is intentionally excluded from academic Delete. Its existence
   // blocks complete account/staff deletion until a separate review.
   if(ref.path===root&&name.startsWith('accounting_')){
    continue; // Finance history is intentionally preserved byte-for-byte; never part of academic Delete.
   }
   collectionPaths.add(path);
   if(!collectionAllowed(path,ref.path)){
    blockers.push({type:'unreviewed_collection',collection:name});continue;
   }
   if(typeof c.listDocuments!=='function')throw Error('Missing ancestor-safe document listing');
   const refs=await c.listDocuments();check();
   if(!Array.isArray(refs)||refs.length>maxDocuments-documentVisits)throw Error('Inventory exceeds read budget; nothing may be deleted');
   for(const d of refs){
    documentVisits++;check();
    const expected=path+'/'+d.id;
    if(!isSegment(d.id)||!samePath(d,expected)||visited.has(expected))throw Error('Invalid or duplicate document scope');
    visited.add(expected);
    const snap=await d.get();check();
    if(snap.ref?.path!==expected)throw Error('Document scope changed');
    if(snap.exists){
     const data=snap.data();
     if(!data||data.schoolId!==schoolId)blockers.push({type:'unverified_school_identity',collection:name});
     else {records.push({path:expected,data});versions.push([expected,stamp(snap)]);}
    }else versions.push([expected,'missing-parent']);
    // A missing parent can still own subcollections; never stop at it.
    await walk(d);
   }
  }
 };
 const rootRef=firestore.doc(root);
 if(!samePath(rootRef,root))throw Error('School scope mismatch');
 await walk(rootRef);
 assertCurrent();const current=await freshAdmin({auth,firestore,schoolId,idToken,uid:initial.uid});assertCurrent();
 if(initial.schoolVersion!==current.schoolVersion||initial.memberVersion!==current.memberVersion)throw Error('School or Admin changed during inventory');
 const schoolSnapshot=await rootRef.get();
 if(!schoolSnapshot.exists||stamp(schoolSnapshot)!==current.schoolVersion)throw Error('School changed during inventory');
 const stableSchool={...schoolSnapshot.data()};delete stableSchool.academicWriteFrozen;delete stableSchool.deleteOperationLock;
 const schoolFingerprint=createHash('sha256').update(JSON.stringify(stableSchool)).digest('hex');
 const canonical=JSON.stringify([schoolId,current.uid,current.memberVersion,schoolFingerprint,[...collectionPaths].sort(),versions.sort((a,b)=>a[0].localeCompare(b[0]))]);
 return {schoolId,actorUid:current.uid,records,recordVersions:versions,schoolVersion:current.schoolVersion,memberVersion:current.memberVersion,blockers,documentVisits,collectionVisits,
  inventoryFingerprint:createHash('sha256').update(canonical).digest('hex'),schoolFingerprint,collectionPaths:[...collectionPaths].sort(),
  inventoryComplete:false,writeAuthorized:false,requiresWriteFreeze:true,globalAuthDeletionAuthorized:false};
}
