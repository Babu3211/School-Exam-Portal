// One-time owner-approved, create-only restoration of two read-only Viewer memberships.
// Identity digests identify the two accounts reviewed in the owner Console; no raw identifiers logged or committed.
// The source Auth SDK lacks permission: source email/UID matches were independently observed in the owner Console.
// Recheck actual source role, target Auth/email digest, no root/claims, and exact absent target paths before atomic create.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const repo='Babu3211/School-Exam-Portal',branch='refs/heads/smss-v47-multischool-work',sid='300160003';
const source='exam-portal-smss-95016',target='smss-exam-portal-v47';
const parent='a6d8af9d4bae11ceaddccb407e377c7b066a81ec';
const approved=['36a9b8f4ab3627f678c1f62bc5074657d6480cbf2e6db06d5c5efe155c453a13','71f54609eba6a0551b2abb759f412f99677757cd16b45f5a9bc2b2493dc5bda2'];
const hash=(uid,email)=>createHash('sha256').update(uid+'\0'+email,'utf8').digest('hex');
const fail=()=>{throw Error('Scope or identity guard')};
const roleOk=(id,d)=>/^[A-Za-z0-9_-]{6,128}$/.test(id)&&d?.uid===id&&d.active===true&&Array.isArray(d.roles)&&d.roles.length===2&&[...d.roles].sort().join(',')==='subject_teacher,viewer'&&(d.role===undefined||d.role==='viewer'||d.role==='subject_teacher');
function member(uid){return {uid,schoolId:sid,role:'viewer',active:true}}
function matches(a,b){return !!a&&Object.keys(a).length===4&&Object.entries(b).every(([k,v])=>a[k]===v)}
function plan(rows,users,expected){
 if(rows.length!==2||users.length!==2||new Set(rows.map(r=>r.id)).size!==2||new Set(users.map(u=>u.uid)).size!==2)fail();
 const result=[];
 for(const r of rows){
  if(!roleOk(r.id,r.data))fail();
  const u=users.find(u=>u.uid===r.id);
  if(!u||u.disabled||typeof u.email!=='string'||!u.email||Object.keys(u.customClaims??{}).length)fail();
  result.push({uid:r.id,digest:hash(r.id,u.email),data:member(r.id)});
 }
 if(result.map(r=>r.digest).sort().join(',')!==[...expected].sort().join(','))fail();
 return result;
}
if(process.argv[2]==='--self-test'){
 const rows=['demoAAA','demoBBB'].map(id=>({id,data:{uid:id,active:true,roles:['subject_teacher','viewer']}}));
 const users=rows.map(r=>({uid:r.id,email:r.id+'@example.test',disabled:false}));
 const hashes=users.map(u=>hash(u.uid,u.email));
 const p=plan(rows,users,hashes);assert.equal(p.length,2);assert(p.every(r=>matches(r.data,member(r.uid))));
 assert.throws(()=>plan(rows,[{...users[0],disabled:true},users[1]],hashes));
 assert.throws(()=>plan(rows,[{...users[0],customClaims:{admin:true}},users[1]],hashes));
 assert.throws(()=>plan(rows,[{...users[0],email:'wrong@example.test'},users[1]],hashes));
 assert.throws(()=>plan([{...rows[0],data:{...rows[0].data,roles:['viewer','school_admin']}},rows[1]],users,hashes));
 assert.throws(()=>plan(rows.slice(0,1),users,hashes));
 assert(!matches({...p[0].data,role:'teacher'},p[0].data));
 assert(!matches({...p[0].data,extra:true},p[0].data));
 console.log('PASS exact two-account identity, active role, claims, and Viewer-only shape guards');
 process.exit(0);
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
if(process.argv[2]!=='--apply-approved-two'||process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!==branch||process.env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-approved-viewer-activation-20261204.yml@'+branch||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.VIEWER_APPROVAL!=='ACTIVATE EXACT TWO VIEWERS 300160003'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||git('rev-parse','HEAD^')!==parent||git('rev-parse','HEAD')!==process.env.GITHUB_SHA)fail();
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
const apps=[];
let stage='credentials';
try{
 for(const [env,project] of [['SOURCE_KEY',source],['TARGET_KEY',target]]){
  const key=JSON.parse(process.env[env]??'null');delete process.env[env];
  if(key?.type!=='service_account'||key.project_id!==project)fail();
  apps.push(initializeApp({projectId:project,credential:cert(key)},'exact-viewer-'+project));
 }
 const [a,b]=apps,sdb=getFirestore(a),tdb=getFirestore(b),school=tdb.doc('schools/'+sid),ta=getAuth(b);
 if(sdb.projectId!==source||tdb.projectId!==target)fail();
 stage='legacy school and role';
 const profiles=await sdb.collection('school_settings').select('iemisCode').limit(21).get();
 if(profiles.size>20||profiles.docs.filter(d=>String(d.data().iemisCode)===sid).length!==1)fail();
 const legacy=await sdb.collection('user_roles').where('roles','array-contains','viewer').select('uid','active','roles','role').limit(101).get();
 if(legacy.size>100)fail();
 const rows=legacy.docs.filter(d=>d.data().active===true).map(d=>({id:d.id,data:d.data()}));
 if(rows.length!==2||rows.some(r=>!roleOk(r.id,r.data)))fail();
 stage='target identity';
 const users=await Promise.all(rows.map(r=>ta.getUser(r.id)));
 const p=plan(rows,users,approved);
 const refs=p.map(r=>({data:r.data,member:school.collection('members').doc(r.uid),root:tdb.doc('v47_super_admins/'+r.uid)}));
 stage='target preflight';
 const reg=await school.get();
 if(!reg.exists||reg.data()?.id!==sid||reg.data()?.active!==true)fail();
 for(const r of refs){
  const [m,s]=await Promise.all([r.member.get(),r.root.get()]);
  if(m.exists||s.exists)fail();
 }
 // Last source role/target Auth checks; no source writes or account mutations.
 stage='fresh identity';
 const fresh=await Promise.all(rows.map(async r=>{const d=await sdb.collection('user_roles').doc(r.id).get();return {id:r.id,data:d.data()}}));
 plan(fresh,await Promise.all(rows.map(r=>ta.getUser(r.id))),approved);
 if(git('ls-remote','origin',branch).split(/\s+/)[0]!==process.env.GITHUB_SHA)fail();
 console.log('PRECONDITIONS VERIFIED: two approved target identities, active legacy effective Viewer roles, active school, absent target memberships and no root claims');
 stage='atomic create; outcome uncertain if failed; never retry';
 await tdb.runTransaction(async tx=>{
  const snaps=await tx.getAll(school,...refs.flatMap(r=>[r.member,r.root]));
  if(!snaps[0].exists||snaps[0].data()?.id!==sid||snaps[0].data()?.active!==true||snaps.slice(1).some(s=>s.exists))fail();
  for(const r of refs)tx.create(r.member,r.data);
 },{maxAttempts:1});
 stage='readback; never retry';
 const after=await tdb.getAll(...refs.flatMap(r=>[r.member,r.root]));
 if(after.length!==4||refs.some((r,i)=>!after[2*i].exists||!matches(after[2*i].data(),r.data)||after[2*i+1].exists))fail();
 console.log('VERIFIED APPROVED VIEWER ACTIVATION: '+JSON.stringify({schoolId:sid,created:2,verifiedActiveViewers:2,atomic:true,teacherAssignmentsWritten:0,authWrites:0,sourceWrites:0,otherDocumentWrites:0}));
}catch(e){console.error('VIEWER ACTIVATION STOPPED at '+stage+'; code '+String(e?.code??'guard').replace(/[^A-Za-z0-9_/-]/g,'').slice(0,60));process.exitCode=1}
finally{await Promise.all(apps.map(deleteApp))}
