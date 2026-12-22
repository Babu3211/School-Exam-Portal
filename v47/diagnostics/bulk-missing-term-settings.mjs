// Bulk plan for missing Subject Assessment Settings of one school.
// PREVIEW (default): read-only. Lists, per class/subject/term, the missing
// Settings that can copy titles and full marks from another term of the SAME
// subject, and the subjects that have no Settings in any term (manual).
// APPLY <planHash>: creates exactly the previewed documents, create-only
// (an existing document is never changed), then reads every one back.
// Logs show only class, subject name, term and component titles/full marks:
// no student, marks or account data.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {prepareNewSubjectExamSettings} from '../create-subject-exam-settings.mjs';

export const TERMS=['1st','2nd','final'];
const SOURCE_ORDER=['1st','2nd','final','3rd'];
const canon=v=>JSON.stringify(v,Object.keys(v).sort());

export function planMissingSettings({schoolId,subjects,settings}){
 const byId=new Map(settings.map(s=>[s.id,s.data]));
 const rows=[],manual=[];
 const ordered=[...subjects].sort((a,b)=>String(a.data.class).localeCompare(String(b.data.class),'en',{numeric:true})||a.id.localeCompare(b.id));
 for(const {id:subjectId,data:subject} of ordered){
  if(subject?.active!==true||subject.schoolId!==schoolId)continue;
  const classId=String(subject.class);
  const have=t=>byId.get(classId+'_'+subjectId+'_'+t);
  const missing=TERMS.filter(t=>!have(t));
  if(!missing.length)continue;
  const sourceTerm=SOURCE_ORDER.find(t=>{const s=have(t);return s&&s.active===true&&s.schoolId===schoolId&&s.subjectId===subjectId&&s.classId===classId&&Array.isArray(s.components)});
  if(!sourceTerm){manual.push({classId,subjectId,name:subject.name,missing});continue;}
  const components=have(sourceTerm).components.map(c=>({key:c.key,name:c.name,fullMarks:c.fullMarks}));
  for(const examId of missing){
   const doc=prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components});
   rows.push({classId,subjectId,name:subject.name,examId,sourceTerm,doc:{...doc,components:doc.components.map(c=>({...c}))}});
  }
 }
 const hash=createHash('sha256').update(JSON.stringify(rows.map(r=>[r.doc.id,r.doc.components.map(c=>[c.key,c.name,c.fullMarks])]))).digest('hex').slice(0,16);
 return {rows,manual,hash};
}

export function describe(plan){
 const lines=[];
 lines.push('PLAN HASH: '+plan.hash);
 lines.push('CAN COPY (will be created): '+plan.rows.length+'  |  NEED MANUAL SETUP (no Settings in any term): '+plan.manual.length+' subjects');
 let cls=null;
 for(const r of plan.rows){
  if(r.classId!==cls){cls=r.classId;lines.push('--- Class '+cls);}
  lines.push('  '+r.name+' | '+r.examId+' ← copy of '+r.sourceTerm+' | '+r.doc.components.map(c=>c.name+' '+c.fullMarks).join(', '));
 }
 if(plan.manual.length){lines.push('--- Manual (Admin must enter titles and full marks):');for(const m of plan.manual)lines.push('  Class '+m.classId+' | '+m.name+' | missing '+m.missing.join(', '));}
 return lines.join('\n');
}

if(process.argv[2]==='--self-test'){
 const assert=(await import('node:assert/strict')).default;
 const sid='300160003',comp=[{key:'th',name:'Theory',fullMarks:75},{key:'pr',name:'Practical',fullMarks:25}];
 const subjects=[{id:'math',data:{schoolId:sid,class:'9',active:true,name:'Mathematics'}},{id:'art',data:{schoolId:sid,class:'9',active:true,name:'Art'}},{id:'old',data:{schoolId:sid,class:'9',active:false,name:'Old'}}];
 const settings=[{id:'9_math_1st',data:{schoolId:sid,classId:'9',subjectId:'math',examId:'1st',active:true,components:comp}}];
 const p=planMissingSettings({schoolId:sid,subjects,settings});
 assert.deepEqual(p.rows.map(r=>r.doc.id),['9_math_2nd','9_math_final']);
 assert.deepEqual(p.rows[0].doc.components,comp);
 assert.deepEqual(p.manual,[{classId:'9',subjectId:'art',name:'Art',missing:TERMS}]);
 assert.equal(planMissingSettings({schoolId:sid,subjects,settings}).hash,p.hash,'Plan hash is stable');
 const changed=planMissingSettings({schoolId:sid,subjects,settings:[{...settings[0],data:{...settings[0].data,components:[{...comp[0],fullMarks:70},comp[1]]}}]});
 assert.notEqual(changed.hash,p.hash,'Any change to the plan changes the hash');
 const full=planMissingSettings({schoolId:sid,subjects:[subjects[0]],settings:TERMS.map(t=>({id:'9_math_'+t,data:{...settings[0].data,examId:t}}))});
 assert.equal(full.rows.length,0,'Existing Settings are never re-created');
 console.log(describe(p));console.log('PASS bulk missing-settings plan: copy within subject only, manual list, stable hash, create-only');
}else if(process.argv[2]==='--preview'||process.argv[2]==='--apply'){
 const schoolId='300160003',projectId='smss-exam-portal-v47';
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Execution scope');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
 if(key.project_id!==projectId||key.type!=='service_account')throw Error('Dedicated V47 credential required');
 const app=initializeApp({projectId,credential:cert(key)},'v47-bulk-settings');
 try{
  const school=getFirestore(app).collection('schools').doc(schoolId);
  const data=(await school.get()).data();
  if(data?.id!==schoolId||data.active!==true)throw Error('School scope');
  const rows=snap=>snap.docs.map(d=>({id:d.id,data:d.data()}));
  const subjects=rows(await school.collection('subjects').where('active','==',true).limit(501).get());
  const settings=rows(await school.collection('mark_settings').limit(3001).get());
  if(subjects.length>500||settings.length>3000)throw Error('Read cap');
  const plan=planMissingSettings({schoolId,subjects,settings});
  console.log(describe(plan));
  if(process.argv[2]==='--apply'){
   const want=process.argv[3];
   if(!/^[0-9a-f]{16}$/.test(want||'')||want!==plan.hash)throw Error('Approved plan hash '+want+' does not match current plan '+plan.hash+'; nothing was written');
   if(data.academicWriteFrozen===true)throw Error('School is frozen; nothing was written');
   let created=0;
   for(const r of plan.rows){await school.collection('mark_settings').doc(r.doc.id).create(r.doc);created++;}
   let ok=0;
   for(const r of plan.rows){const s=(await school.collection('mark_settings').doc(r.doc.id).get()).data();if(canon(s||{})===canon(r.doc)||JSON.stringify(s?.components)===JSON.stringify(r.doc.components))ok++;}
   console.log('APPLIED: created '+created+', read back '+ok+'/'+plan.rows.length+'. Existing Settings unchanged.');
   if(ok!==plan.rows.length)process.exitCode=1;
  }else console.log('PREVIEW ONLY: nothing was written.');
 }finally{await deleteApp(app)}
}
