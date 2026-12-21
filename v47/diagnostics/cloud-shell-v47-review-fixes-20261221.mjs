// Owner-approved follow-up to the 2026-12-21 migration (school 300160003), create-only:
//  - First-term V47 settings for 5 primary subjects, from the learning-achievement
//    counts teachers saved with the V46 marks (full marks = count x 4).
//  - Class 4 "Hamro Serofero" subject (credit hour copied from Class 3 Hamro Serofero)
//    and its first-term setting (10 achievements), so the 20 migrated marks show in reports.
// Without --apply: preview only. Never updates or deletes.
import {execFileSync} from 'node:child_process';
import {prepareNewSubjectExamSettings} from '../create-subject-exam-settings.mjs';
import {subjectKey,subjectDocId,enc} from './cloud-shell-v46-to-v47-migrate.mjs';
const P='smss-exam-portal-v47',SID='300160003',apply=process.argv[2]==='--apply';
const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
const H={Authorization:'Bearer '+tok,'x-goog-user-project':P,'Content-Type':'application/json'};
const root=`projects/${P}/databases/(default)/documents`,base=`${root}/schools/${SID}`,api='https://firestore.googleapis.com/v1/';
const j=async(u,b)=>{const r=await fetch(api+u,{method:b?'POST':'GET',headers:H,body:b&&JSON.stringify(b),signal:AbortSignal.timeout(120e3)});if(r.status!==200)throw Error('HTTP '+r.status);return r.json()};
const subjects=((await j(base+'/subjects?pageSize=300')).documents??[]).map(d=>({id:d.name.split('/').pop(),cls:d.fields.class?.stringValue,name:d.fields.name?.stringValue,credit:d.fields.creditHour?.doubleValue??Number(d.fields.creditHour?.integerValue),f:d.fields}));
const find=(cls,name)=>{const m=subjects.filter(s=>s.cls===cls&&s.name===name);if(m.length!==1)throw Error('Subject not found exactly once: class '+cls+' '+name);return m[0]};
const docs=new Map();
// Class 4 Hamro Serofero subject
const c3=find('3','Hamro Serofero');
const hsId=subjectDocId('4',subjectKey('Hamro Serofero'));
if(subjects.some(s=>s.cls==='4'&&subjectKey(s.name)===subjectKey('Hamro Serofero')&&s.id!==hsId))throw Error('Another Class 4 Hamro Serofero exists');
docs.set(base+'/subjects/'+hsId,{schoolId:{stringValue:SID},class:{stringValue:'4'},name:{stringValue:'Hamro Serofero'},creditHour:{doubleValue:c3.credit},active:{booleanValue:true},sourceClassRecordIds:{arrayValue:{}},assessmentType:{stringValue:'learning-achievement'}});
const plan=[['4','Social Studies and Human Values Education',10],['4','अनिवार्य विज्ञान तथा प्रविधि',7],['4','Health, Physical and Creative Arts',29],['5','Social Studies and Human Values Education',10],['5','Health, Physical and Creative Arts',25],['4','Hamro Serofero',10]];
for(const [cls,name,n] of plan){
 const subjectId=cls==='4'&&name==='Hamro Serofero'?hsId:find(cls,name).id;
 const s=prepareNewSubjectExamSettings({schoolId:SID,classId:cls,subjectId,examId:'1st',components:[{key:'count',name:'No. of Learning Achievement',fullMarks:n},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:n*4}]});
 docs.set(base+'/mark_settings/'+s.id,Object.fromEntries(Object.entries({id:s.id,schoolId:s.schoolId,classId:s.classId,subjectId:s.subjectId,examId:s.examId,active:true,components:s.components.map(c=>({key:c.key,name:c.name,fullMarks:c.fullMarks}))}).map(([k,v])=>[k,enc(v)])));
 console.log('SETTING','class '+cls,name,'achievements',n,'full marks',n*4);
}
console.log('SUBJECT class 4 Hamro Serofero, credit hour',c3.credit,'(from class 3)');
const got=await j(root+':batchGet',{documents:[...docs.keys()]});
const existing=got.filter(x=>x.found).map(x=>x.found.name);
if(existing.length){console.log('ALREADY EXIST (kept, not overwritten):',existing.length)}
const todo=[...docs.keys()].filter(n=>!existing.includes(n));
console.log('TO CREATE:',todo.length);
if(!apply){console.log('PREVIEW ONLY. Run with --apply to create.');process.exit(0)}
if(todo.length){const r=await j(root+':commit',{writes:todo.map(n=>({update:{name:n,fields:docs.get(n)},currentDocument:{exists:false}}))});if((r.writeResults??[]).length!==todo.length)throw Error('Incomplete commit')}
const after=await j(root+':batchGet',{documents:[...docs.keys()]});
console.log('VERIFIED PRESENT:',after.filter(x=>x.found).length,'/',docs.size);
