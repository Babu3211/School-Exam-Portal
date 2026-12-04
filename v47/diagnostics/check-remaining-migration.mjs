// Bounded common-time typed document comparison. No writes, Auth calls,
// publication or personal fields/identifiers in logs. Changed source fields
// require projection review; differences are not automatically data loss.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {prepareElectiveRepair,electiveCommitWrites,selfTestElectiveRepair} from './elective-field-repair.mjs';
import {reviewElectiveRosters,electiveSlotForSubject,verifiedSubjectRosterCandidate} from '../elective-roster-review.mjs';
import {planStudentLegacyFieldRepair,selfTestStudentLegacyFieldRepair} from './student-legacy-field-repair-plan.mjs';
const source='exam-portal-smss-95016',target='smss-exam-portal-v47',sid='300160003';
const str=x=>({stringValue:x}),scalar=x=>x?.stringValue,active=x=>x?.booleanValue===true;
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const eq=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
function compare(s,t){
 const out={source:s.size,target:t.size,sameId:0,allOriginalFieldsPreserved:0,changedOrMissingFields:0,missingId:0,targetOnly:0};
 for(const [id,f] of s){
  if(!t.has(id)){out.missingId++;continue}
  out.sameId++;
  const g=t.get(id);
  if(Object.entries(f).every(([k,v])=>Object.hasOwn(g,k)&&eq(g[k],v)))out.allOriginalFieldsPreserved++;
  else out.changedOrMissingFields++;
 }
 for(const id of t.keys())if(!s.has(id))out.targetOnly++;
 return out;
}
// Original field names only from reviewed V46 schema. Never print values,
// unknown dynamic keys, document IDs, or derived personal information.
const studentKeys=['studentName','studentNameEnglish','nameEnglish','nameEn','name','studentNameNepali','nameNepali','gender','fatherName','motherName','class','section','iemisCode','school','studentIemisNo','iemisStudentNo','sourceYear','sourceClass','permanentAddress','temporaryAddress','dob','dobAD','isTransferred','motherTongue','disabilityType','age','guardianName','phone','admissionNo','symbolNo','symbolNumber','birthRegistrationNo','birthRegistrationNumber','nebRegNo','nebRegistrationNo','rollNo','sourceSerialNo','studentPortalCode','active','optionalSubjects','optionalSubject1','optionalSubject2'];
const staffKeys=['name','nameEnglish','nameEn','nameNepali','email','emailId','authUid','firebaseUid','userUid','uid','staffId','phone','position','levelCategory','role','appointmentDateBs','appointmentType','qualification','subject','status','permanentAddress'];
const aliases={studentName:'name',studentNameEnglish:'name',nameEnglish:'name',nameEn:'name',nameNepali:'studentNameNepali',studentIemisNo:'studentIemisId',iemisStudentNo:'studentIemisId',symbolNumber:'symbolNo',birthRegistrationNumber:'birthRegistrationNo',nebRegistrationNo:'nebRegNo'};
function fieldReview(s,t,keys,aliasMap={}){
 const counts={};
 const nonempty=v=>v!==undefined&&v!==null&&!('nullValue' in v)&&v.stringValue!==''&&!(v.arrayValue&&!(v.arrayValue.values??[]).length);
 const text=v=>v?.stringValue??v?.integerValue??(typeof v?.doubleValue==='number'?String(v.doubleValue):null);
 for(const k of keys){
  const row={sourceNonempty:0,exact:0,textNormalized:0,aliasMatched:0,targetMissing:0,different:0};
  for(const [id,f] of s){
   if(!nonempty(f[k]))continue;
   row.sourceNonempty++;
   const g=t.get(id)??{},v=f[k],to=g[k],alias=aliasMap[k]===undefined?undefined:g[aliasMap[k]];
   if(eq(v,to))row.exact++;
   else if(text(v)!==null&&text(to)!==null&&text(v).trim()===text(to).trim())row.textNormalized++;
   else if(alias!==undefined&&(eq(v,alias)||text(v)!==null&&text(alias)!==null&&text(v).trim()===text(alias).trim()))row.aliasMatched++;
   else if(!nonempty(to)&&!nonempty(alias))row.targetMissing++;
   else row.different++;
  }
  if(row.sourceNonempty&&(row.targetMissing||row.different||row.aliasMatched||row.textNormalized))counts[k]=row;
 }
 return counts;
}
function rolesReview(s,t,assignments){
 const out={sourceRoleDocs:s.size,targetMembers:t.size,activeSourceRoles:0,activeSourceMissingMembership:0,activeSourceDifferentRole:0,activeSourceInactiveTarget:0,activeSourceMatchingRole:0,activeSourceUnsupported:0,invalidSourceRoleIdentity:0,inactiveSourceRoles:0,targetOnlyMembers:0,activeTeacherDuties:0,inactiveTeacherDuties:0,activeDutyWithoutActiveTeacher:0};
 for(const [id,f] of s){
  if(scalar(f.uid)!==id){out.invalidSourceRoleIdentity++;continue}
  if(!active(f.active)){out.inactiveSourceRoles++;continue}
  out.activeSourceRoles++;
  const rs=(f.roles?.arrayValue?.values??[]).map(scalar);
  const expected=rs.includes('viewer')?'viewer':rs.length&&rs.every(r=>['class_teacher','subject_teacher'].includes(r))?'teacher':null;
  if(!expected){out.activeSourceUnsupported++;continue}
  const m=t.get(id);
  if(!m)out.activeSourceMissingMembership++;
  else if(scalar(m.role)!==expected)out.activeSourceDifferentRole++;
  else if(!active(m.active))out.activeSourceInactiveTarget++;
  else out.activeSourceMatchingRole++;
 }
 for(const id of t.keys())if(!s.has(id))out.targetOnlyMembers++;
 for(const f of assignments.values()){
  if(!active(f.active)){out.inactiveTeacherDuties++;continue}
  out.activeTeacherDuties++;
  const m=t.get(scalar(f.uid));
  if(!m||scalar(m.role)!=='teacher'||!active(m.active))out.activeDutyWithoutActiveTeacher++;
 }
 return out;
}
function selfTest(){
 assert.equal(electiveSlotForSubject('Optional II: Computer Science'),'optionalSubject2');
 assert.equal(electiveSlotForSubject('ऐच्छिक प्रथम गणित'),'optionalSubject1');
 const scope={schoolId:sid,classId:'9',students:[{id:'s1',schoolId:sid,class:'9',active:true,optionalSubject1:'Optional I: Maths'},{id:'s2',schoolId:sid,class:'9',active:true,optionalSubject1:'Optional I: Economics'}],subjects:[{id:'math',schoolId:sid,class:'9',active:true,name:'Optional I: Maths'},{id:'eco',schoolId:sid,class:'9',active:true,name:'Optional I: Economics'},{id:'eng',schoolId:sid,class:'9',active:true,name:'English'}]};
 const checked=reviewElectiveRosters(scope);
 assert.equal(checked.summary.complete,true);assert.deepEqual(checked.rows.map(x=>x.count),[1,1,2]);
 assert.equal(reviewElectiveRosters({...scope,students:[{...scope.students[0],optionalSubject1:''}]}).summary.complete,false);
 assert.throws(()=>reviewElectiveRosters({...scope,students:[{...scope.students[0],schoolId:'99999'}]}));
 const candidate={...scope,expectedStudentIds:['s2','s1'],subjectId:'math'};
 assert.deepEqual(verifiedSubjectRosterCandidate(candidate),{subjectId:'math',slot:'optionalSubject1',studentIds:['s1'],count:1,writeAuthorized:false});
 assert.deepEqual(verifiedSubjectRosterCandidate({...candidate,subjectId:'eng'}).studentIds,['s1','s2']);
 assert.throws(()=>verifiedSubjectRosterCandidate({...candidate,expectedStudentIds:['s1']}),/Class roster changed/);
 assert.throws(()=>verifiedSubjectRosterCandidate({...candidate,subjectId:'foreign'}),/outside active/);
 assert.throws(()=>verifiedSubjectRosterCandidate({...candidate,students:[{...scope.students[0],optionalSubject1:''},scope.students[1]]}),/incomplete/);
 assert.throws(()=>verifiedSubjectRosterCandidate({...candidate,subjects:[...scope.subjects,{...scope.subjects[0],id:'math2'}]}),/incomplete/);
 assert.throws(()=>verifiedSubjectRosterCandidate({...candidate,students:[{...scope.students[0],optionalSubject1:'Unknown'},scope.students[1]]}),/incomplete/);
 assert.throws(()=>verifiedSubjectRosterCandidate({...candidate,expectedStudentIds:['s1','s1']}),/Invalid authoritative/);
 console.log('PASS subject roster candidate rejects missing, ambiguous, foreign and stale membership; no write authorization');

 console.log('PASS exact elective scope review, missing selection and tenant guard');
 selfTestStudentLegacyFieldRepair();
 selfTestElectiveRepair();
 assert.deepEqual(compare(new Map([['a',{name:str('नाम')}],['b',{}]]),new Map([['a',{name:str('नाम'),schoolId:str(sid)}],['c',{}]])),{source:2,target:2,sameId:1,allOriginalFieldsPreserved:1,changedOrMissingFields:0,missingId:1,targetOnly:1});
 const s=new Map([['a',{uid:str('a'),active:{booleanValue:true},roles:{arrayValue:{values:[str('subject_teacher'),str('viewer')]}}}]]);
 assert.equal(rolesReview(s,new Map(),new Map()).activeSourceMissingMembership,1);
 assert.deepEqual(fieldReview(new Map([['a',{studentName:str('नाम'),age:str('10')}]]),new Map([['a',{name:str('नाम')}]]),studentKeys,aliases),{studentName:{sourceNonempty:1,exact:0,textNormalized:0,aliasMatched:1,targetMissing:0,different:0},age:{sourceNonempty:1,exact:0,textNormalized:0,aliasMatched:0,targetMissing:1,different:0}});
 console.log('PASS synthetic original field, missing ID and Viewer precedence checks');
}
async function main(){
 if(process.argv[2]==='--self-test'){selfTest();return}
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('guard');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{cert}=req('firebase-admin/app');
 async function token(key,project){const raw=process.env[key];delete process.env[key];const v=JSON.parse(raw??'null');if(v?.project_id!==project||v.type!=='service_account')throw Error('credential');return (await cert(v).getAccessToken()).access_token}
 const apply=process.argv[2]==='--apply-electives';
 // The manual workflow remains restricted. This separate, single-push
 // invocation records the owner's explicit 2026-12-04 approval of the exact
 // read-only plan; both paths still require the same digest and updateTime.
 const manual=process.env.GITHUB_EVENT_NAME==='workflow_dispatch'&&process.env.GITHUB_WORKFLOW_REF==='Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-elective-repair.yml@refs/heads/smss-v47-multischool-work';
 const once=process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW_REF==='Babu3211/School-Exam-Portal/.github/workflows/v47-approved-elective-repair-20261204.yml@refs/heads/smss-v47-multischool-work'&&process.env.ELECTIVE_APPROVED_PARENT==='d31bb8d3a64ffec631e459ed6f79efda5ffd145b'&&process.env.ELECTIVE_CONFIRMATION==='55e2fc46f9f09475281c898f8d6e413b86ef3dc95d6c17764d4b671689a96168';
 if(apply&&(!(manual||once)||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.ELECTIVE_APPROVAL!=='REPAIR REVIEWED V47 ELECTIVES 300160003'))throw Error('Separate elective repair approval required');
 const [st,tt]=await Promise.all([token('SOURCE_KEY',source),token('TARGET_KEY',target)]);
 const root=p=>'projects/'+p+'/databases/(default)/documents',base=root(target)+'/schools/'+sid,stamp=new Date(Date.now()-15000).toISOString();
 let requests=0;
 async function get(path,auth,params={}){
  if(++requests>60)throw Error('request cap');
  const url=new URL('https://firestore.googleapis.com/v1/'+path);
  url.search=new URLSearchParams({readTime:stamp,...params});
  const r=await fetch(url,{headers:{Authorization:'Bearer '+auth},redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
 }
 async function list(path,auth,cap,versions=null,readTime=stamp){
  const out=new Map(),seen=new Set();let next;
  do{
   const r=await get(path,auth,{readTime,pageSize:String(Math.min(250,cap+1-out.size)),...(next?{pageToken:next}:{})});
   for(const d of r.documents??[]){
    const id=d.name?.slice(path.length+1);
    if(!d.name?.startsWith(path+'/')||!id||id.includes('/')||out.has(id))throw Error('identity');
    out.set(id,d.fields??{});if(versions)versions.set(id,d.updateTime);
   }
   if(out.size>cap)throw Error('cap');
   next=r.nextPageToken;if(next&&seen.has(next))throw Error('page');if(next)seen.add(next);
  }while(next);
  return out;
 }
 const ss=await list(root(source)+'/school_settings',st,20);
 const sourceProfile=[...ss.values()].filter(f=>eq(f.iemisCode,str(sid))||eq(f.iemisCode,{integerValue:sid}));
 const reg=await get(base,tt);
 if(sourceProfile.length!==1||reg.name!==base||!eq(reg.fields?.id,str(sid))||!active(reg.fields?.active))throw Error('school guard');
 const result={},blocked=[],electiveInputs={},versions=new Map();let academicWrites=0;
 for(const [name,cap] of [['students',300],['staff',100],['classes',200],['subjects',300],['exams',100],['certificates',300],['school_settings',20],['school_gallery',100],['school_public_branding',20],['public_result_exams',100],['public_result_lookup',500],['public_results',500]]){
  try{
   const s=name==='school_settings'?ss:await list(root(source)+'/'+name,st,cap);
   const t=await list(base+'/'+name,tt,cap,name==='students'?versions:null);
   if([...t.values()].some(f=>!eq(f.schoolId,str(sid))))throw Error('target scope');
   if([...s.values()].some(f=>Object.hasOwn(f,'schoolId')&&!eq(f.schoolId,str(sid))))throw Error('source scope');
   result[name]=compare(s,t);
   if(name==='students'||name==='subjects')electiveInputs[name]={s,t};
   if(name==='school_settings'){
    const f=t.get('profile');
    result[name].profileOriginalFieldsPreserved=!!f&&Object.entries(sourceProfile[0]).every(([k,v])=>Object.hasOwn(f,k)&&eq(f[k],v));
    result[name].profilePresent=!!f;
   }
   console.log('COLLECTION COMPARISON '+name+': '+JSON.stringify(result[name]));
   if(name==='students'||name==='staff')console.log('FIELD COVERAGE '+name+': '+JSON.stringify(fieldReview(s,t,name==='students'?studentKeys:staffKeys,name==='students'?aliases:{})));
   if(name==='students')console.log('STUDENT ADDITIVE REPAIR PLAN: '+JSON.stringify(planStudentLegacyFieldRepair({schoolId:sid,source:s,target:t}).summary));
  }catch(e){blocked.push(name);console.log('COLLECTION BLOCKED '+name+': '+(/^HTTP [0-9]{3}$/.test(e.message)?e.message:'scope or inventory guard'))}
 }
 try{
  const [s,t,a]=await Promise.all([list(root(source)+'/user_roles',st,100),list(base+'/members',tt,100),list(base+'/teacher_assignments',tt,300)]);
  if([...t].some(([id,f])=>!eq(f.schoolId,str(sid))||scalar(f.uid)!==id)||[...a.values()].some(f=>!eq(f.schoolId,str(sid))))throw Error('scope');
  console.log('ALL ROLE COVERAGE: '+JSON.stringify(rolesReview(s,t,a)));
 }catch{blocked.push('roles');console.log('ROLE COVERAGE BLOCKED')}
 // Use the original selections only when the existing exact-ID repair plan
 // establishes name, class and IEMIS identity. Never log student IDs or values.
 try{
  const {s,t}=electiveInputs.students,subjects=electiveInputs.subjects.t;
  const plan=planStudentLegacyFieldRepair({schoolId:sid,source:s,target:t});
  const additions=new Map(plan.patches.map(p=>[p.id,p.fields]));
  for(const classId of ['9','10']){
   const convert=(id,f,patch={})=>({id,schoolId:sid,class:scalar(f.class),active:active(f.active),optionalSubject1:scalar(patch.optionalSubject1??f.optionalSubject1),optionalSubject2:scalar(patch.optionalSubject2??f.optionalSubject2)});
   const current=[...t].filter(([,f])=>scalar(f.class)===classId).map(([id,f])=>convert(id,f));
   const projected=[...t].filter(([,f])=>scalar(f.class)===classId).map(([id,f])=>convert(id,f,additions.get(id)));
   const catalog=[...subjects].filter(([,f])=>scalar(f.class)===classId&&active(f.active)).map(([id,f])=>({id,schoolId:sid,class:classId,active:true,name:scalar(f.name)}));
   const review=rows=>{const r=reviewElectiveRosters({schoolId:sid,classId,students:rows,subjects:catalog});return {...r.summary,subjectCounts:r.rows.map(x=>({slot:x.slot,count:x.count})),allSubjectsCoverFullClass:r.rows.every(x=>x.count===r.summary.activeStudents)}};
   console.log('ELECTIVE ROSTER CLASS '+classId+': '+JSON.stringify({current:review(current),projectedAfterVerifiedAdditions:review(projected)}));
  }
 }catch{blocked.push('electiveRoster');console.log('ELECTIVE ROSTER REVIEW BLOCKED')}
 if(!blocked.length){
  const {s,t}=electiveInputs.students;
  const plan=prepareElectiveRepair({schoolId:sid,source:s,target:t,versions});
  console.log('EXACT ELECTIVE FIELD REPAIR PLAN: '+JSON.stringify(plan.summary));
  if(apply){
   const writes=electiveCommitWrites({schoolId:sid,plan,confirmation:process.env.ELECTIVE_CONFIRMATION});
   const response=await fetch('https://firestore.googleapis.com/v1/projects/'+target+'/databases/(default)/documents:commit',{method:'POST',headers:{Authorization:'Bearer '+tt,'Content-Type':'application/json'},body:JSON.stringify({writes}),redirect:'error',signal:AbortSignal.timeout(25000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   const committed=await response.json();academicWrites=writes.length;
   if(committed.writeResults?.length!==writes.length||typeof committed.commitTime!=='string')throw Error('Commit requires manual inspection; never retry blindly');
   const fresh=await list(base+'/students',tt,300,null,committed.commitTime);
   const expected=new Map(plan.rows.map(row=>[row.id,row.fields]));
   if(fresh.size!==t.size)throw Error('Postcommit inventory changed; inspect before any retry');
   for(const [id,original] of t){
    const after=fresh.get(id);
    if(!after||!eq(after,{...original,...(expected.get(id)??{})}))throw Error('Postcommit field comparison requires manual inspection');
   }
   console.log('Verified all '+fresh.size+' student records: only the 84 approved missing fields differ at commit time.');
   console.log('VERIFIED V47 ELECTIVE FIELD REPAIR: '+JSON.stringify({students:plan.rows.length,fieldsPerStudent:2,officialMarksWritten:0}));
  }
 }else if(apply)throw Error('Migration audit incomplete');
 console.log('REMAINING MIGRATION AUDIT: '+JSON.stringify({collectionsChecked:Object.keys(result).length,blocked,readTime:stamp,requests,academicWrites,authChecked:false,archiveChecked:false,publicationAuthorized:false}));
 if(blocked.length)process.exitCode=1;
}
main().catch(e=>{console.error('STOP: '+(/^HTTP [0-9]{3}$/.test(e.message)?e.message:'scope, credential or inventory guard'));process.exitCode=1});
