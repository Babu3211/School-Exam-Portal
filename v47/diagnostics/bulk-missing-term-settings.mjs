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
import {laterTermSettingsForm} from '../later-term-settings-form.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';

export const TERMS=['1st','2nd','final'];
const SOURCE_ORDER=['1st','2nd','final','3rd'];
const canon=v=>JSON.stringify(v,Object.keys(v).sort());

export function planMissingSettings({schoolId,subjects,settings}){
 const byId=new Map(settings.map(s=>[s.id,s.data]));
 const rows=[],manual=[];
 const ordered=[...subjects].sort((a,b)=>String(a.data.class).localeCompare(String(b.data.class),'en',{numeric:true})||a.id.localeCompare(b.id));
 for(const {id:subjectId,data:subject} of ordered){
  if(subject?.active!==true||subject.schoolId!==schoolId)continue;
  const classId=String(subject.class),n=Number(classId);
  const have=t=>byId.get(classId+'_'+subjectId+'_'+t);
  const missing=TERMS.filter(t=>!have(t));
  if(!missing.length)continue;
  const first=have('1st');
  const add=(examId,doc,source)=>rows.push({classId,subjectId,name:subject.name,examId,sourceTerm:source,doc:{...doc,components:doc.components.map(c=>({...c}))}});
  if(first){
   // V46 rule: 2nd/Final keep this subject's own 1st-term maxima; Final term
   // column becomes "Total of Term" and Classes 6-10 add V46 TH (Theory).
   for(const examId of missing){
    try{add(examId,laterTermSettingsForm({schoolId,classId,subject:{...subject,id:subjectId},first,examId}).settings,'1st (V46 rule)')}
    catch(e){manual.push({classId,subjectId,name:subject.name,missing:[examId],reason:e.message})}
   }
   continue;
  }
  if(n>=6&&n<=10&&missing.length===TERMS.length){
   // No Settings at all: V46 IEMIS template for Classes 6-10.
   for(const [examId,term] of [['1st','first'],['2nd','second'],['final','annual']]){
    const components=iemisEntrySchema(classId,term,subject.name).map(c=>({key:c.key,name:c.name,fullMarks:c.max}));
    add(examId,prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components}),'V46 template');
   }
   continue;
  }
  manual.push({classId,subjectId,name:subject.name,missing,reason:n<=5?'Learning Achievement count for this subject must be entered by Admin':'Needs review'});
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
  lines.push('  '+r.name+' | '+r.examId+' ← '+r.sourceTerm+' | '+r.doc.components.map(c=>c.name+' '+c.fullMarks).join(', '));
 }
 if(plan.manual.length){lines.push('--- Manual (Admin must enter titles and full marks):');for(const m of plan.manual)lines.push('  Class '+m.classId+' | '+m.name+' | missing '+m.missing.join(', ')+' | '+m.reason);}
 return lines.join('\n');
}

if(process.argv[2]==='--self-test'){
 const assert=(await import('node:assert/strict')).default;
 const sid='300160003',mk=(cls,id,examId,components)=>({id:cls+'_'+id+'_'+examId,data:{id:cls+'_'+id+'_'+examId,schoolId:sid,classId:cls,subjectId:id,examId,active:true,components}});
 const sub=(cls,id,name)=>({id,data:{schoolId:sid,class:cls,active:true,name}});
 const subjects=[sub('7','math','Mathematics'),sub('9','eco','Economic'),sub('2','nep','Nepali'),sub('5','sci','Science'),sub('9','comp','Computer Science'),{id:'old',data:{schoolId:sid,class:'9',active:false,name:'Old'}}];
 const settings=[mk('7','math','1st',[{key:'participation',name:'Participation',fullMarks:4},{key:'practical',name:'Practical/Project',fullMarks:36},{key:'term',name:'First Term Examination',fullMarks:10}]),
  mk('2','nep','1st',[{key:'count',name:'No. of Learning Achievement',fullMarks:150},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:600}])];
 const p=planMissingSettings({schoolId:sid,subjects,settings}),get=id=>p.rows.find(r=>r.doc.id===id).doc.components.map(c=>c.name+' '+c.fullMarks).join(', ');
 assert.equal(get('7_math_2nd'),'Participation 4, Practical/Project 36, Second Term Examination 10');
 assert.equal(get('7_math_final'),'Participation 4, Practical/Project 36, Total of Term 10, TH (Theory) 50');
 assert.equal(get('2_nep_final'),'No. of Learning Achievement 150, Obtained Learning Achievement 600');
 assert.equal(get('9_eco_1st'),'Participation 3, Practical/Project 16, First Term Examination 6');
 assert.equal(get('9_eco_final'),'Participation 3, Practical/Project 16, Total of Term 6, TH (Theory) 75');
 assert.equal(get('9_comp_final'),'Participation 4, Practical/Project 36, Total of Term 10, TH (Theory) 50');
 assert.deepEqual(p.manual.map(m=>m.classId+'_'+m.subjectId),['5_sci'],'Class 1-5 subject without any Settings stays manual');
 assert.equal(planMissingSettings({schoolId:sid,subjects,settings}).hash,p.hash,'Plan hash is stable');
 const all=planMissingSettings({schoolId:sid,subjects,settings:[...settings,...p.rows.map(r=>({id:r.doc.id,data:r.doc}))]});
 assert.equal(all.rows.length,0,'Existing Settings are never re-created');
 console.log(describe(p));console.log('PASS bulk settings plan: V46 later-term rule, V46 6-10 template, primary manual, stable hash, create-only');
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
