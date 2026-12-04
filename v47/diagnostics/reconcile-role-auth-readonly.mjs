// Aggregate-only source/target role and Auth identity reconciliation.
// No account imports, role activation, claims changes, or Firestore writes.
// Do not expose identity values, credentials, or raw provider errors.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const schoolId='300160003',source='exam-portal-smss-95016',target='smss-exam-portal-v47';
function reconcile({roles,members,sourceUsers,targetUsers,superIds}){
 const index=rows=>new Map(rows.map(r=>[r.id,r.data]));
 const m=index(members),s=new Map(sourceUsers.map(u=>[u.uid,u])),t=new Map(targetUsers.map(u=>[u.uid,u])),emailIndex=new Map(targetUsers.filter(u=>u.email).map(u=>[u.email.toLowerCase(),u.uid]));
 if(s.size!==sourceUsers.length||t.size!==targetUsers.length||m.size!==members.length||emailIndex.size!==targetUsers.filter(u=>u.email).length)throw Error('Ambiguous inventory');
 const counts={teacher:{},viewer:{},heldUnsupportedRole:0,invalidRoleIdentity:0};
 const candidates=[];
 for(const {id,data:r} of roles){
  if(r.uid!==id){counts.invalidRoleIdentity++;continue}
  if(r.active!==true)continue;
  const types=new Set(Array.isArray(r.roles)?r.roles:[]);
  const role=types.size===1&&types.has('viewer')?'viewer':types.size>0&&[...types].every(x=>['class_teacher','subject_teacher'].includes(x))?'teacher':null;
  if(!role){counts.heldUnsupportedRole++;continue}
  const a=s.get(id),b=t.get(id),prior=m.get(id);
  let state;
  if(prior&&(prior.uid!==id||prior.schoolId!==schoolId||prior.role!==role||typeof prior.active!=='boolean'))state='membershipConflict';
  else if(prior?.active)state='alreadyActive';
  else if(superIds.has(id)||a?.email&&superIds.has(emailIndex.get(a.email.toLowerCase())))state='heldSuperAdmin';
  else if(!a)state='missingSourceAuth';
  else if(a.disabled)state='disabledSourceAuth';
  else if(!b)state=a.email&&emailIndex.has(a.email.toLowerCase())?'emailCollision':'missingTargetAuth';
  else if(b.disabled)state='disabledTargetAuth';
  else if(typeof a.email!=='string'||!a.email||b.email!==a.email||emailIndex.get(a.email.toLowerCase())!==id)state='identityConflict';
  else if(Object.keys(a.customClaims??{}).length||Object.keys(b.customClaims??{}).length)state='heldCustomClaims';
  else if(role==='teacher')state='heldTeacherDutyReview';
  else{
   state=prior?'eligibleInactiveViewer':'eligibleMissingViewer';
   candidates.push({id,role,prior:prior??null,email:a.email});
  }
  counts[role][state]=(counts[role][state]??0)+1;
 }
 const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
 const digest=createHash('sha256').update(JSON.stringify(stable(candidates.sort((a,b)=>a.id.localeCompare(b.id))))).digest('hex');
 return {counts,reviewedViewerCandidates:candidates.length,viewerPlanDigest:digest,writeAuthorized:false};
}
if(process.argv[2]==='--self-test'){
 const id='viewer1',role={id,data:{uid:id,roles:['viewer'],active:true}},u={uid:id,email:'viewer@example.test',disabled:false};
 const base={roles:[role],members:[],sourceUsers:[u],targetUsers:[u],superIds:new Set()};
 assert.equal(reconcile(base).counts.viewer.eligibleMissingViewer,1);
 assert.equal(reconcile({...base,members:[{id,data:{uid:id,schoolId,role:'viewer',active:false}}]}).counts.viewer.eligibleInactiveViewer,1);
 assert.equal(reconcile({...base,superIds:new Set([id])}).counts.viewer.heldSuperAdmin,1);
 assert.equal(reconcile({...base,targetUsers:[{...u,email:'other@example.test'}]}).counts.viewer.identityConflict,1);
 assert.equal(reconcile({...base,targetUsers:[]}).counts.viewer.missingTargetAuth,1);
 assert.equal(reconcile({...base,roles:[{id,data:{...role.data,roles:['viewer','subject_teacher']}}]}).counts.heldUnsupportedRole,1);
 assert.equal(reconcile({...base,roles:[{id,data:{...role.data,roles:['subject_teacher']}}]}).counts.teacher.heldTeacherDutyReview,1);
 assert.equal(reconcile(base).writeAuthorized,false);
 console.log('PASS exact identity, Viewer-only plan, teacher duty hold, privilege and collision checks');
}else{
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Execution scope');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
 const apps=[];
 try{
  for(const [key,project] of [['SOURCE_KEY',source],['TARGET_KEY',target]]){
   const raw=JSON.parse(process.env[key]??'null');delete process.env[key];
   if(raw?.project_id!==project||raw.type!=='service_account')throw Error('Project guard');
   apps.push(initializeApp({projectId:project,credential:cert(raw)},'role-audit-'+project));
  }
  const [sa,ta]=apps,sdb=getFirestore(sa),tdb=getFirestore(ta),school=tdb.collection('schools').doc(schoolId);
  const [profile,registry]=await Promise.all([sdb.collection('school_settings').limit(21).get(),school.get()]);
  if(profile.size>20||profile.docs.filter(d=>String(d.data().iemisCode)===schoolId).length!==1||registry.data()?.id!==schoolId||registry.data()?.active!==true)throw Error('School scope');
  const rows=async ref=>{const snap=await ref.limit(101).get();if(snap.size>100)throw Error('Inventory cap');return snap.docs.map(d=>({id:d.id,data:d.data()}))};
  const [roles,members,supers]=await Promise.all([rows(sdb.collection('user_roles')),rows(school.collection('members')),rows(tdb.collection('v47_super_admins'))]);
  // Bounded inventories are required for detection of same-email different-UID collisions.
  const [su,tu]=await Promise.all([getAuth(sa).listUsers(100),getAuth(ta).listUsers(100)]);
  if(su.pageToken||tu.pageToken)throw Error('Auth inventory cap');
  const result=reconcile({roles,members,sourceUsers:su.users,targetUsers:tu.users,superIds:new Set(supers.map(x=>x.id))});
  console.log('ROLE AUTH RECONCILIATION: '+JSON.stringify(result));
  console.log('READ ONLY: no account imports, membership writes, assignment changes, password checks or privilege grants');
 }catch(e){console.error('Role Auth audit blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
 finally{await Promise.all(apps.map(deleteApp))}
}
