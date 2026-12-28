// READ-ONLY. Compares the marks of the old portal with their copy: COUNTS by class, term and subject only.
// Never prints student names, emails, IDs, school codes or a mark (public CI logs).
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const admin=require('firebase-admin');
const {getFirestore}=require('firebase-admin/firestore');
function db(name,raw){
 if(!raw)throw Error(name+' credential missing');
 const cred=JSON.parse(raw);
 return getFirestore(admin.initializeApp({credential:admin.credential.cert(cred),projectId:cred.project_id},name));
}
const from=db('old',process.env.SOURCE_KEY),to=db('copy',process.env.TARGET_KEY);
const label=x=>String(x??'?').trim().slice(0,40);
const value=m=>JSON.stringify([m.isAbsent===true,(Array.isArray(m.scores)?m.scores:[]).map(s=>[s?.name??null,s?.fullMarks??null,s?.obtained??null]),m.totalObtained??null]);
const filled=m=>m.isAbsent===true||(Array.isArray(m.scores)&&m.scores.some(s=>s?.obtained!==null&&s?.obtained!==undefined&&s?.obtained!==''));
console.log('=== Old portal collections (documents) ===');
for(const c of await from.listCollections())console.log(String((await c.count().get()).data().count).padStart(6)+'  '+c.id);
const [oldMarks,oldExams,oldStudents,schools]=await Promise.all([from.collection('marks').get(),from.collection('exams').get(),from.collection('students').get(),to.collection('schools').listDocuments()]);
const copies={};let copied=0;
for(const s of schools)for(const d of (await s.collection('marks').get()).docs){copies[d.id]=d.data();copied++}
const exams={},students={};
for(const d of oldExams.docs)exams[d.id]=d.data();
for(const d of oldStudents.docs)students[d.id]=true;
const rows={};
const row=m=>rows[[label(m.className),label(m.termKey),label(m.subject)].join(' | ')]??={old:0,filled:0,copied:0,changed:0,notCopied:0,noExam:0,examDiffers:0,noStudent:0};
const seen={};
for(const d of oldMarks.docs){
 const m=d.data(),r=row(m),c=copies[d.id],e=exams[m.examId];seen[d.id]=true;
 r.old++;if(filled(m))r.filled++;
 if(!c)r.notCopied++;else{r.copied++;if(value(c)!==value(m))r.changed++}
 if(!e)r.noExam++;else if(String(e.className)!==String(m.className)||e.termKey!==m.termKey||String(e.academicYear)!==String(m.academicYear))r.examDiffers++;
 if(!students[m.studentId])r.noStudent++;
}
// Full marks set in the old portal, and marks kept in any other place of the copy (saved ledgers, drafts): counts only.
const settings=(await from.collection('mark_settings').get()).docs.map(d=>d.data());
console.log('\n=== Old full marks settings: class | term | subject ===');
for(const l of settings.map(m=>[label(m.className),label(m.termKey??exams[m.examId]?.termKey),label(m.subject)].join(' | ')).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})))console.log(l);
const size=x=>Array.isArray(x)?x.length:x&&typeof x==='object'?Object.keys(x).length:0;
let n=0;
for(const s of schools){
 n++;const names={};for(const d of (await s.collection('subjects').get()).docs)names[d.id]=d.data().name;
 for(const c of await s.listCollections()){
  if(!/mark|ledger|save|draft|staging|official/i.test(c.id)||['marks','mark_settings'].includes(c.id))continue;
  const docs=(await c.get()).docs;console.log('\n--- school '+n+' '+c.id+': '+docs.length);
  const seenRows={};
  for(const d of docs){const m=d.data(),k=[label(m.classId??m.class??m.draft?.classId),label(m.examId??m.term??m.draft?.examId),label(names[m.subjectId??m.draft?.subjectId]??'(subject name not found)')].join(' | ');const r=seenRows[k]??={docs:0,entries:0};r.docs++;r.entries+=size(m.draft?.entries??m.entries)}
  for(const k of Object.keys(seenRows).sort())console.log(k+' : '+seenRows[k].docs+' records, '+seenRows[k].entries+' students');
 }
}
console.log('\n=== Saved ledgers: class | term | subject | day | parts | rows, with a mark, absent ===');
for(const sch of schools){
 const names={};for(const d of (await sch.collection('subjects').get()).docs)names[d.id]=d.data().name;
 for(const d of (await sch.collection('spark_reviewed_class_saves').get()).docs){
  const m=d.data(),e=Array.isArray(m.draft?.entries)?m.draft.entries:Object.values(m.draft?.entries??{}),times=Object.keys(m).filter(k=>typeof m[k]?.toDate==='function').map(k=>k+' '+m[k].toDate().toISOString().slice(0,16));
  const last=d.updateTime.toDate().toISOString().slice(0,16),first=d.createTime.toDate().toISOString().slice(0,16);
  console.log([label(m.classId??m.draft?.classId),label(m.examId??m.draft?.examId),label(names[m.subjectId??m.draft?.subjectId]),first+' to '+last,(m.components??[]).map(c=>c.name+' '+c.fullMarks).join(' + '),e.length+', '+e.filter(x=>Object.values(x.values??{}).some(v=>Number(v)>0)).length+', '+e.filter(x=>x.isAbsent===true).length].join(' | '));
 }
}
const only=Object.keys(copies).filter(id=>!seen[id]).length;
console.log('\nOld marks: '+oldMarks.size+' | in the copy: '+copied+' | only in the copy: '+only);
console.log('class | term | subject : old, filled, copied, changed after the copy, not copied, exam missing, exam differs, student missing');
for(const k of Object.keys(rows).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})))console.log(k+' : '+Object.values(rows[k]).join(', '));
console.log('\nREAD-ONLY: no write, delete or update call exists in this script.');
