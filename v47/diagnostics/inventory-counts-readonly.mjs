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
const only=Object.keys(copies).filter(id=>!seen[id]).length;
console.log('\nOld marks: '+oldMarks.size+' | in the copy: '+copied+' | only in the copy: '+only);
console.log('class | term | subject : old, filled, copied, changed after the copy, not copied, exam missing, exam differs, student missing');
for(const k of Object.keys(rows).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})))console.log(k+' : '+Object.values(rows[k]).join(', '));
console.log('\nREAD-ONLY: no write, delete or update call exists in this script.');
