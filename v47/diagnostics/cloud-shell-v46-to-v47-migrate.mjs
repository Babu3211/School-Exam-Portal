#!/usr/bin/env node
// SMSS V46 -> V47 single owner-run migration (Cloud Shell only).
//
//   1) Encrypted backup of BOTH projects (V46 is only ever read).
//   2) Dry-run counts and blockers; nothing is written.
//   3) Only after typing MIGRATE-V47: create-only Firestore writes
//      (students, staff, subjects, settings, exams, marks, attendance, CDC).
//   4) Teacher/Viewer Auth import with their existing V46 password hashes,
//      then active membership and class/subject assignments.
//   5) Exact read-back of every created document and V46/V47 count reconciliation.
//
// Re-running is safe: an identical existing document is skipped, a different
// one stops the run before any write. No update/delete of existing records,
// except one field on the school registry: rosterManifestMode -> 'ready'
// (in the same atomic commit that creates the class roster manifests).
// Never prints names, emails, UIDs, marks or credentials.
//
// Usage (Cloud Shell, repo checkout of smss-v47-multischool-work):
//   node v47/diagnostics/cloud-shell-v46-to-v47-migrate.mjs
//   node v47/diagnostics/cloud-shell-v46-to-v47-migrate.mjs --self-test
import {createCipheriv,createDecipheriv,createHash,randomBytes,scryptSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,chmodSync,openSync,writeSync,fsyncSync,closeSync,readFileSync,lstatSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {STUDENT_OPTIONAL_FIELDS,validateStudent} from '../student-validation.mjs';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
import {prepareReviewableLegacySettingsEditor} from '../preview-v46-mark-settings-migration.mjs';
import {MAX_CLASS_STUDENTS} from '../class-size-limit.mjs';
import {SCHOOL_CLASSES} from '../class-catalog.mjs';

export const SOURCE='exam-portal-smss-95016';
export const TARGET='smss-exam-portal-v47';
export const SID='300160003';
const V46_ADMIN_UID='K6uSLmqg0vWCtCuzwtxKzFpQMu62'; // V46 index.html ADMIN_UID (school admin already exists in V47)
const MAGIC=Buffer.from('SMSS-MIGRATION-V1');        // same file format as cloud-shell-encrypted-backup.py
const SCRYPT={N:2**17,r:8,p:1,maxmem:512*1024*1024};
const MAX_DOCS=20000,MAX_BYTES=96*1024*1024,BATCH=100;
const SAFE_ID=/^[A-Za-z0-9_-]{1,128}$/;
const TERMS={first:'1st',second:'2nd',third:'3rd',annual:'final'};
const FS='https://firestore.googleapis.com/v1/';
const IT='https://identitytoolkit.googleapis.com/';
export const root=p=>`projects/${p}/databases/(default)/documents`;
const BASE=root(TARGET)+'/schools/'+SID;
const CONFIRM='MIGRATE-V47';

// ---------- Firestore typed values ----------
const S=v=>({stringValue:v}),B=v=>({booleanValue:v}),I=v=>({integerValue:String(v)}),D=v=>({doubleValue:v});
export function enc(x){
 if(x===null||x===undefined)return {nullValue:null};
 if(typeof x==='string')return S(x);
 if(typeof x==='boolean')return B(x);
 if(typeof x==='number'){if(!Number.isFinite(x))throw Error('Non-finite number');return Number.isInteger(x)?I(x):D(x)}
 if(Array.isArray(x))return {arrayValue:{values:x.map(enc)}};
 if(typeof x==='object'){if(x.__typed)return x.__typed;return {mapValue:{fields:encFields(x)}}}
 throw Error('Unsupported value');
}
const encFields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
export function dec(v){
 if(!v||typeof v!=='object')return undefined;
 if('stringValue' in v)return v.stringValue;
 if('integerValue' in v)return Number(v.integerValue);
 if('doubleValue' in v)return Number(v.doubleValue);
 if('booleanValue' in v)return v.booleanValue;
 if('nullValue' in v)return null;
 if('mapValue' in v)return Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,dec(x)]));
 if('arrayValue' in v)return (v.arrayValue.values??[]).map(dec);
 return {__unsupported:Object.keys(v)[0]};
}
const plain=fields=>Object.fromEntries(Object.entries(fields??{}).map(([k,v])=>[k,dec(v)]));
// Canonical typed form: doubles compared numerically, empty map/array forms unified.
function canonValue(v){
 if(Array.isArray(v))return v.map(canonValue);
 if(!v||typeof v!=='object')return v;
 if('doubleValue' in v)return {doubleValue:Number(v.doubleValue)};
 if('mapValue' in v)return {mapValue:{fields:canonValue(v.mapValue.fields??{})}};
 if('arrayValue' in v)return {arrayValue:{values:canonValue(v.arrayValue.values??[])}};
 return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonValue(v[k])]));
}
export const canon=fields=>JSON.stringify(canonValue(fields??{}));
export const sameFields=(a,b)=>canon(a)===canon(b);
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
function hasType(fields,type){
 const walk=v=>v&&typeof v==='object'&&(type in v||Object.values(v).some(walk));
 return walk(fields);
}

// ---------- V46 value helpers (same semantics as the reviewed stage scripts) ----------
const DIGITS=s=>s.replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d)));
export function canonicalClass(value){
 if(value===null||value===undefined||typeof value==='boolean')throw Error('Unrecognized class');
 const text=DIGITS(String(value).trim()),upper=text.toUpperCase();
 if(['ECD','LKG','UKG'].includes(upper))return upper;
 if(upper==='EARLY CHILDHOOD DEVELOPMENT')return 'ECD';
 const m=text.match(/^(?:(?:class|कक्षा)\s*)?([1-9]|1[012])$/i);
 if(m)return m[1];
 throw Error('Unrecognized class');
}
const classOk=v=>{try{canonicalClass(v);return true}catch{return false}};
export function transferStatus(value){
 if(value===null||value===undefined)return false;
 if(typeof value==='boolean')return value;
 if(typeof value==='string'||typeof value==='number'){
  const l=DIGITS(String(value).trim().toLowerCase());
  if(['','false','no','n','0','0.0','होइन','छैन','होईन','नाइँ','नाई','not transferred'].includes(l))return false;
  if(['true','yes','y','1','1.0','हो','छ','transferred'].includes(l))return true;
 }
 throw Error('Unrecognized transfer status');
}
export function subjectKey(s){
 s=String(s).trim().toLowerCase().split(/\s+/).join(' ');
 return ['स्थानीय','स्थानीय विषय','local','local subject','हाम्रो धुनिबेँशी','hamro dhunibeshi','hamro dhunibesi'].includes(s)?'हाम्रो धुनिबेँशी':s;
}
export const subjectDocId=(cls,key)=>'v46_'+sha(cls+'\0'+key).slice(0,32);
const GROUP=cls=>['1','2','3'].includes(cls)?'1-3':['4','5'].includes(cls)?'4-5':['6','7','8'].includes(cls)?'6-8':['9','10'].includes(cls)?'9-10':null;

// ---------- Plan (pure; no network) ----------
class Tally{constructor(){this.m=new Map()}add(k,n=1){this.m.set(k,(this.m.get(k)??0)+n)}obj(){return Object.fromEntries([...this.m].sort())}get size(){return this.m.size}}
export function buildPlan(backup){
 const blockers=new Tally(),held=new Tally(),notes=new Tally(),details=[];
 const src=backup[SOURCE],dst=backup[TARGET];
 if(!src||!dst||Object.keys(backup).sort().join()!==[SOURCE,TARGET].sort().join())throw Error('Wrong backup scope');
 const prefix=root(SOURCE)+'/',groups={};
 for(const d of src.documents){
  const rel=d.name.slice(prefix.length).split('/');
  if(!d.name.startsWith(prefix))throw Error('Foreign document in V46 snapshot');
  if(rel.length!==2){notes.add('V46 nested documents not migrated');continue}
  (groups[rel[0]]??=[]).push({id:rel[1],fields:d.fields??{}});
 }
 const g=c=>groups[c]??[];
 const out=new Map(); // full target name -> typed fields
 const put=(path,fields,tag)=>{const name=BASE+'/'+path;if(out.has(name)){blockers.add('duplicate target: '+tag);return false}out.set(name,fields);return true};
 const scoped=fields=>{const f=structuredClone(fields);f.schoolId=S(SID);return f};
 const foreign=fields=>'schoolId' in fields&&dec(fields.schoolId)!==SID;
 const migratedCollections=['students','staff','classes','subjects','mark_settings','exams','marks','attendance','cdc_observations','cdc_serofero_indicators','school_settings','user_roles'];
 for(const c of Object.keys(groups))if(!migratedCollections.includes(c))notes.add('V46 collection not migrated: '+c+' ('+groups[c].length+')');
 for(const c of migratedCollections)for(const r of g(c))if(hasType(r.fields,'referenceValue'))blockers.add(c+': cross-project reference value');

 // --- V47 target state from the same backup ---
 const tprefix=root(TARGET)+'/';
 const tdocs=new Map(dst.documents.map(d=>[d.name,d.fields??{}]));
 const school=tdocs.get(BASE);
 if(!school||dec(school.id)!==SID||dec(school.active)!==true)blockers.add('V47 school 300160003 not active');
 const supers=new Set(dst.documents.filter(d=>d.name.startsWith(tprefix+'v47_super_admins/')).map(d=>d.name.split('/').pop()));
 const existingSchoolDocs=[...tdocs.keys()].filter(n=>n.startsWith(BASE+'/'));

 // --- school settings / profile ---
 const settingsDocs=g('school_settings');
 const profileSrc=settingsDocs.filter(r=>String(dec(r.fields.iemisCode)??'')===SID);
 if(profileSrc.length===1){
  const f=structuredClone(profileSrc[0].fields),p=plain(f);
  if(!foreign(f)){
   const t=(k,n)=>typeof p[k]==='string'||typeof p[k]==='number'?String(p[k]).trim().slice(0,n):'';
   Object.assign(f,{schoolId:S(SID),nameEnglish:S(t('schoolName',160)),nameNepali:S(t('schoolNameNe',160)),addressEnglish:S(t('address',300)),addressNepali:S(t('addressNe',300))});
   if(tdocs.has(BASE+'/school_settings/profile'))notes.add('V47 school profile already exists; kept unchanged');
   else put('school_settings/profile',f,'profile');
  }else held.add('school profile: foreign schoolId');
 }else held.add('school profile: V46 profile with this IEMIS code not found exactly once ('+profileSrc.length+')');
 for(const r of settingsDocs){if(r.id==='profile'){held.add('school_settings: V46 id "profile" kept only as mapped profile');continue}if(foreign(r.fields)){held.add('school_settings: foreign');continue}put('school_settings/'+r.id,scoped(r.fields),'school_settings')}

 // --- students ---
 const students=new Map(); // id -> plain V47 student
 for(const r of g('students')){
  const f=r.fields,p=plain(f);
  if(!SAFE_ID.test(r.id)){blockers.add('students: unsupported document ID');continue}
  if(foreign(f)){held.add('students: foreign schoolId');continue}
  let cls,transfer;
  try{cls=canonicalClass(p.class??p.className)}catch{blockers.add('students: unrecognized class');continue}
  try{transfer=transferStatus(p.isTransferred)}catch{blockers.add('students: unrecognized isTransferred value');continue}
  if(p.active!==undefined&&p.active!==null&&typeof p.active!=='boolean'){blockers.add('students: invalid active value');continue}
  const input={name:typeof p.studentName==='string'&&p.studentName.trim()?p.studentName:p.name,class:cls};
  for(const key of Object.keys(STUDENT_OPTIONAL_FIELDS)){
   let v=key==='studentIemisId'?(p.studentIemisId??p.studentIemisNo):p[key];
   if(v===undefined||v===null||v==='')continue;
   if(typeof v==='boolean')v=v?'Yes':'No';
   if(typeof v!=='string'&&typeof v!=='number'){notes.add('students: non-text field skipped ('+key+')');continue}
   if(key==='iemisCode'&&String(v).trim()!==SID){notes.add('students: other-school iemisCode field skipped');continue}
   input[key]=v;
  }
  let s;
  try{s=validateStudent(input)}catch(e){blockers.add('students: '+(e instanceof RangeError?e.message.replace(/[0-9]+ characters/,'limit'):'invalid field'));continue}
  s.schoolId=SID;s.active=p.active!==false&&!transfer;
  students.set(r.id,s);
  put('students/'+r.id,encFields(s),'student');
 }
 const studentsByClass=new Map(SCHOOL_CLASSES.map(c=>[c,[]]));
 for(const [id,s] of students)if(s.active)studentsByClass.get(s.class).push({...s,id});
 const manifests=[];
 for(const [cls,list] of studentsByClass){
  if(list.length>MAX_CLASS_STUDENTS){blockers.add('class '+cls+': '+list.length+' active students (limit '+MAX_CLASS_STUDENTS+')');continue}
  try{manifests.push(buildDisplayRosterCandidate({schoolId:SID,classId:cls,students:list}))}catch(e){blockers.add('roster class '+cls+': '+e.message)}
 }

 // --- staff ---
 for(const r of g('staff')){
  const f=structuredClone(r.fields),p=plain(f);
  if(foreign(f)){held.add('staff: foreign schoolId');continue}
  if(['authUid','firebaseUid','userUid','uid'].some(k=>p[k]!==undefined&&p[k]!==null&&p[k]!=='')){blockers.add('staff: existing Auth link field needs review');continue}
  if(typeof p.name!=='string'||!p.name.trim())for(const k of ['nameEnglish','nameEn','nameNepali'])if(typeof p[k]==='string'&&p[k].trim()){f.name=S(p[k]);break}
  f.schoolId=S(SID);put('staff/'+r.id,f,'staff');
 }

 // --- class-subject rows and V47 subject catalogue (classes 1-10) ---
 const pairs=new Map();
 for(const r of g('classes')){
  const f=r.fields,p=plain(f);
  if(foreign(f)){held.add('classes: foreign schoolId');continue}
  put('classes/'+r.id,scoped(f),'classes');
  if(p.active===false){notes.add('classes: inactive V46 class-subject rows (copied, no subject)');continue}
  let cls;try{cls=canonicalClass(p.className)}catch{held.add('subjects: unrecognized class');continue}
  const name=p.subject,credit=Number(p.creditHour);
  if(typeof name!=='string'||name.trim().length<2||name.trim().length>160){held.add('subjects: invalid name');continue}
  if(typeof p.creditHour==='boolean'||!Number.isFinite(credit)||credit<=0||credit>20){held.add('subjects: invalid credit hour');continue}
  if(!GROUP(cls)){held.add('subjects: class '+cls+' (add in V47 Subjects)');continue}
  const key=subjectKey(name),k=cls+'\0'+key;
  if(pairs.has(k)){const x=pairs.get(k);if(x.name!==name||x.credit!==credit)blockers.add('subjects: same subject with different name/credit in class '+cls);x.ids.push(r.id);continue}
  pairs.set(k,{cls,key,name,credit,ids:[r.id]});
 }
 const catalog=new Map(),subjectsByClass=new Map();
 for(const x of [...pairs.values()].sort((a,b)=>a.cls.localeCompare(b.cls)||a.key.localeCompare(b.key))){
  const id=subjectDocId(x.cls,x.key);
  const f={schoolId:S(SID),class:S(x.cls),name:S(x.name),creditHour:D(x.credit),active:B(true),sourceClassRecordIds:{arrayValue:{values:x.ids.sort().map(S)}}};
  if(Number(x.cls)<=5)f.assessmentType=S('learning-achievement');
  else{const internal=Number(x.cls)<=8||/computer|कम्प्युटर/i.test(x.name)?50:25;Object.assign(f,{assessmentType:S('marks'),theoryFullMarks:I(100-internal),practicalFullMarks:I(internal),internalIncludesTerm:B(true)})}
  put('subjects/'+id,f,'subject');
  catalog.set(x.cls+'\0'+x.key,id);
  (subjectsByClass.get(x.cls)??subjectsByClass.set(x.cls,[]).get(x.cls)).push({id,name:x.name,active:true,schoolId:SID,class:x.cls});
 }

 // --- legacy mark settings (kept verbatim; V47 reads them for review) ---
 const legacySettings=[];
 for(const r of g('mark_settings')){
  if(foreign(r.fields)){held.add('mark_settings: foreign');continue}
  if(/_(weekly|monthly|1st|2nd|3rd|final)$/.test(r.id)){blockers.add('mark_settings: V46 ID collides with V47 canonical ID');continue}
  put('mark_settings/'+r.id,scoped(r.fields),'mark_settings');
  legacySettings.push({id:r.id,fields:{...plain(r.fields),schoolId:SID}});
 }

 // --- exams ---
 const exams=new Map();
 for(const r of g('exams')){
  const f=scoped(r.fields),p=plain(r.fields);
  if(foreign(r.fields)){held.add('exams: foreign');continue}
  if(!SAFE_ID.test(r.id)||Object.values(TERMS).includes(r.id)||['weekly','monthly'].includes(r.id)){blockers.add('exams: unsupported or reserved exam ID');continue}
  let cls;try{cls=canonicalClass(p.className)}catch{held.add('exams: unrecognized class (exam and its marks held)');continue}
  if(p.academicYear===undefined||p.academicYear===null||!String(p.academicYear).trim()){held.add('exams: missing academic year (exam and its marks held)');continue}
  if('class' in f&&dec(f.class)!==cls||'term' in f&&dec(f.term)!==TERMS[p.termKey]){blockers.add('exams: existing class/term field conflicts');continue}
  f.class=S(cls);
  if(TERMS[p.termKey])f.term=S(TERMS[p.termKey]);else notes.add('exams: non-standard term (copied without term)');
  exams.set(r.id,{cls,termKey:p.termKey,year:String(p.academicYear)});
  put('exams/'+r.id,f,'exam');
 }

 // --- marks ---
 const scopes=new Set();
 for(const r of g('marks')){
  const f=scoped(r.fields),p=plain(r.fields);
  if(foreign(r.fields)){held.add('marks: foreign');continue}
  if(!/^[A-Za-z0-9_:-]{1,256}$/.test(r.id)){blockers.add('marks: unsupported document ID');continue}
  let cls;try{cls=canonicalClass(p.className)}catch{held.add('marks: unrecognized class');continue}
  const ex=exams.get(p.examId);
  if(!ex){held.add('marks: exam not found or held');continue}
  if(ex.cls!==cls||ex.termKey!==p.termKey||ex.year!==String(p.academicYear)){held.add('marks: exam/class/term/year mismatch');continue}
  if(typeof p.subject!=='string'||!p.subject.trim()){held.add('marks: missing subject');continue}
  if(!['learning-achievement','marks'].includes(p.assessmentType)){held.add('marks: unknown assessment type');continue}
  if(!Array.isArray(p.scores)||!p.scores.length||p.scores.some(x=>!x||typeof x!=='object'||Array.isArray(x))){held.add('marks: invalid score array');continue}
  const sid=p.studentId;
  if(!students.has(sid))notes.add('marks: student not in V46 student list (copied)');
  else if(students.get(sid).class!==cls)notes.add('marks: student now in another class (copied)');
  const term=TERMS[p.termKey];
  if('class' in f&&dec(f.class)!==cls){blockers.add('marks: existing class field conflicts');continue}
  f.class=S(cls);
  if(term)f.term=S(term);else notes.add('marks: non-standard term (copied without term)');
  const subjectId=catalog.get(cls+'\0'+subjectKey(p.subject));
  if(subjectId){if('subjectId' in f&&dec(f.subjectId)!==subjectId){blockers.add('marks: existing subjectId conflicts');continue}f.subjectId=S(subjectId);if(term)scopes.add(cls+'|'+subjectId+'|'+term)}
  else notes.add('marks: subject not in active catalogue (copied, hidden from reports)');
  put('marks/'+r.id,f,'mark');
 }

 // --- canonical V47 Assessment Settings for every class/subject/term that has V46 marks ---
 for(const scope of [...scopes].sort()){
  const [cls,subjectId,term]=scope.split('|');
  const id=cls+'_'+subjectId+'_'+term;
  if(tdocs.has(BASE+'/mark_settings/'+id)){notes.add('settings: V47 setting already exists (kept)');continue}
  try{
   const records=legacySettings.filter(r=>r.fields.classGroup===GROUP(cls));
   if(records.length>200)throw Error('too many legacy settings');
   const r=prepareReviewableLegacySettingsEditor({schoolId:SID,classId:cls,subjectId,examId:term,subjects:subjectsByClass.get(cls)??[],records});
   const s=r.settings;
   if(s.id!==id)throw Error('identity');
   put('mark_settings/'+id,encFields({id:s.id,schoolId:s.schoolId,classId:s.classId,subjectId:s.subjectId,examId:s.examId,active:true,components:s.components.map(c=>({key:c.key,name:c.name,fullMarks:c.fullMarks}))}),'canonical settings');
   notes.add('settings: V47 term settings created from V46');
  }catch(e){held.add('settings: Admin must set in V47 ('+String(e.message).slice(0,60)+')');details.push({type:'settings',class:cls,subject:(subjectsByClass.get(cls)??[]).find(x=>x.id===subjectId)?.name,term,reason:e.message})}
 }

 // --- attendance and CDC: original documents + schoolId ---
 for(const c of ['attendance','cdc_observations','cdc_serofero_indicators'])for(const r of g(c)){
  if(foreign(r.fields)){held.add(c+': foreign');continue}
  put(c+'/'+r.id,scoped(r.fields),c);
 }
 // V46 user_roles archived read-only (Admin-only read in V47 rules).
 for(const r of g('user_roles'))put('user_roles/'+r.id,scoped(r.fields),'user_roles');

 // --- Auth + membership + assignments ---
 const v46Users=new Map(src.users.map(u=>[u.localId,u]));
 const v47ByUid=new Map(dst.users.map(u=>[u.localId,u]));
 const v47ByEmail=new Map(dst.users.filter(u=>typeof u.email==='string').map(u=>[u.email.toLowerCase(),u]));
 const authImport=[],members=[];
 for(const r of g('user_roles')){
  const p=plain(r.fields),uid=r.id;
  if(p.uid!==uid||!/^[A-Za-z0-9_-]{6,128}$/.test(uid)){held.add('accounts: invalid role identity');continue}
  if(uid===V46_ADMIN_UID){notes.add('accounts: V46 admin skipped (V47 School Admin already exists)');continue}
  if(p.active!==true){held.add('accounts: inactive V46 role');continue}
  const roles=new Set(Array.isArray(p.roles)?p.roles:[]);
  const teacher=roles.has('class_teacher')||roles.has('subject_teacher');
  const role=teacher?'teacher':roles.has('viewer')?'viewer':null;
  if(!role){held.add('accounts: role other than teacher/viewer');continue}
  if(teacher&&roles.has('viewer'))notes.add('accounts: teacher+viewer given teacher role');
  const u=v46Users.get(uid);
  if(!u||typeof u.email!=='string'||!u.email){held.add('accounts: V46 login account not found');continue}
  if(u.disabled){held.add('accounts: V46 account disabled');continue}
  const same=v47ByUid.get(uid),byEmail=v47ByEmail.get(u.email.toLowerCase());
  if(same||byEmail){
   if(!(same&&same===byEmail&&!supers.has(uid))){held.add('accounts: email/UID already used by another V47 account');details.push({type:'account',email:u.email,v46Roles:[...roles],v47Uid:byEmail?.localId??same?.localId,v47IsSuper:supers.has(byEmail?.localId??'')});continue}
   notes.add('accounts: already in V47 Auth (not re-imported)');
  }else{
   const payload=authPayload(u);
   if(typeof payload==='string'){held.add('accounts: '+payload);continue}
   authImport.push(payload);
  }
  const existing=tdocs.get(BASE+'/members/'+uid);
  const member={uid:S(uid),schoolId:S(SID),role:S(role),active:B(true)};
  if(existing&&!sameFields(existing,member)){held.add('accounts: V47 membership already exists differently');continue}
  members.push(uid);
  put('members/'+uid,member,'member');
  if(role!=='teacher')continue;
  const assign=(cls,subjectId)=>{const id=SID+':'+uid+':'+cls+':'+subjectId;const name=BASE+'/teacher_assignments/'+id;if(out.has(name))return;put('teacher_assignments/'+id,{schoolId:S(SID),uid:S(uid),classId:S(cls),subjectId:S(subjectId),active:B(true)},'assignment');notes.add('assignments: created')};
  if(roles.has('class_teacher'))for(const a of p.classTeacherClasses??[]){
   try{if(String(a?.section??'').trim())throw Error('section');assign(canonicalClass(a?.className),'attendance')}catch(e){held.add(e.message==='section'?'assignments: section-specific class teacher':'assignments: invalid class teacher class');details.push({type:'assignment',teacher:u.email,kind:'class teacher',class:a?.className,section:a?.section,reason:e.message})}
  }
  if(roles.has('subject_teacher'))for(const a of p.subjectAssignments??[]){
   try{
    if(String(a?.section??'').trim())throw Error('section');
    const cls=canonicalClass(a?.className),id=catalog.get(cls+'\0'+subjectKey(a?.subject??''));
    if(!id)throw Error('subject');assign(cls,id);
   }catch(e){held.add(e.message==='section'?'assignments: section-specific subject':e.message==='subject'?'assignments: subject not in catalogue':'assignments: invalid class');details.push({type:'assignment',teacher:u.email,kind:'subject',class:a?.className,subject:a?.subject,section:a?.section,reason:e.message})}
  }
 }
 const hc=src.hashConfig??{};
 const hashOk=hc.algorithm==='SCRYPT'&&!!hc.signerKey&&Number.isInteger(hc.rounds)&&Number.isInteger(hc.memoryCost);
 if(authImport.length&&!hashOk)blockers.add('V46 password hash configuration unavailable');

 // --- existing V47 school data ---
 // Students/subjects added in V47 by hand would break exact rosters and the
 // complete subject catalogue: stop. Anything else already there is kept.
 for(const n of existingSchoolDocs){
  if(out.has(n))continue;
  const c=n.slice(BASE.length+1).split('/')[0];
  if(['students','subjects'].includes(c))blockers.add('V47 already has '+c+' not from V46 (remove or migrate by hand)');
  else if(!['members','dashboard_activity','class_roster_manifests'].includes(c))notes.add('V47 existing records kept: '+c);
 }
 for(const n of existingSchoolDocs)if(out.has(n)&&!sameFields(tdocs.get(n),out.get(n)))blockers.add('V47 record differs from planned: '+n.slice(BASE.length+1).split('/')[0]);
 const mode=school?dec(school.rosterManifestMode)??'legacy':'legacy';
 const manifestNames=manifests.map(m=>BASE+'/class_roster_manifests/'+m.classId);
 const existingManifests=manifestNames.filter(n=>tdocs.has(n));
 let rosterStep='create';
 if(mode==='ready'&&existingManifests.length===manifests.length&&manifests.every((m,i)=>sameFields(tdocs.get(manifestNames[i]),encFields(m))))rosterStep='done';
 else if(mode==='ready')blockers.add('V47 rosters already ready but differ from V46 students (students added/changed after migration: use V47 Students page)');
 else if(mode!=='legacy'||existingManifests.length)blockers.add('V47 roster mode/manifests already set differently');
 if(!members.some(uid=>dec(out.get(BASE+'/members/'+uid)?.role)==='viewer')&&![...tdocs].some(([n,f])=>n.startsWith(BASE+'/members/')&&dec(f.role)==='viewer'&&dec(f.active)===true))notes.add('accounts: no Viewer membership (add one in V47 for release gate)');

 const count=c=>[...out.keys()].filter(n=>n.startsWith(BASE+'/'+c+'/')).length;
 const collections=['school_settings','students','staff','classes','subjects','mark_settings','exams','marks','attendance','cdc_observations','cdc_serofero_indicators','user_roles','members','teacher_assignments'];
 const summary=Object.fromEntries(collections.map(c=>[c,{v46:c==='members'||c==='teacher_assignments'?null:g(c).length,planned:count(c)}]));
 const byClass=Object.fromEntries(manifests.filter(m=>m.ids.length).map(m=>[m.classId,m.ids.length]));
 const digest=sha({src:src.readTime,dst:dst.readTime,out:[...out].sort((a,b)=>a[0]<b[0]?-1:1).map(([n,f])=>[n,canon(f)]),manifests,auth:authImport.map(u=>u.localId).sort()});
 return {out,manifests,rosterStep,authImport,hashConfig:hc,summary,byClass,blockers:blockers.obj(),held:held.obj(),notes:notes.obj(),details,digest,schoolUpdateTime:null};
}
function b64std(v,allowEmpty=false){
 if(typeof v!=='string'||v.toUpperCase()==='REDACTED')throw Error('missing');
 const raw=Buffer.from(v.replace(/-/g,'+').replace(/_/g,'/'),'base64');
 if(!raw.length&&!allowEmpty)throw Error('empty');
 return raw.toString('base64');
}
function authPayload(u){
 let claims={};try{claims=JSON.parse(u.customAttributes||'{}')}catch{return 'custom claims unreadable'}
 if(u.mfaInfo?.length||u.phoneNumber||u.tenantId||Object.keys(claims).length)return 'account has phone/MFA/claims (manual)';
 if((u.providerUserInfo??[]).some(x=>x.providerId!=='password'))return 'non-password sign-in (manual)';
 try{
  const h=b64std(u.passwordHash),s=b64std(u.salt);
  if(Buffer.from(h,'base64').length<16)return 'password hash missing';
  const o={localId:u.localId,email:u.email,passwordHash:h,salt:s,disabled:false,emailVerified:!!u.emailVerified};
  for(const k of ['displayName','photoUrl','createdAt','lastLoginAt'])if(u[k])o[k]=u[k];
  return o;
 }catch{return 'password hash missing'}
}
export function hashConfigBody(hc){
 return {hashAlgorithm:'SCRYPT',signerKey:b64std(hc.signerKey),saltSeparator:b64std(hc.saltSeparator??'',true),rounds:hc.rounds,memoryCost:hc.memoryCost};
}

// ---------- Encrypted backup (compatible with cloud-shell-encrypted-backup.py) ----------
export function seal(obj,pass){
 const raw=Buffer.from(JSON.stringify(obj));
 if(raw.length>MAX_BYTES)throw Error('Backup size limit');
 const salt=randomBytes(16),nonce=randomBytes(12),header=Buffer.concat([MAGIC,salt,nonce]);
 const key=scryptSync(pass,salt,32,SCRYPT),c=createCipheriv('aes-256-gcm',key,nonce);c.setAAD(header);
 return Buffer.concat([header,c.update(raw),c.final(),c.getAuthTag()]);
}
export function open(buf,pass){
 const n=MAGIC.length;
 if(buf.length<n+44||!buf.subarray(0,n).equals(MAGIC))throw Error('Invalid backup file');
 const key=scryptSync(pass,buf.subarray(n,n+16),32,SCRYPT),d=createDecipheriv('aes-256-gcm',key,buf.subarray(n+16,n+28));
 d.setAAD(buf.subarray(0,n+28));d.setAuthTag(buf.subarray(buf.length-16));
 try{return Buffer.concat([d.update(buf.subarray(n+28,buf.length-16)),d.final()])}catch{throw Error('Backup passphrase or file wrong')}
}

// ---------- Network (REST with the operator's gcloud credentials) ----------
export function makeClient({fetchImpl=globalThis.fetch,token}){
 let cached=null,at=0;
 const tok=()=>{if(!cached||Date.now()-at>35*60e3){cached=token();at=Date.now()}return cached};
 const readOnlySource=(method,url)=>method==='GET'||/:(listCollectionIds|batchGet)$/.test(url.split('?')[0]);
 return async function call(project,method,url,body,{retry=true}={}){
  if(![SOURCE,TARGET].includes(project))throw Error('Wrong project');
  if(project===SOURCE&&!readOnlySource(method,url))throw Error('V46 write blocked');
  for(let attempt=0;;attempt++){
   let r;
   try{
    r=await fetchImpl(url,{method,headers:{Authorization:'Bearer '+tok(),'x-goog-user-project':project,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(120e3)});
    if(r.status===200)return await r.json();
   }catch(e){
    // Network error or 2-minute timeout. Reads are retried; a write's outcome is unknown.
    if(!retry)throw Error('Write result unknown (network/timeout). Rerun: create-only resume will check what exists.');
    if(attempt<5){await new Promise(x=>setTimeout(x,2000*2**attempt));continue}
    throw Error('Network timeout after retries');
   }
   if(retry&&[429,500,503].includes(r.status)&&attempt<5){await new Promise(x=>setTimeout(x,1000*2**attempt));continue}
   let reason='';try{const j=await r.json();reason=String(j?.error?.status??'').replace(/[^A-Z_]/g,'')}catch{}
   throw Error('API HTTP '+r.status+(reason?' '+reason:''));
  }
 };
}
const enc1=path=>path.split('/').map(encodeURIComponent).join('/');
async function pool(items,n,fn){const res=new Array(items.length);let i=0;await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(i<items.length){const k=i++;res[k]=await fn(items[k])}}));return res}
async function pages(call,project,method,url,key,args,tokenKey='pageToken'){
 const out=[],seen=new Set();let a={...args};
 for(;;){
  const u=method==='GET'?url+'?'+new URLSearchParams(a):url;
  const r=await call(project,method,u,method==='GET'?undefined:a);
  out.push(...(r[key]??[]));
  const t=r.nextPageToken;if(!t)return out;
  if(seen.has(t)||seen.size>500)throw Error('Pagination safety');seen.add(t);a={...a,[tokenKey]:t};
 }
}
export async function snapshotProject(call,p,log){
 const users=await pages(call,p,'GET',IT+'v1/projects/'+p+'/accounts:batchGet','users',{maxResults:1000},'nextPageToken');
 if(new Set(users.map(u=>u.localId)).size!==users.length||users.length>5000)throw Error('Auth inventory duplicate or cap');
 const config=await call(p,'GET',IT+'admin/v2/projects/'+p+'/config');
 const hashConfig=config?.signIn?.hashConfig??config?.signIn?.email?.hashConfig??{};
 const readTime=new Date(Date.now()-30e3).toISOString();
 const docs=[],missing=[],counts={};let frontier=[root(p)],bytes=0;
 while(frontier.length){
  const found=await pool(frontier,8,async parent=>{
   const ids=await pages(call,p,'POST',FS+enc1(parent)+':listCollectionIds','collectionIds',{pageSize:100,readTime});
   const rows=[];
   for(const c of ids.sort()){
    if(!c||c.includes('/'))throw Error('Invalid collection ID');
    const path=parent+'/'+c;
    const list=await pages(call,p,'GET',FS+enc1(path),'documents',{pageSize:300,showMissing:'true',readTime});
    counts[path]=list.filter(d=>d.updateTime).length;
    rows.push(...list);
   }
   return rows;
  });
  frontier=[];
  for(const d of found.flat()){
   frontier.push(d.name);
   if(d.updateTime){docs.push({name:d.name,fields:d.fields??{},createTime:d.createTime,updateTime:d.updateTime});bytes+=JSON.stringify(d).length}
   else missing.push(d.name);
   if(docs.length+missing.length>MAX_DOCS||bytes>MAX_BYTES)throw Error('Snapshot size cap');
  }
  log(p+' DOCUMENTS SO FAR: '+docs.length);
 }
 docs.sort((a,b)=>a.name<b.name?-1:1);
 return {readTime,documents:docs,missingAncestors:missing.sort(),collectionCounts:counts,users,hashConfig};
}
async function batchGet(call,names,log){
 const res=new Map();
 for(let i=0;i<names.length;i+=100){
  const chunk=names.slice(i,i+100);
  if(log&&i%500===0)log('READING V47: '+i+' / '+names.length);
  const r=await call(TARGET,'POST',FS+root(TARGET)+':batchGet',{documents:chunk});
  for(const x of r){const n=x.found?.name??x.missing;if(!chunk.includes(n)||res.has(n))throw Error('Unexpected read identity');res.set(n,x.found?{fields:x.found.fields??{},updateTime:x.found.updateTime}:null)}
 }
 if(res.size!==names.length)throw Error('Incomplete read');
 return res;
}
async function commit(call,writes){
 const r=await call(TARGET,'POST',FS+root(TARGET)+':commit',{writes},{retry:false});
 if((r.writeResults??[]).length!==writes.length)throw Error('Incomplete commit');
}
function chunks(list){
 const out=[];let cur=[],size=0;
 for(const w of list){const b=Buffer.byteLength(JSON.stringify(w));if(cur.length===BATCH||size+b>3.5*1024*1024){out.push(cur);cur=[];size=0}cur.push(w);size+=b}
 if(cur.length)out.push(cur);return out;
}
const ORDER=[['school_settings','staff','classes','subjects','students'],['exams','mark_settings','marks','attendance','cdc_observations','cdc_serofero_indicators','user_roles'],['members','teacher_assignments']];
const collOf=n=>n.slice(BASE.length+1).split('/')[0];

// ---------- Main flow ----------
export async function run({call,ask,askHidden,log,writeBackup,repoRulesBlob,generatedPassphrase}){
 log('SMSS V46 -> V47 MIGRATION. V46 is read only. Nothing is written to V47 before '+CONFIRM+'.');
 let pass=generatedPassphrase??'';
 if(pass)log('Using generated backup passphrase (saved privately; not shown).');
 else for(let attempt=1;;attempt++){
  const a=await askHidden('New backup passphrase (16+ characters): ');
  if(a.length<16)log('Too short: '+a.length+' characters received. Need 16 or more.');
  else{const b=await askHidden('Type the same passphrase again: ');if(a===b){pass=a;break}log('The two entries differ ('+a.length+' and '+b.length+' characters).')}
  if(attempt>=5)throw Error('Passphrase not set');
 }
 // V47 Email/Password must be on before any Auth import.
 const tconf=await call(TARGET,'GET',IT+'admin/v2/projects/'+TARGET+'/config');
 const release=await call(TARGET,'GET','https://firebaserules.googleapis.com/v1/projects/'+TARGET+'/releases/cloud.firestore');
 const rs=await call(TARGET,'GET','https://firebaserules.googleapis.com/v1/'+release.rulesetName);
 const rb=Buffer.from(rs?.source?.files?.[0]?.content??'');
 const liveBlob=createHash('sha1').update('blob '+rb.length+'\0').update(rb).digest('hex');
 log('LIVE V47 RULES BLOB: '+liveBlob.slice(0,7)+(repoRulesBlob?(liveBlob===repoRulesBlob?' (matches this checkout v47/firestore.rules)':' (DIFFERENT from this checkout v47/firestore.rules — check branch)'):''));

 // 1) Encrypted backup of both projects
 log('\n[1] ENCRYPTED BACKUP');
 const backup={};
 for(const p of [SOURCE,TARGET]){backup[p]=await snapshotProject(call,p,log);log(p+': documents '+backup[p].documents.length+', accounts '+backup[p].users.length)}
 const sealed=seal(backup,pass),file=writeBackup(sealed);
 const reopened=open(readFileSync(file),pass);
 if(!reopened.equals(Buffer.from(JSON.stringify(backup))))throw Error('Backup reopen check failed');
 log('BACKUP: '+file);
 log('BACKUP SHA256: '+createHash('sha256').update(sealed).digest('hex'));
 log('BACKUP REOPEN CHECK: PASS');

 // 2) Dry-run
 log('\n[2] DRY-RUN (no writes)');
 const plan=buildPlan(backup);
 log('PLAN DIGEST: '+plan.digest.slice(0,16));
 log('collection: V46 -> V47 planned (subjects come from V46 class-subject rows)');
 for(const [c,x] of Object.entries(plan.summary))log('  '+c.padEnd(24)+String(x.v46??'-').padStart(6)+' -> '+String(x.planned).padStart(6));
 log('ACTIVE STUDENTS BY CLASS: '+JSON.stringify(plan.byClass));
 log('ROSTER MANIFESTS: '+(plan.rosterStep==='done'?'already ready':plan.manifests.length+' classes (ECD-12), mode -> ready'));
 log('AUTH IMPORT (old password): '+plan.authImport.length);
 if(Object.keys(plan.notes).length)log('NOTES: '+JSON.stringify(plan.notes,null,1));
 if(Object.keys(plan.held).length)log('NOT MIGRATED (review): '+JSON.stringify(plan.held,null,1));
 if(Object.keys(plan.blockers).length){log('BLOCKERS: '+JSON.stringify(plan.blockers,null,1));throw Error('Blockers found; zero writes')}
 if(plan.authImport.length&&tconf?.signIn?.email?.enabled!==true)throw Error('V47 Email/Password sign-in is not enabled; zero writes');

 // Live create-only state check (resume support)
 const names=[...plan.out.keys()];
 log('CHECKING CURRENT V47 STATE...');
 const live=await batchGet(call,[BASE,...names],log);
 const school=live.get(BASE);
 if(!school||dec(school.fields.id)!==SID||dec(school.fields.active)!==true)throw Error('V47 school not active');
 const missing=[],differ=new Tally();
 if(names.some(n=>!ORDER.flat().includes(collOf(n))))throw Error('Internal: unordered collection');
 if(plan.authImport.length>1000)throw Error('Too many accounts for one import');
 for(const n of names){const x=live.get(n);if(!x)missing.push(n);else if(!sameFields(x.fields,plan.out.get(n)))differ.add(collOf(n))}
 if(differ.size){log('CHANGED SINCE BACKUP: '+JSON.stringify(differ.obj()));throw Error('Existing V47 record differs; zero writes')}
 const usersNow=await pages(call,TARGET,'GET',IT+'v1/projects/'+TARGET+'/accounts:batchGet','users',{maxResults:1000},'nextPageToken');
 const nowUid=new Set(usersNow.map(u=>u.localId)),nowEmail=new Set(usersNow.map(u=>String(u.email).toLowerCase()));
 const authTodo=plan.authImport.filter(u=>!nowUid.has(u.localId));
 if(authTodo.some(u=>nowEmail.has(u.email.toLowerCase())))throw Error('V47 Auth changed since backup; zero writes');
 log('CREATE ONLY: '+missing.length+' documents; ALREADY IDENTICAL: '+(names.length-missing.length)+'; AUTH TO IMPORT: '+authTodo.length);
 log('Spark: about '+(missing.length+plan.manifests.length+1)+' writes and '+(2*names.length)+' reads on V47 today.');
 if((await ask('\nलेख्न '+CONFIRM+' टाइप गर्नुहोस् (अरू जे टाइप गरे पनि बन्द हुन्छ): ')).trim()!==CONFIRM){log('DRY-RUN ONLY. ZERO WRITES.');return {written:false,plan}}

 // 3) Create-only Firestore writes, group by group
 log('\n[3] WRITING (create-only)');
 const create=n=>({update:{name:n,fields:plan.out.get(n)},currentDocument:{exists:false}});
 let done=0;
 const writeGroup=async list=>{for(const batch of chunks(list.map(create))){await commit(call,batch);done+=batch.length;log('WRITTEN: '+done+' / '+missing.length)}};
 await writeGroup(missing.filter(n=>ORDER[0].includes(collOf(n))));
 if(plan.rosterStep==='create'){
  const fresh=(await batchGet(call,[BASE])).get(BASE);
  if((dec(fresh.fields.rosterManifestMode)??'legacy')!=='legacy')throw Error('Roster mode changed; stop');
  const writes=plan.manifests.map(m=>({update:{name:BASE+'/class_roster_manifests/'+m.classId,fields:encFields(m)},currentDocument:{exists:false}}));
  writes.push({update:{name:BASE,fields:{rosterManifestMode:S('ready')}},updateMask:{fieldPaths:['rosterManifestMode']},currentDocument:{updateTime:fresh.updateTime}});
  await commit(call,writes);
  log('ROSTER MANIFESTS: '+plan.manifests.length+' created; roster mode ready');
 }
 await writeGroup(missing.filter(n=>ORDER[1].includes(collOf(n))));

 // 4) Auth import (existing password hashes), then memberships/assignments
 log('\n[4] TEACHER/VIEWER ACCOUNTS');
 if(authTodo.length){
  const r=await call(TARGET,'POST',IT+'v1/projects/'+TARGET+'/accounts:batchCreate',{...hashConfigBody(plan.hashConfig),users:authTodo,sanityCheck:true,allowOverwrite:false},{retry:false});
  const errs=r.error??r.errors??[];
  if(errs.length)throw Error('Auth import errors: '+errs.length+' (no memberships written)');
  log('AUTH IMPORTED: '+authTodo.length);
 }
 await writeGroup(missing.filter(n=>ORDER[2].includes(collOf(n))));

 // 5) Verification and reconciliation
 log('\n[5] VERIFY');
 const after=await batchGet(call,[BASE,...names,...plan.manifests.map(m=>BASE+'/class_roster_manifests/'+m.classId)]);
 const bad=new Tally();
 for(const n of names){const x=after.get(n);if(!x||!sameFields(x.fields,plan.out.get(n)))bad.add(collOf(n))}
 for(const m of plan.manifests){const x=after.get(BASE+'/class_roster_manifests/'+m.classId);if(!x||!sameFields(x.fields,encFields(m)))bad.add('class_roster_manifests')}
 if(dec(after.get(BASE).fields.rosterManifestMode)!=='ready')bad.add('roster mode');
 const usersAfter=await pages(call,TARGET,'GET',IT+'v1/projects/'+TARGET+'/accounts:batchGet','users',{maxResults:1000},'nextPageToken');
 const ua=new Map(usersAfter.map(u=>[u.localId,u]));
 const authOk=plan.authImport.filter(u=>ua.get(u.localId)?.email===u.email&&!ua.get(u.localId).disabled).length;
 if(authOk!==plan.authImport.length)bad.add('auth');
 // V46 live re-read (counts + change detection only)
 const srcNow=new Map();
 for(const c of ['students','staff','classes','mark_settings','exams','marks','attendance','cdc_observations','cdc_serofero_indicators','user_roles','school_settings']){
  const list=await pages(call,SOURCE,'GET',FS+enc1(root(SOURCE)+'/'+c),'documents',{pageSize:300,'mask.fieldPaths':'smssCountOnly'});
  srcNow.set(c,list);
 }
 log('collection: V46 at backup / V46 now (new, changed, removed) / V47 planned / V47 verified');
 for(const [c,x] of Object.entries(plan.summary)){
  let delta='';
  if(srcNow.has(c)){
   const then=new Map(backup[SOURCE].documents.filter(d=>d.name.startsWith(root(SOURCE)+'/'+c+'/')&&d.name.split('/').length===7).map(d=>[d.name,d.updateTime]));
   const now=new Map(srcNow.get(c).map(d=>[d.name,d.updateTime]));
   const added=[...now.keys()].filter(k=>!then.has(k)).length,removed=[...then.keys()].filter(k=>!now.has(k)).length,changed=[...now].filter(([k,t])=>then.has(k)&&then.get(k)!==t).length;
   delta=String(then.size).padStart(6)+' /'+String(now.size).padStart(6)+' ('+added+','+changed+','+removed+')';
  }else delta='     - /     -';
  const ok=[...names].filter(n=>collOf(n)===c&&after.get(n)&&sameFields(after.get(n).fields,plan.out.get(n))).length;
  log('  '+c.padEnd(24)+delta+' / '+String(x.planned).padStart(6)+' / '+String(ok).padStart(6));
 }
 log('AUTH VERIFIED: '+authOk+' / '+plan.authImport.length);
 if(bad.size){log('VERIFY FAILED: '+JSON.stringify(bad.obj()));throw Error('Verification failed; rerun to resume (create-only)')}
 log('VERIFY: PASS. V46 WRITES: ZERO. EXISTING V47 OVERWRITES: ZERO.');
 log('If V46 shows new/changed records above (teachers kept working), rerun this script later: new records are added, changed ones stop the run for review.');
 return {written:true,plan};
}

// ---------- Cloud Shell entry ----------
function askLine(q){return new Promise(res=>{const rl=createInterface({input:process.stdin,output:process.stdout});rl.question(q,a=>{rl.close();res(a)})})}
function askHiddenTTY(q){
 return new Promise((res,rej)=>{
  const s=process.stdin;if(!s.isTTY)return rej(Error('Interactive terminal required'));
  process.stdout.write(q);s.setRawMode(true);s.resume();s.setEncoding('utf8');let v='';
  const on=chunk=>{
   // Drop bracketed-paste and other terminal escape sequences; show one * per character.
   const ch=chunk.replace(/\u001b\[[0-9;]*[~A-Za-z]/g,'');
   for(const c of ch){
    if(c==='\r'||c==='\n'){s.setRawMode(false);s.pause();s.off('data',on);process.stdout.write('\n');return res(v)}
    if(c==='\u0003'){s.setRawMode(false);s.pause();s.off('data',on);process.stdout.write('\n');return rej(Error('Cancelled'))}
    if(c==='\u007f'||c==='\b'){if(v.length){v=[...v].slice(0,-1).join('');process.stdout.write('\b \b')}}
    else if(c>=' '){v+=c;process.stdout.write('*')}
   }
  };
  s.on('data',on);
 });
}
function writeBackupFile(buf){
 const dir=join(homedir(),'smss-migration');
 mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
 const file=join(dir,'v46-v47-backup-'+new Date().toISOString().replace(/[-:]/g,'').replace(/\..*/,'')+'.enc');
 const fd=openSync(file,'wx',0o600);writeSync(fd,buf);fsyncSync(fd);closeSync(fd);
 if(lstatSync(file).mode&0o077)throw Error('Backup file not private');
 return file;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const main=async()=>{
  if(process.argv[2]==='--self-test'){const {selfTest}=await import('./test-cloud-shell-v46-to-v47-migrate.mjs');return selfTest()}
  if(process.env.CI||process.env.GITHUB_ACTIONS)throw Error('Owner Cloud Shell only; not in CI');
  const generate=process.argv[2]==='--generate-passphrase';
  if(process.argv.length>3||process.argv.length===3&&!generate)throw Error('Usage: node v47/diagnostics/cloud-shell-v46-to-v47-migrate.mjs [--generate-passphrase]');
  let generatedPassphrase;
  if(generate){
   // For terminals where typing a hidden passphrase does not work (e.g. phone remote control).
   const dir=join(homedir(),'smss-migration');mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
   generatedPassphrase=randomBytes(24).toString('base64url');
   const file=join(dir,'backup-passphrase-'+new Date().toISOString().replace(/[-:]/g,'').replace(/\..*/,'')+'.txt');
   const fd=openSync(file,'wx',0o600);writeSync(fd,generatedPassphrase+'\n');fsyncSync(fd);closeSync(fd);
   console.log('BACKUP PASSPHRASE SAVED (not shown): '+file);
   console.log('Keep a copy of that file somewhere safe; it is needed to open the backup.');
  }
  const rules=readFileSync(new URL('../firestore.rules',import.meta.url));
  const repoRulesBlob=createHash('sha1').update('blob '+rules.length+'\0').update(rules).digest('hex');
  const call=makeClient({token:()=>execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim()});
  await run({call,ask:askLine,askHidden:askHiddenTTY,log:x=>console.log(x),writeBackup:writeBackupFile,repoRulesBlob,generatedPassphrase});
 };
 main().catch(e=>{console.error('MIGRATION STOPPED: '+(e instanceof Error?e.message:'error'));process.exit(1)});
}
