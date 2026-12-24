import {cdcLowerMathComparison} from './primary-assessment-cdc-lower-math-comparison.mjs';
import {cdcUpperHealthComparison} from './primary-assessment-cdc-upper-health.mjs';
import {cdcUpperScienceComparison} from './primary-assessment-cdc-upper-science.mjs';
import {cdcUpperSocialComparison} from './primary-assessment-cdc-upper-social.mjs';
import {cdcUpperMathComparison} from './primary-assessment-cdc-upper-math.mjs';
import {cdcUpperNepaliComparison} from './primary-assessment-cdc-upper-nepali.mjs';
import {cdcGrade5EnglishComparison} from './primary-assessment-cdc-grade5-english.mjs';
import {cdcGrade4EnglishComparison} from './primary-assessment-cdc-grade4-english.mjs';
// Teacher assessment worksheet: verified assignment and source counts only.
// Never writes observations, assigns privileges, or claims official form parity.
import {readLocalAssessmentSource} from './primary-assessment-local-source.mjs';
import {v46SeroferoThemeRows} from './primary-assessment-v46-serofero-text.mjs';
import {v46LanguageHealthThemeRows} from './primary-assessment-v46-language-health-text.mjs';
import {v46SocialThemeRows} from './primary-assessment-v46-social-text.mjs';
import {v46ScienceThemeRows} from './primary-assessment-v46-science-text.mjs';
import {v46MathThemeRows} from './primary-assessment-v46-math-text.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {assessmentThemeReference} from './primary-assessment-reference.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';

const aliases={
 nepali:['nepali','नेपाली','नेपाली भाषा','Nepali Language'],english:['english','अंग्रेजी','अङ्ग्रेजी','अङ्ग्रेजी भाषा','अंग्रेजी भाषा','English Language'],mathematics:['mathematics','math','गणित'],
 serophero:['our surroundings','serophero','serofero','hamro sero fero','hamro serofero','hamro serophero','हाम्रो सेरोफेरो','हाम्रो सेरो फेरो','सेरोफेरो'],
 science:['science','science and technology','science & technology','विज्ञान','विज्ञान तथा प्रविधि'],
 socialstudies:['social studies','social studies and human values education','social studies & human value education','सामाजिक अध्ययन','सामाजिक अध्ययन तथा मानव मूल्य शिक्षा','सामाजिक अध्ययन तथा मानवमूल्य शिक्षा'],
 healthphysicalcreativeart:['health physical & creative art','health physical education and creative arts','health physical education and creative art','health physical and creative arts','स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला','स्वास्थ्य शारीरिक शिक्षा तथा सिर्जनात्मक कला'],
 hamrodhunibeshi:['mother tongue or local subject','local subject','hamro dhuni beshi','hamro dhunibeshi','hamro dhunibesi','हाम्रो धुनीबेँसी','हाम्रो धुनीबेशी','हाम्रो धुनिबेँशी','हाम्रो धुनिवेशी','हाम्रो धुनिबेशी','हाम्रो धुनिबेसी','स्थानीय विषय','स्थानीय','local','Our Dhunibesi','Our Dhunibeshi','मातृभाषा','मातृभाषा वा स्थानीय विषय','मातृभाषा/स्थानीय विषय','मातृभाषा / स्थानीय विषय','मातृभाषा वा स्थानीय विषय वा अन्य','mother tongue or local subject or other']
};
const norm=s=>String(s??'').normalize('NFC').toLowerCase().replace(/[(),،–-]/g,' ').replace(/\s+/g,' ').trim();
export function primarySubjectKey(name){
 const n=norm(name);
 return Object.keys(aliases).find(k=>aliases[k].some(v=>norm(v)===n))??null;
}
function scope(args){
 const {actor,schoolId,grade,assertCurrent,api,db}=args;
 if(actor?.active!==true||actor.role!=='teacher'||actor.schoolId!==schoolId||!['1','2','3','4','5'].includes(grade)||typeof assertCurrent!=='function')throw Error('Verified primary teacher required');
 const uid=actor.uid;
 const check=()=>{assertCurrent();if(actor.uid!==uid||actor.role!=='teacher'||actor.active!==true||actor.schoolId!==schoolId)throw Error('Teacher scope changed')};
 const verify=async()=>{check();const member=await verifySchoolSession({schoolId,uid,readDocument:async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return s.exists()?s.data():null}});check();if(member.role!=='teacher')throw Error('Teacher membership changed')};
 return {check,verify};
}
export async function loadAssignedPrimarySubjects(args){
 const {actor,schoolId,grade,db,api,catalogue}=args;
 const {check,verify}=scope(args);
 await verify();
 const subjects=await readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:grade,assertCurrent:check});
 const duties=args.includeUnavailable?await readTeacherDashboardDuties({db,api,schoolId,uid:actor.uid,assertSession:check}):null;
 check();const assignedIds=duties?new Set(duties.filter(d=>d.classId===grade).map(d=>d.subjectId)):null;
 const out=[],eligible=[];
 for(const s of subjects){
  check();
  if(s.active!==true||assignedIds&&!assignedIds.has(s.id))continue;
  const key=primarySubjectKey(s.name);
  let sourceReady=false;
  if(key){try{const ref=assessmentThemeReference({catalogue,grade,subject:key});sourceReady=key==='hamrodhunibeshi'||ref.rows.length>0}catch{}}
  if(!sourceReady&&!args.includeUnavailable)continue;
  eligible.push({s,key,sourceReady});
 }
 // Fresh assignment lookups are independent. Bound simultaneous requests
 // and retain catalogue order, local curriculum checks and final verification.
 for(let offset=0;offset<eligible.length;offset+=4){
  check();
  const batch=await Promise.all(eligible.slice(offset,offset+4).map(async ({s,key,sourceReady})=>{
   check();
   if(assignedIds)return {s,key,sourceReady};
   const id=schoolId+':'+actor.uid+':'+grade+':'+s.id;
   const snap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'teacher_assignments',id));check();
   if(!snap.exists())return null;
   const a=snap.data();
   if(a?.schoolId!==schoolId||a.uid!==actor.uid||a.classId!==grade||a.subjectId!==s.id)throw Error('Assignment identity mismatch');
   return a.active===true?{s,key,sourceReady}:null;
  }));check();
  for(const item of batch){
   if(!item)continue;
   const {s,key}=item;let ready=item.sourceReady;
   if(ready&&key==='hamrodhunibeshi')ready=!!(await readLocalAssessmentSource({...args,subjectId:s.id}));
   check();if(!ready&&!args.includeUnavailable)continue;
   out.push(Object.freeze({id:s.id,name:s.name,key,...(args.includeUnavailable?{sourceReady:ready}:{})}));
  }
 }
 await verify();check();return Object.freeze(out);
}
export async function loadPrimaryTeacherWorksheet(args){
 const {actor,schoolId,grade,subjectId,db,api,catalogue}=args;
 const {check,verify}=scope(args);
 const verifyAssignment=()=>verifyTeacherSubjectAssignment({db,api:{...api,getDoc:api.getDocFromServer},actor,schoolId,classId:grade,subjectId,revalidate:verify});
 const assigned=await verifyAssignment();check();
 const key=primarySubjectKey(assigned.subjectName);
 if(!key)throw Error('Subject reference not verified');
 const ref=key==='hamrodhunibeshi'?await readLocalAssessmentSource(args):assessmentThemeReference({catalogue,grade,subject:key});
 if(!ref?.rows.length)throw Error('Theme reference unavailable');
 const roster=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId:grade,activeOnly:true});check();
 await verifyAssignment();check();
 return buildAssessmentWorksheet({schoolId,grade,subjectId,subjectName:assigned.subjectName,key,roster,ref});
}
// Admin entry uses its own private draft namespace, never a teacher identity.
function adminEntryScope(args){
 const {actor,schoolId,grade,db,api,assertCurrent}=args,uid=actor?.uid;
 if(actor?.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||!['1','2','3','4','5'].includes(grade)||typeof assertCurrent!=='function')throw Error('Verified School Admin required');
 const check=()=>{assertCurrent();if(actor.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('Admin worksheet scope changed')};
 const read=async path=>{check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null};
 const verify=async()=>{const member=await verifySchoolSession({schoolId,uid,readDocument:read});check();if(member.role!=='school_admin')throw Error('School Admin required')};
 return {check,read,verify};
}
export async function loadPrimaryEntrySubjects(args){
 if(args.actor?.role!=='school_admin')return loadAssignedPrimarySubjects(args);
 const {actor,schoolId,grade,db,api,catalogue}=args,{check,verify}=adminEntryScope(args);
 await verify();const subjects=await readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:grade,assertCurrent:check});check();
 const out=[];
 for(const s of subjects){
  if(s.active!==true)continue;
  const key=primarySubjectKey(s.name);let sourceReady=false;
  if(key==='hamrodhunibeshi')sourceReady=!!(await readLocalAssessmentSource({...args,subjectId:s.id,assertCurrent:check}));
  else if(key){try{sourceReady=assessmentThemeReference({catalogue,grade,subject:key}).rows.length>0}catch{}}
  check();if(sourceReady||args.includeUnavailable)out.push(Object.freeze({id:s.id,name:s.name,key,sourceReady}));
 }
 await verify();return Object.freeze(out);
}
export async function loadPrimaryEntryWorksheet(args){
 if(args.actor?.role!=='school_admin')return loadPrimaryTeacherWorksheet(args);
 const {actor,schoolId,grade,subjectId,db,api,catalogue}=args,{check,read,verify}=adminEntryScope(args);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(subjectId??''))throw Error('Invalid subject');
 await verify();const subject=await read('schools/'+schoolId+'/subjects/'+subjectId);
 if(subject?.schoolId!==schoolId||subject.class!==grade||subject.active!==true)throw Error('Active school subject required');
 const key=primarySubjectKey(subject.name);if(!key)throw Error('Subject reference not verified');
 const ref=key==='hamrodhunibeshi'?await readLocalAssessmentSource({...args,assertCurrent:check}):assessmentThemeReference({catalogue,grade,subject:key});
 if(!ref?.rows.length)throw Error('Theme reference unavailable');
 // A report for one selected student should not fetch the entire class roster.
 let roster;
 if(args.studentId!==undefined){
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(args.studentId??''))throw Error('Invalid student');
  const student=await read('schools/'+schoolId+'/students/'+args.studentId);
  if(student?.schoolId!==schoolId||student.class!==grade||student.active===false)throw Error('Active school student required');
  roster={students:[{...student,id:args.studentId}]};
 }else roster=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId:grade,activeOnly:true,assertCurrent:check});
 check();await verify();
 return Object.freeze({...buildAssessmentWorksheet({schoolId,grade,subjectId,subjectName:subject.name,key,roster,ref}),entryOwnerRole:'school_admin'});
}
export function buildAssessmentWorksheet({schoolId,grade,subjectId,subjectName,key,roster,ref}){
 return Object.freeze({schoolId,grade,subjectId,subjectName,key,students:Object.freeze(roster.students.map(s=>Object.freeze({id:s.id,name:String(s.nameEnglish??s.name??s.id),section:String(s.section??'')}))),themes:Object.freeze(ref.rows.map(r=>Object.freeze({theme:r.theme,en:r.en,count:r.count,fullMarks:r.fullMarks,scoreBlocks:r.scoreBlocks,sourceUrl:r.sourceUrl,alternateSourceUrl:r.alternateSourceUrl,alternateSourcePage:r.alternateSourcePage,alternateSourceEndPage:r.alternateSourceEndPage,sourceCountNote:r.sourceCountNote,status:r.status,sourceRows:key==='mathematics'&&['4','5'].includes(grade)?v46MathThemeRows(grade,r.theme,r.count):key==='science'&&['4','5'].includes(grade)?v46ScienceThemeRows(grade,r.theme,r.count):key==='socialstudies'&&['4','5'].includes(grade)?v46SocialThemeRows(grade,r.theme,r.count):['nepali','english','healthphysicalcreativeart'].includes(key)&&['4','5'].includes(grade)?v46LanguageHealthThemeRows(grade,key,r.theme,r.count):key==='serophero'?v46SeroferoThemeRows(grade,r.theme,r.scoreBlocks):r.sourceRows??null}))),writeAuthorized:false,officialAssessmentApproved:false});
}
export async function loadAdminAssessmentWorksheet({actor,schoolId,grade,subjectId,studentId,teacherUid,db,api,catalogue,assertCurrent}){
 const segment=/^[A-Za-z0-9_-]{1,128}$/;
 if(actor?.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||!['1','2','3','4','5'].includes(grade)||![subjectId,studentId,teacherUid].every(v=>segment.test(v??''))||typeof assertCurrent!=='function')throw Error('Verified School Admin required');
 const uid=actor.uid;
 const check=()=>{assertCurrent();if(actor.uid!==uid||actor.role!=='school_admin'||actor.schoolId!==schoolId||actor.active!==true)throw Error('Review scope changed')};
 const read=async path=>{check();const s=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return s.exists()?s.data():null};
 const verify=async()=>{const member=await verifySchoolSession({schoolId,uid,readDocument:read});if(member.role!=='school_admin')throw Error('School Admin required');check()};
 await verify();const root='schools/'+schoolId;
 const [teacher,assignment,subject,student]=await Promise.all([read(root+'/members/'+teacherUid),read(root+'/teacher_assignments/'+[schoolId,teacherUid,grade,subjectId].join(':')),read(root+'/subjects/'+subjectId),read(root+'/students/'+studentId)]);
 if(teacher?.uid!==teacherUid||teacher.schoolId!==schoolId||teacher.role!=='teacher'||teacher.active!==true||assignment?.schoolId!==schoolId||assignment.uid!==teacherUid||assignment.classId!==grade||assignment.subjectId!==subjectId||assignment.active!==true||subject?.schoolId!==schoolId||subject.class!==grade||subject.active!==true||student?.schoolId!==schoolId||student.class!==grade||student.active===false)throw Error('Active assigned teacher, subject and student required');
 const key=primarySubjectKey(subject.name),ref=key==='hamrodhunibeshi'?await readLocalAssessmentSource({actor,schoolId,grade,subjectId,db,api,assertCurrent:check}):assessmentThemeReference({catalogue,grade,subject:key});if(!ref?.rows.length)throw Error('Theme reference unavailable');
 await verify();return buildAssessmentWorksheet({schoolId,grade,subjectId,subjectName:subject.name,key,roster:{students:[{...student,id:studentId}]},ref});
}
export function draftThemeSlots(model,themeIndex){
 if(model?.writeAuthorized!==false||model.officialAssessmentApproved!==false||!Number.isInteger(themeIndex))throw Error('Unverified worksheet');
 const theme=model.themes?.[themeIndex];if(!theme)throw Error('Theme unavailable');
 const indicators=model.key==='serophero';
 const n=indicators?theme.scoreBlocks:theme.count;
 if(!Number.isInteger(n)||n<1||n>500||theme.fullMarks!==n*4)throw Error('Invalid worksheet denominator');
 return Object.freeze(Array.from({length:n},(_,i)=>Object.freeze({number:i+1,min:indicators?0:1,max:4,indicatorBlock:indicators,...(theme.sourceRows?.length===n?{sourceText:theme.sourceRows[i],...cdcSourceComparison(model,theme,i)}:{})})));
}

function cdcSourceComparison(model,theme,index){
 const ref=cdcGrade4EnglishComparison(model,theme,index)??cdcGrade5EnglishComparison(model,theme,index)??cdcUpperNepaliComparison(model,theme,index)??cdcUpperMathComparison(model,theme,index)??cdcUpperSocialComparison(model,theme,index)??cdcUpperScienceComparison(model,theme,index)??cdcUpperHealthComparison(model,theme,index)??cdcLowerMathComparison(model,theme,index);
 return ref?{cdcReference:ref}:{};
}
