// Read-only exact historical Viewer reconciliation. No account provisioning,
// role activation, student/marks access, passwords, hashes or private IDs logged.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const source='exam-portal-smss-95016',target='smss-exam-portal-v47',sid='300160003';
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
// V46 roleHas and Firestore isViewer explicitly give Viewer precedence
// over mixed teacher roles. Scalar-only or normalized-only aliases need review.
// Effective read-only mapping is not permission to create/activate memberships.
const recognized=new Set(['viewer','class_teacher','subject_teacher','exam_officer','accountant']);
function effectiveViewerInfo(id,d){
 const roles=Array.isArray(d?.roles)?d.roles:[];
 const safeRoles=roles.map(r=>recognized.has(r)?r:'other');
 return {valid:uidOk(id)&&d.uid===id,active:d.active===true,
  literalViewer:roles.includes('viewer'),roleSignature:[...new Set(safeRoles)].sort().join('+')||'noArrayRole',
  scalarViewer:d?.role==='viewer'};
}
function roleInfo(id,d){
 const array=Array.isArray(d?.roles)?d.roles:[],scalar=d?.role;
 if(!array.includes('viewer')&&scalar!=='viewer')return null;
 const exact=array.length===1&&array[0]==='viewer'&&(scalar===undefined||scalar==='viewer');
 return {valid:uidOk(id)&&d.uid===id,exact,active:d.active===true,shape:exact?'viewerOnly':array.includes('viewer')?'mixedOrAmbiguous':'legacyScalarOnly'};
}
function classify({info,oldAuth,newAuth,emailCollision,root,member,memberExists}){
 if(!info.valid)return 'roleIdentityInvalid';
 if(!info.exact)return 'unsupportedOrMixedViewerRole';
 if(!info.active)return 'sourceRoleNotActive';
 if(!oldAuth)return 'sourceAuthMissing';
 if(oldAuth.disabled)return 'sourceAuthDisabled';
 if(typeof oldAuth.email!=='string'||!oldAuth.email)return 'sourceEmailMissing';
 if(root)return 'targetSuperAdminHeld';
 if(!newAuth)return emailCollision?'targetEmailCollision':'targetAuthMissing';
 if(newAuth.email!==oldAuth.email)return 'targetAuthIdentityMismatch';
 if(newAuth.disabled)return 'targetAuthDisabled';
 if(!memberExists)return 'matchingAuthMissingViewerMembership';
 if(member.schoolId!==sid||member.uid!==oldAuth.uid||typeof member.active!=='boolean')return 'targetMembershipInvalid';
 if(member.role!=='viewer')return 'targetDifferentRole';
 return member.active?'matchingActiveViewer':'matchingInactiveViewer';
}
// Independent lookups: a denied legacy Auth read must not hide a verified target result.
function targetIdentityStatus({info,lookup,root,member,memberExists}){
 if(!info.valid)return 'invalidSourceRoleIdentity';
 if(root)return 'targetSuperAdminHeld';
 if(lookup.status!=='fulfilled')return 'targetAuthLookupBlocked';
 const auth=lookup.value;
 if(!auth)return 'targetAuthMissing';
 if(auth.disabled)return 'targetAuthDisabled';
 if(!memberExists)return 'targetAuthEnabledMissingMembership';
 if(member.uid!==auth.uid||member.schoolId!==sid||typeof member.active!=='boolean')return 'targetMembershipInvalid';
 if(member.role!=='viewer')return 'targetDifferentRole';
 return member.active?'targetActiveViewer':'targetInactiveViewer';
}
function selfTest(){
 const oldAuth={uid:'demo',email:'demo@example.test',disabled:false},info=roleInfo('demo',{uid:'demo',roles:['viewer'],active:true}),base={info,oldAuth,newAuth:oldAuth,memberExists:false,root:false,emailCollision:false};
 assert.equal(classify(base),'matchingAuthMissingViewerMembership');
 assert.equal(classify({...base,newAuth:null}),'targetAuthMissing');
 assert.equal(classify({...base,newAuth:null,emailCollision:true}),'targetEmailCollision');
 assert.equal(classify({...base,info:roleInfo('demo',{uid:'demo',roles:['viewer','subject_teacher'],active:true})}),'unsupportedOrMixedViewerRole');
 assert.equal(classify({...base,root:true}),'targetSuperAdminHeld');
 assert.equal(classify({...base,memberExists:true,member:{uid:'demo',schoolId:sid,role:'teacher',active:false}}),'targetDifferentRole');
 assert.equal(classify({...base,memberExists:true,member:{uid:'demo',schoolId:sid,role:'viewer',active:true}}),'matchingActiveViewer');
 assert.deepEqual(effectiveViewerInfo('demo',{uid:'demo',roles:['viewer','subject_teacher'],active:true}),{valid:true,active:true,literalViewer:true,roleSignature:'subject_teacher+viewer',scalarViewer:false});
 assert.equal(effectiveViewerInfo('demo',{uid:'demo',role:'viewer',active:true}).literalViewer,false);
 assert.equal(effectiveViewerInfo('demo',{uid:'demo',roles:['privateUnknownValue','viewer'],active:true}).roleSignature,'other+viewer');
 assert.equal(targetIdentityStatus({info,lookup:{status:'fulfilled',value:null},root:false,memberExists:false}),'targetAuthMissing');
 assert.equal(targetIdentityStatus({info,lookup:{status:'fulfilled',value:oldAuth},root:false,memberExists:false}),'targetAuthEnabledMissingMembership');
 assert.equal(targetIdentityStatus({info,lookup:{status:'rejected'},root:false,memberExists:false}),'targetAuthLookupBlocked');
 assert.equal(targetIdentityStatus({info,lookup:{status:'fulfilled',value:oldAuth},root:true,memberExists:false}),'targetSuperAdminHeld');
 console.log('PASS exact Viewer classification and legacy Viewer precedence; no Firebase access');
}
async function main(){
 if(process.argv[2]==='--self-test'){selfTest();return}
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact read-only V47 audit context required');
 const key1=JSON.parse(process.env.V46_READ_CREDENTIAL??'null'),key2=JSON.parse(process.env.V47_READ_CREDENTIAL??'null');
 delete process.env.V46_READ_CREDENTIAL;delete process.env.V47_READ_CREDENTIAL;
 if(key1?.type!=='service_account'||key1.project_id!==source||key2?.type!=='service_account'||key2.project_id!==target)throw Error('Dedicated project keys required');
 const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
 const {getFirestore}=requireAdmin('firebase-admin/firestore'),{getAuth}=requireAdmin('firebase-admin/auth');
 const a=initializeApp({projectId:source,credential:cert(key1)},'source-viewer-read-only');
 const b=initializeApp({projectId:target,credential:cert(key2)},'target-viewer-read-only');
 try{
  const s=getFirestore(a),t=getFirestore(b),sa=getAuth(a),ta=getAuth(b);
  if(s.projectId!==source||t.projectId!==target)throw Error('Wrong project');
  const school=t.doc('schools/'+sid),[reg,roles,members,roots]=await Promise.all([school.get(),s.collection('user_roles').select('uid','roles','role','active').limit(101).get(),school.collection('members').select('uid','schoolId','role','active').limit(101).get(),t.collection('v47_super_admins').select('active').limit(21).get()]);
  if(reg.data()?.id!==sid||reg.data()?.active!==true||roles.size>100||members.size>100||roots.size>20)throw Error('Scope/inventory cap');
  const targetMembers=new Map(members.docs.map(x=>[x.id,x.data()])),rootIds=new Set(roots.docs.map(x=>x.id));
  const targetViewer={active:0,inactive:0};
  for(const m of members.docs){const d=m.data();if(d.uid!==m.id||d.schoolId!==sid||typeof d.active!=='boolean'||!['viewer','teacher','school_admin'].includes(d.role))throw Error('Malformed target membership');if(d.role==='viewer')targetViewer[d.active?'active':'inactive']++}
  const out={sourceRoleDocs:roles.size,sourceViewerRoleDocs:0,sourceViewerOnlyActive:0,sourceViewerOnlyInactive:0,sourceMixedOrLegacyViewer:0,targetViewer,classification:{},roleSignatures:{},sourceEffectiveViewer:{active:0,inactive:0,scalarOnly:0},identityReview:{},targetActiveEffectiveViewerReview:{},sourceAuthLookupBlocked:0,targetAuthLookupBlocked:0,authInspectionComplete:true,writeAuthorized:false};
  const user=async(auth,uid)=>{try{return await auth.getUser(uid)}catch(e){if(e.code==='auth/user-not-found')return null;throw e}};
  for(const d of roles.docs){
   const info=roleInfo(d.id,d.data());if(!info)continue;
   out.sourceViewerRoleDocs++;
   const effective=effectiveViewerInfo(d.id,d.data());
   const signature=effective.roleSignature;
   out.roleSignatures[signature]=(out.roleSignatures[signature]??0)+1;
   out.sourceEffectiveViewer[effective.literalViewer?(effective.active?'active':'inactive'):'scalarOnly']++;
   if(info.exact)out[info.active?'sourceViewerOnlyActive':'sourceViewerOnlyInactive']++;else out.sourceMixedOrLegacyViewer++;
   let oldAuth=null,newAuth=null,emailCollision=false;
   if(info.valid){
    const [legacy,targetLookup]=await Promise.allSettled([user(sa,d.id),user(ta,d.id)]);
    if(effective.active&&effective.literalViewer){
     const targetState=targetIdentityStatus({info,lookup:targetLookup,root:rootIds.has(d.id),member:targetMembers.get(d.id),memberExists:targetMembers.has(d.id)});
     out.targetActiveEffectiveViewerReview[targetState]=(out.targetActiveEffectiveViewerReview[targetState]??0)+1;
    }
    if(legacy.status!=='fulfilled')out.sourceAuthLookupBlocked++;
    if(targetLookup.status!=='fulfilled')out.targetAuthLookupBlocked++;
    if(legacy.status!=='fulfilled'||targetLookup.status!=='fulfilled'){
     out.authInspectionComplete=false;out.classification.authLookupBlocked=(out.classification.authLookupBlocked??0)+1;continue;
    }
    oldAuth=legacy.value;newAuth=targetLookup.value;
    try{
     if(oldAuth?.email&&!newAuth){try{const found=await ta.getUserByEmail(oldAuth.email);emailCollision=found.uid!==d.id}catch(e){if(e.code!=='auth/user-not-found')throw e}}
    }catch{out.authInspectionComplete=false;out.classification.authLookupBlocked=(out.classification.authLookupBlocked??0)+1;continue}
   }
   const state=classify({info,oldAuth,newAuth,emailCollision,root:rootIds.has(d.id),member:targetMembers.get(d.id),memberExists:targetMembers.has(d.id)});
   const identityState=classify({info:{...info,exact:true,active:true},oldAuth,newAuth,emailCollision,root:rootIds.has(d.id),member:targetMembers.get(d.id),memberExists:targetMembers.has(d.id)});
   out.identityReview[identityState]=(out.identityReview[identityState]??0)+1;
   out.classification[state]=(out.classification[state]??0)+1;
  }
  console.log('VIEWER MIGRATION RECONCILIATION: '+JSON.stringify(out));
  console.log('ZERO FIRESTORE OR AUTH WRITES; no private identifiers exported; no privilege activation authorized');
  if(!out.authInspectionComplete)process.exitCode=1;
 }finally{await Promise.all([deleteApp(a),deleteApp(b)])}
}
main().catch(e=>{console.error('VIEWER AUDIT STOPPED: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_/-]/g,'').slice(0,60));process.exitCode=1});
