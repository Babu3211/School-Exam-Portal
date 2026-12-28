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
const day=t=>{try{return t.toDate().toISOString()}catch{return '?'}};
console.log('\n=== Kept copies of every Save, and teacher drafts: class | term | subject | first to last | saves | students, with a mark ===');
for(const sch of schools){
 const names={};for(const d of (await sch.collection('subjects').get()).docs)names[d.id]=d.data().name+(d.data().active===false?' (inactive)':'');
 const groups={};
 const take=(kind,d,m)=>{const k=[kind,label(m.classId),label(m.examId),label(names[m.subjectId]??'(subject deleted)')].join(' | '),e=Array.isArray(m.entries)?m.entries:Object.values(m.entries??{}),t=d.createTime.toDate().toISOString().slice(0,16),g=groups[k]??={from:t,to:t,n:0,rows:0,marked:0};
  g.n++;if(t<g.from)g.from=t;if(t>g.to)g.to=t;g.rows=Math.max(g.rows,e.length);g.marked=Math.max(g.marked,e.filter(x=>Object.values(x.values??{}).some(v=>Number(v)>0)).length)};
 for(const p of await sch.collection('class_mark_draft_reviews').listDocuments())for(const d of (await p.collection('revisions').get()).docs)take('copy',d,d.data().draft??{});
 for(const p of await sch.collection('teacher_mark_drafts').listDocuments())for(const c of await p.listCollections())for(const d of (await c.get()).docs)take('teacher draft',d,d.data());
 for(const k of Object.keys(groups).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))){const g=groups[k];console.log(k+' | '+g.from+' to '+g.to+' | '+g.n+' | '+g.rows+', '+g.marked)}
 console.log('\n--- all collections ---');for(const c of await sch.listCollections())console.log(String((await c.count().get()).data().count).padStart(6)+'  '+c.id);
 const acts={};for(const d of (await sch.collection('audit_logs').get()).docs){const x=d.data();if(!['marks','subjects','exams'].includes(x.module)&&!/mark|subject|setting/i.test(String(x.action)+String(x.module)))continue;const k=[day(x.createdAt).slice(0,10),x.module,x.action].join(' | ');acts[k]=(acts[k]??0)+1}
 console.log('\n--- activity in the new portal ---');for(const k of Object.keys(acts).sort())console.log(k+' : '+acts[k]);
}
const only=Object.keys(copies).filter(id=>!seen[id]).length;
console.log('\nOld marks: '+oldMarks.size+' | in the copy: '+copied+' | only in the copy: '+only);
console.log('class | term | subject : old, filled, copied, changed after the copy, not copied, exam missing, exam differs, student missing');
for(const k of Object.keys(rows).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})))console.log(k+' : '+Object.values(rows[k]).join(', '));
console.log('\nREAD-ONLY: no write, delete or update call exists in this script.');
