// End-to-end test of cloud-shell-v46-to-v47-migrate.mjs against an in-memory
// fake of the Firestore, Identity Toolkit and Rules REST APIs. Synthetic data only.
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {run,makeClient,buildPlan,enc,dec,seal,open,canonicalClass,transferStatus,sameFields,SOURCE,TARGET,SID,root} from './cloud-shell-v46-to-v47-migrate.mjs';

const F=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
function fakeCloud(){
 const projects={};
 for(const p of [SOURCE,TARGET])projects[p]={docs:new Map(),users:[],config:{signIn:{email:{enabled:true}}}};
 let clock=Date.parse('2026-12-21T00:00:00Z');
 const stamp=()=>new Date(clock+=1000).toISOString();
 const put=(p,name,fields)=>{const old=projects[p].docs.get(name),t=stamp();projects[p].docs.set(name,{name,fields,createTime:old?.createTime??t,updateTime:t})};
 const requests=[];
 const json=(status,body)=>({status,json:async()=>body});
 async function fetchImpl(url,{method,headers,body}){
  const u=new URL(url),path=decodeURIComponent(u.pathname),b=body?JSON.parse(body):undefined;
  const project=headers['x-goog-user-project'];
  requests.push({project,method,path});
  assert.ok(path.includes(project),'project header must match URL');
  const P=projects[project];
  if(u.host==='identitytoolkit.googleapis.com'){
   if(path.endsWith('/accounts:batchGet'))return json(200,{users:structuredClone(P.users)});
   if(path.endsWith('/config'))return json(200,P.config);
   if(path.endsWith('/accounts:batchCreate')){
    assert.equal(b.allowOverwrite,false);assert.equal(b.hashAlgorithm,'SCRYPT');
    const errors=[];
    b.users.forEach((x,i)=>{if(P.users.some(y=>y.localId===x.localId||y.email===x.email))errors.push({index:i,message:'exists'});else P.users.push({...x})});
    return json(200,errors.length?{error:errors}:{});
   }
  }
  if(u.host==='firebaserules.googleapis.com'){
   if(path.endsWith('/releases/cloud.firestore'))return json(200,{rulesetName:'projects/'+project+'/rulesets/abc'});
   return json(200,{source:{files:[{content:'rules'}]}});
  }
  const rest=path.replace(/^\/v1\//,'');
  if(rest.endsWith(':listCollectionIds')){
   const parent=rest.slice(0,-':listCollectionIds'.length),ids=new Set();
   for(const n of P.docs.keys())if(n.startsWith(parent+'/')){const r=n.slice(parent.length+1).split('/');if(r.length>=2)ids.add(r[0])}
   return json(200,{collectionIds:[...ids]});
  }
  if(rest.endsWith(':batchGet')){
   return json(200,b.documents.map(n=>P.docs.has(n)?{found:structuredClone(P.docs.get(n))}:{missing:n}));
  }
  if(rest.endsWith(':commit')){
   assert.equal(project,TARGET,'never commit to V46');
   const next=new Map(P.docs);
   for(const w of b.writes){
    const n=w.update.name,cur=next.get(n);
    if(w.currentDocument?.exists===false&&cur)return json(409,{error:{status:'ALREADY_EXISTS'}});
    if(w.currentDocument?.updateTime&&cur?.updateTime!==w.currentDocument.updateTime)return json(400,{error:{status:'FAILED_PRECONDITION'}});
    const t=stamp(),fields=w.updateMask?{...(cur?.fields??{}),...w.update.fields}:w.update.fields;
    next.set(n,{name:n,fields:structuredClone(fields),createTime:cur?.createTime??t,updateTime:t});
   }
   P.docs=next;return json(200,{writeResults:b.writes.map(()=>({}))});
  }
  if(method==='GET'){
   const docs=[...P.docs.values()].filter(d=>d.name.startsWith(rest+'/')&&!d.name.slice(rest.length+1).includes('/'));
   const masked=u.searchParams.get('mask.fieldPaths');
   return json(200,{documents:docs.map(d=>masked?{name:d.name,createTime:d.createTime,updateTime:d.updateTime}:structuredClone(d))});
  }
  return json(404,{error:{status:'NOT_FOUND'}});
 }
 return {projects,put,requests,fetchImpl};
}
const b64=s=>Buffer.from(s).toString('base64url');
function seed(cloud,{extraClass9=0}={}){
 const s=(c,id,o)=>cloud.put(SOURCE,root(SOURCE)+'/'+c+'/'+id,F(o));
 const t=(path,o)=>cloud.put(TARGET,root(TARGET)+'/'+path,F(o));
 s('school_settings','main',{iemisCode:SID,schoolName:'Test Secondary School',schoolNameNe:'परीक्षण माध्यमिक विद्यालय',address:'Somewhere'});
 s('students','st1',{studentName:'विद्यार्थी एक',class:'कक्षा १',studentIemisNo:'00123',rollNo:1});
 s('students','st2',{studentName:'Student Two',class:'Class 1',gender:'Female'});
 s('students','st3',{studentName:'Student Three',class:'9',optionalSubject1:'Opt. Math'});
 s('students','st4',{studentName:'Student Four',class:'9',isTransferred:'Yes'});
 s('students','st5',{studentName:'Small Child',class:'ECD'});
 for(let i=0;i<extraClass9;i++)s('students','x'+i,{studentName:'Extra '+i,class:'9'});
 s('staff','sf1',{name:'',nameNepali:'शिक्षक'});
 s('staff','sf2',{name:'Teacher Two',phone:'98'});
 s('classes','c1',{className:'1',subject:'नेपाली',creditHour:5,active:true});
 s('classes','c9a',{className:'9',subject:'कम्प्युटर',creditHour:4,active:true});
 s('classes','c9b',{className:'Class 9',subject:'कम्प्युटर',creditHour:4,active:true});
 s('classes','c9c',{className:'9',subject:'English',creditHour:4,active:true});
 s('classes','old',{className:'9',subject:'पुरानो',creditHour:2,active:false});
 s('mark_settings','ms1',{classGroup:'1-3',subject:'नेपाली',components:[{name:'No. of Learning Achievement',fullMarks:10},{name:'Full Marks',fullMarks:40},{name:'Obtained Learning Achievement',fullMarks:40}],totalFullMarks:90});
 s('mark_settings','ms9',{classGroup:'9-10',subject:'कम्प्युटर',components:[{name:'Theory',fullMarks:50},{name:'Practical',fullMarks:50}],totalFullMarks:100});
 s('exams','e1',{className:'1',termKey:'first',academicYear:'2083',examName:'First Term'});
 s('exams','e9',{className:'9',termKey:'first',academicYear:'2083',examName:'First Term'});
 s('marks','m1',{className:'1',termKey:'first',academicYear:'2083',examId:'e1',studentId:'st1',subject:'नेपाली',assessmentType:'learning-achievement',scores:[{name:'Obtained Learning Achievement',obtained:30}]});
 s('marks','m9',{className:'9',termKey:'first',academicYear:'2083',examId:'e9',studentId:'st3',subject:'कम्प्युटर',assessmentType:'marks',scores:[{name:'Theory',obtained:40},{name:'Practical',obtained:45.5}]});
 s('marks','m9x',{className:'9',termKey:'first',academicYear:'2083',examId:'e9',studentId:'st3',subject:'English',assessmentType:'marks',scores:[{name:'Theory',obtained:40}]});
 s('marks','orphan',{className:'9',termKey:'first',academicYear:'2083',examId:'nope',studentId:'st3',subject:'English',assessmentType:'marks',scores:[{name:'Theory',obtained:1}]});
 s('attendance','a1',{className:'1',date:'2083-01-05',academicYear:'2083',attendanceType:'daily',students:[{studentId:'st1',status:'present'},{studentId:'st2',status:'leave'}],totalStudents:2,presentCount:1,absentCount:0,leaveCount:1});
 s('cdc_observations','o1',{className:'1',studentId:'st1',subject:'नेपाली',unit:'एकाइ',topic:'विषय',level:3,date:'2083-01-05',academicYear:'2083'});
 s('user_roles','tch1uid000',{uid:'tch1uid000',active:true,roles:['class_teacher','subject_teacher'],classTeacherClasses:[{className:'1',section:''}],subjectAssignments:[{className:'9',subject:'कम्प्युटर',section:''},{className:'9',subject:'English',section:'A'}]});
 s('user_roles','view1uid00',{uid:'view1uid00',active:true,roles:['viewer']});
 s('user_roles','K6uSLmqg0vWCtCuzwtxKzFpQMu62',{uid:'K6uSLmqg0vWCtCuzwtxKzFpQMu62',active:true,roles:['viewer']});
 s('user_roles','clash1uid0',{uid:'clash1uid0',active:true,roles:['subject_teacher'],subjectAssignments:[]});
 s('public_results','r1',{x:1});
 const pw=(id,email)=>({localId:id,email,passwordHash:b64('h'.repeat(32)),salt:b64('salt'),providerUserInfo:[{providerId:'password'}],emailVerified:true});
 cloud.projects[SOURCE].users=[pw('tch1uid000','t@example.test'),pw('view1uid00','v@example.test'),pw('K6uSLmqg0vWCtCuzwtxKzFpQMu62','admin@example.test'),pw('clash1uid0','schooladmin@example.test')];
 cloud.projects[SOURCE].config={signIn:{hashConfig:{algorithm:'SCRYPT',signerKey:b64('signer-key-bytes'),saltSeparator:'Bw==',rounds:8,memoryCost:14}}};
 t('schools/'+SID,{id:SID,name:'Test Secondary School',iemisCode:SID,active:true});
 t('schools/'+SID+'/members/adminuid01',{uid:'adminuid01',schoolId:SID,role:'school_admin',active:true});
 t('v47_super_admins/superuid01',{active:true});
 cloud.projects[TARGET].users=[{localId:'superuid01',email:'super@example.test'},{localId:'adminuid01',email:'schooladmin@example.test'}];
}
function harness(cloud,answer){
 const dir=mkdtempSync(join(tmpdir(),'smss-mig-')),logs=[];
 const call=makeClient({fetchImpl:cloud.fetchImpl,token:()=>'test-token'});
 const opts={call,ask:async()=>answer,askHidden:async()=>'correct horse battery staple',log:x=>logs.push(x),writeBackup:buf=>{const f=join(dir,'b'+Math.random()+'.enc');writeFileSync(f,buf,{mode:0o600});return f}};
 return {opts,logs};
}
const T=root(TARGET)+'/schools/'+SID;
export async function selfTest(){
 // unit checks
 for(const [v,c] of [['कक्षा ९','9'],['Class 10','10'],['lkg','LKG'],['Early Childhood Development','ECD'],['१२','12']])assert.equal(canonicalClass(v),c);
 for(const v of ['Class 13','1 A',null,true])assert.throws(()=>canonicalClass(v));
 assert.equal(transferStatus('होइन'),false);assert.equal(transferStatus('Yes'),true);assert.throws(()=>transferStatus('maybe'));
 assert.ok(sameFields({a:{doubleValue:4}},{a:{doubleValue:4.0}}));assert.ok(!sameFields({a:{doubleValue:4}},{a:{integerValue:'4'}}));
 assert.ok(sameFields({m:{mapValue:{}}},{m:{mapValue:{fields:{}}}}));
 const sealed=seal({x:'नेपाली'},'p'.repeat(16));assert.equal(JSON.parse(open(sealed,'p'.repeat(16))).x,'नेपाली');assert.throws(()=>open(sealed,'q'.repeat(16)));
 // Python cryptography compatibility with the existing backup tools, when available.
 try{
  const f=join(mkdtempSync(join(tmpdir(),'smss-py-')),'b.enc');writeFileSync(f,sealed);
  const out=execFileSync('python3',['-c',`import sys,json
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
raw=open(sys.argv[1],'rb').read();m=b"SMSS-MIGRATION-V1";n=len(m)
k=Scrypt(salt=raw[n:n+16],length=32,n=2**17,r=8,p=1).derive(b"pppppppppppppppp")
print(json.loads(AESGCM(k).decrypt(raw[n+16:n+28],raw[n+28:],raw[:n+28]))["x"])`,f],{encoding:'utf8'});
  assert.equal(out.trim(),'नेपाली');console.log('PASS backup file opens with the existing Python backup tools');
 }catch(e){if(e.code==='ERR_ASSERTION')throw e;console.log('SKIP python compatibility check (python3 cryptography unavailable)')}

 // 1) Dry run: zero target writes, V46 never written
 const cloud=fakeCloud();seed(cloud);
 const before=new Map(cloud.projects[TARGET].docs);
 let h=harness(cloud,'no');
 let r=await run(h.opts);
 assert.equal(r.written,false);assert.deepEqual([...cloud.projects[TARGET].docs.keys()],[...before.keys()]);
 assert.ok(h.logs.some(l=>l.includes('DRY-RUN ONLY. ZERO WRITES.')));
 const plan=r.plan;
 assert.equal(plan.summary.students.planned,5);
 assert.deepEqual(plan.byClass,{ECD:1,'1':2,'9':1});
 assert.equal(plan.summary.subjects.planned,3);
 assert.equal(plan.held['marks: exam not found or held'],1);
 assert.equal(plan.held['accounts: email/UID already used by another V47 account'],1);
 assert.equal(plan.held['assignments: section-specific subject'],1);
 assert.equal(plan.authImport.length,2);
 assert.ok(plan.notes['V46 collection not migrated: public_results (1)']);

 // 2) Real run
 h=harness(cloud,'MIGRATE-V47');r=await run(h.opts);
 assert.equal(r.written,true,h.logs.join('\n'));if(process.env.SMSS_SHOW_LOG)console.log(h.logs.join('\n'));
 assert.ok(h.logs.some(l=>l.startsWith('VERIFY: PASS')),h.logs.join('\n'));
 const docs=cloud.projects[TARGET].docs,get=p=>docs.get(T+'/'+p)?.fields,pl=f=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k,dec(v)]));
 assert.equal(dec(docs.get(T).fields.rosterManifestMode),'ready');
 assert.equal(dec(docs.get(T).fields.name),'Test Secondary School');
 const st1=pl(get('students/st1'));
 assert.deepEqual(st1,{name:'विद्यार्थी एक',class:'1',studentIemisId:'00123',rollNo:'1',schoolId:SID,active:true});
 assert.equal(dec(get('students/st4').active),false);
 const m1=pl(get('class_roster_manifests/1')),m9=pl(get('class_roster_manifests/9'));
 assert.deepEqual(m1.ids,['st1','st2']);assert.deepEqual(m9.ids,['st3']);assert.equal(m9.names.st3,'Student Three');
 assert.equal([...docs.keys()].filter(n=>n.startsWith(T+'/class_roster_manifests/')).length,15);
 assert.equal(pl(get('class_roster_manifests/12')).ids.length,0);
 assert.equal(pl(get('staff/sf1')).name,'शिक्षक');
 assert.equal(pl(get('school_settings/profile')).nameNepali,'परीक्षण माध्यमिक विद्यालय');
 const subjects=[...docs].filter(([n])=>n.startsWith(T+'/subjects/')).map(([n,d])=>({id:n.split('/').pop(),...pl(d.fields)}));
 const comp=subjects.find(s=>s.name==='कम्प्युटर');
 assert.equal(comp.creditHour,4);assert.equal(comp.theoryFullMarks,50);assert.deepEqual(comp.sourceClassRecordIds,['c9a','c9b']);
 assert.equal(docs.get(T+'/subjects/'+comp.id).fields.creditHour.doubleValue,4);
 const nep=subjects.find(s=>s.name==='नेपाली');
 const mark9=pl(get('marks/m9'));assert.equal(mark9.subjectId,comp.id);assert.equal(mark9.term,'1st');assert.equal(mark9.class,'9');assert.equal(mark9.scores[1].obtained,45.5);
 const set9=pl(get('mark_settings/9_'+comp.id+'_1st'));
 assert.deepEqual(set9.components,[{key:'component_1',name:'Theory',fullMarks:50},{key:'component_2',name:'Practical',fullMarks:50}]);
 const set1=pl(get('mark_settings/1_'+nep.id+'_1st'));
 assert.deepEqual(set1.components.map(c=>[c.key,c.fullMarks]),[['count',10],['obtained',40]]);
 assert.ok(get('mark_settings/ms9'),'legacy settings kept');
 assert.equal(pl(get('exams/e9')).term,'1st');
 assert.equal(get('marks/orphan'),undefined);
 assert.equal(pl(get('attendance/a1')).schoolId,SID);assert.equal(pl(get('cdc_observations/o1')).schoolId,SID);
 assert.deepEqual(pl(get('members/tch1uid000')),{uid:'tch1uid000',schoolId:SID,role:'teacher',active:true});
 assert.equal(pl(get('members/view1uid00')).role,'viewer');
 assert.equal(get('members/clash1uid0'),undefined);
 assert.equal(get('members/K6uSLmqg0vWCtCuzwtxKzFpQMu62'),undefined);
 assert.deepEqual(pl(get('members/adminuid01')).role,'school_admin');
 assert.ok(get('teacher_assignments/'+SID+':tch1uid000:1:attendance'));
 assert.ok(get('teacher_assignments/'+SID+':tch1uid000:9:'+comp.id));
 assert.equal([...docs.keys()].filter(n=>n.includes('/teacher_assignments/')).length,2);
 const imported=cloud.projects[TARGET].users.find(u=>u.localId==='tch1uid000');
 assert.equal(imported.passwordHash,Buffer.from('h'.repeat(32)).toString('base64'));
 assert.equal(cloud.projects[TARGET].users.length,4);
 assert.ok(!cloud.requests.some(x=>x.project===SOURCE&&x.method!=='GET'&&!/:(listCollectionIds|batchGet)$/.test(x.path)),'V46 read only');
 const backups=h.logs.find(l=>l.startsWith('BACKUP: ')).slice(8);
 const saved=JSON.parse(open(readFileSync(backups),'correct horse battery staple'));
 assert.deepEqual(Object.keys(saved).sort(),[SOURCE,TARGET].sort());
 assert.equal(saved[TARGET].documents.length,before.size,'backup taken before writes');

 // 3) Rerun: nothing new, verify passes
 const count=docs.size;
 h=harness(cloud,'MIGRATE-V47');r=await run(h.opts);
 assert.equal(cloud.projects[TARGET].docs.size,count);
 assert.ok(h.logs.some(l=>l.startsWith('CREATE ONLY: 0 documents')),h.logs.join('\n'));
 assert.ok(h.logs.some(l=>l.startsWith('VERIFY: PASS')));

 // 4) V46 kept changing: a new mark is added, a changed mark stops before any write
 cloud.put(SOURCE,root(SOURCE)+'/marks/m9new',F({className:'9',termKey:'first',academicYear:'2083',examId:'e9',studentId:'st3',subject:'English',assessmentType:'marks',scores:[{name:'Theory',obtained:12}]}));
 h=harness(cloud,'MIGRATE-V47');r=await run(h.opts);
 assert.ok(cloud.projects[TARGET].docs.has(T+'/marks/m9new'));
 cloud.put(SOURCE,root(SOURCE)+'/marks/m9',F({className:'9',termKey:'first',academicYear:'2083',examId:'e9',studentId:'st3',subject:'कम्प्युटर',assessmentType:'marks',scores:[{name:'Theory',obtained:41}]}));
 const size=cloud.projects[TARGET].docs.size;
 h=harness(cloud,'MIGRATE-V47');
 await assert.rejects(run(h.opts),/Blockers found/);
 assert.ok(h.logs.some(l=>l.includes('V47 record differs from planned')));
 assert.equal(cloud.projects[TARGET].docs.size,size);

 // 4b) A student added in V46 after migration cannot silently break exact rosters
 cloud.put(SOURCE,root(SOURCE)+'/marks/m9',F({className:'9',termKey:'first',academicYear:'2083',examId:'e9',studentId:'st3',subject:'कम्प्युटर',assessmentType:'marks',scores:[{name:'Theory',obtained:40},{name:'Practical',obtained:45.5}]}));
 cloud.put(SOURCE,root(SOURCE)+'/students/late1',F({studentName:'Late Student',class:'9'}));
 h=harness(cloud,'MIGRATE-V47');await assert.rejects(run(h.opts),/Blockers found/);
 assert.ok(h.logs.some(l=>l.includes('use V47 Students page')));
 assert.ok(!cloud.projects[TARGET].docs.has(T+'/students/late1'));

 // 5) Over 100 active students in one class blocks everything
 const big=fakeCloud();seed(big,{extraClass9:100});
 h=harness(big,'MIGRATE-V47');
 await assert.rejects(run(h.opts),/Blockers found/);
 assert.ok(h.logs.some(l=>l.includes('class 9: 101 active students')));
 assert.ok(![...big.projects[TARGET].docs.keys()].some(n=>n.includes('/students/')));

 // 6) Students added by hand in V47 block (exact rosters would break)
 const hand=fakeCloud();seed(hand);hand.put(TARGET,T+'/students/manual1',F({name:'Manual',class:'1',schoolId:SID}));
 h=harness(hand,'MIGRATE-V47');await assert.rejects(run(h.opts),/Blockers found/);

 // 7) The client refuses any V46 write
 const call=makeClient({fetchImpl:async()=>{throw Error('should not send')},token:()=>'x'});
 await assert.rejects(call(SOURCE,'POST','https://firestore.googleapis.com/v1/'+root(SOURCE)+':commit',{writes:[]}),/V46 write blocked/);
 console.log('PASS V46->V47 migration: backup, dry-run, create-only writes, rosters, settings, Auth hashes, memberships, resume and blockers');
}
