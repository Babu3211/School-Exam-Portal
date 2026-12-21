// Read the canonical V46-shaped CDC evidence for one verified worksheet.
// This is a teacher-scoped entry reader, not the Admin/Viewer annual portfolio.
import {verifySchoolSession} from './verified-school-session.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {draftThemeSlots} from './primary-assessment-teacher-worksheet.mjs';
import {todayAssessmentDate2083} from './assessment-date-2083.mjs';

const stages=['regular','support'];
const millis=value=>typeof value?.toMillis==='function'?value.toMillis():Number(value?.seconds??0)*1000;
const latestFirst=(a,b)=>millis(b.createdAt)-millis(a.createdAt)||String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id));

export async function readCanonicalCdcWorksheet(args){
 const {db,api,auth,actor,model,studentId,themeIndex,stage,assertCurrent}=args;
 const schoolId=model?.schoolId,grade=String(model?.grade),admin=actor?.role==='school_admin'&&model?.entryOwnerRole==='school_admin';
 if(!db||!api||actor?.active!==true||actor.schoolId!==schoolId||!(actor.role==='teacher'||admin)||
    auth?.currentUser?.uid!==actor.uid||!model.students?.some(s=>s.id===studentId)||
    !['1','2','3','4','5'].includes(grade)||typeof assertCurrent!=='function')throw Error('Verified CDC worksheet reader scope required');
 const uid=actor.uid,role=actor.role;
 const check=()=>{assertCurrent();if(actor.uid!==uid||actor.role!==role||actor.active!==true||actor.schoolId!==schoolId||auth.currentUser?.uid!==uid)throw Error('CDC worksheet session changed')};
 const read=async path=>{check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null};
 const verify=async()=>{
  const member=await verifySchoolSession({schoolId,uid,readDocument:read});check();
  if(member.role!==role)throw Error('CDC worksheet role changed');
 };
 await verify();
 const [student,subject]=await Promise.all([
  read('schools/'+schoolId+'/students/'+studentId),read('schools/'+schoolId+'/subjects/'+model.subjectId)
 ]);
 if(student?.schoolId!==schoolId||student.class!==grade||student.active===false||
    subject?.schoolId!==schoolId||subject.class!==grade||subject.active!==true||subject.name!==model.subjectName)
  throw Error('Active school student and subject required');
 if(!admin){
  await verifyTeacherSubjectAssignment({db,api:{...api,getDoc:api.getDocFromServer},actor,schoolId,classId:grade,subjectId:model.subjectId,revalidate:verify});
 }
 const theme=model.themes?.[themeIndex];if(!theme)throw Error('Assessment theme unavailable');
 const slots=draftThemeSlots(model,themeIndex),binary=model.key==='serophero';
 if(binary&&!stages.includes(stage))throw Error('Serofero stage required');
 if(!binary&&stage!==undefined&&!stages.includes(stage))throw Error('Invalid assessment stage');
 const readCollection=async name=>{
  const q=api.query(api.collection(db,'schools',schoolId,name),
   api.where('schoolId','==',schoolId),api.where('studentId','==',studentId),api.where('academicYear','==','2083'),
   api.where('subjectId','==',model.subjectId),api.where('className','==',grade),api.where('section','==',String(student.section??'')),api.limit(2001));
  check();const snap=await api.getDocsFromServer(q);check();
  if(snap.docs.length>2000)throw Error('CDC worksheet history exceeds safe read limit');
  return snap.docs.map(doc=>({id:doc.id,...doc.data()}));
 };
 const ordinary=binary?[]:await readCollection('cdc_observations');
 const indicators=binary?await readCollection('cdc_serofero_indicators'):[];
 await verify();check();
 const ratings=Array(binary?slots.length*4:slots.length).fill('_'),dates=Array(slots.length).fill(''),notes=Array(slots.length).fill(''),methods=binary?undefined:Array(slots.length).fill(''),usedTools=binary?Array(slots.length*4).fill(''):undefined;
 if(binary){
  let offset=1;for(let i=0;i<themeIndex;i++)offset+=Number(model.themes[i]?.scoreBlocks??0);
  const byOutcome=new Map();
  for(const d of indicators.filter(d=>d.unit===theme.theme&&d.stage===stage).sort(latestFirst)){
   if(!byOutcome.has(d.outcomeId))byOutcome.set(d.outcomeId,d);
  }
  for(let i=0;i<slots.length;i++){
   const d=byOutcome.get('cdc2076-g'+grade+'-'+(offset+i));
   if(d&&Array.isArray(d.indicators)&&d.indicators.length===4){ratings.splice(i*4,4,...d.indicators.map(v=>v===true?'1':v===false?'0':'_'));dates[i]=d.date??'';if(Array.isArray(d.usedTools)&&d.usedTools.length===4)for(let j=0;j<4;j++)usedTools[i*4+j]=String(d.usedTools[j]??'');}
  }
 }else{
  const byTopic=new Map();
  for(const d of ordinary.filter(d=>d.unit===theme.theme&&(d.stage??'')===(stage??'')).sort(latestFirst)){
   if(!byTopic.has(d.topic))byTopic.set(d.topic,d);
  }
  for(let i=0;i<slots.length;i++){
   const d=byTopic.get(slots[i].sourceText?.title);
   if(d){ratings[i]=String(d.level);dates[i]=d.date??'';notes[i]=String(d.feedback??'');methods[i]=String(d.method??'');}
  }
 }
 const populated=dates.some(Boolean);
 const firstDate=dates.find(Boolean)||todayAssessmentDate2083();
 return Object.freeze({ratings:ratings.join(''),date:firstDate,rowDates:populated?dates.map(d=>d||firstDate).join(''):undefined,
  remarks:binary?undefined:notes.join('\n'),methods,usedTools,revision:populated?1:0,hasCanonicalRecords:populated});
}

// CDC "Summative Learning Achievement Assessment Record" for one student and one subject:
// every unit/theme with Number of Learning Achievements (NLA), Full Marks (NLA × 4), Obtained,
// Percentage and Grade, plus the Total. One read of the student's saved records for the subject.
// Per outcome the rating after additional support is used when given, otherwise the regular rating
// (the CDC form's own footer rule). Indicator-based Our Surroundings (Classes 1–3) is not included.
export async function readCanonicalCdcSubjectSummary({db,api,auth,actor,model,studentId,assertCurrent,gradeFor}){
 const schoolId=model?.schoolId,grade=String(model?.grade),admin=actor?.role==='school_admin'&&model?.entryOwnerRole==='school_admin';
 if(!db||!api||actor?.active!==true||actor.schoolId!==schoolId||!(actor.role==='teacher'||admin)||
    auth?.currentUser?.uid!==actor.uid||!model.students?.some(s=>s.id===studentId)||
    !['1','2','3','4','5'].includes(grade)||typeof assertCurrent!=='function'||typeof gradeFor!=='function')throw Error('Verified CDC worksheet reader scope required');
 if(model.key==='serophero')throw Error('Our Surroundings uses indicator blocks; use its own record');
 const uid=actor.uid,role=actor.role;
 const check=()=>{assertCurrent();if(actor.uid!==uid||actor.role!==role||actor.active!==true||actor.schoolId!==schoolId||auth.currentUser?.uid!==uid)throw Error('CDC worksheet session changed')};
 const read=async path=>{check();const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null};
 const verify=async()=>{const member=await verifySchoolSession({schoolId,uid,readDocument:read});check();if(member.role!==role)throw Error('CDC worksheet role changed')};
 await verify();
 const [student,subject]=await Promise.all([read('schools/'+schoolId+'/students/'+studentId),read('schools/'+schoolId+'/subjects/'+model.subjectId)]);
 if(student?.schoolId!==schoolId||student.class!==grade||student.active===false||subject?.schoolId!==schoolId||subject.class!==grade||subject.active!==true||subject.name!==model.subjectName)
  throw Error('Active school student and subject required');
 if(!admin)await verifyTeacherSubjectAssignment({db,api:{...api,getDoc:api.getDocFromServer},actor,schoolId,classId:grade,subjectId:model.subjectId,revalidate:verify});
 const q=api.query(api.collection(db,'schools',schoolId,'cdc_observations'),
  api.where('schoolId','==',schoolId),api.where('studentId','==',studentId),api.where('academicYear','==','2083'),
  api.where('subjectId','==',model.subjectId),api.where('className','==',grade),api.where('section','==',String(student.section??'')),api.limit(2001));
 check();const snap=await api.getDocsFromServer(q);check();
 if(snap.docs.length>2000)throw Error('CDC subject history exceeds safe read limit');
 const records=snap.docs.map(doc=>({id:doc.id,...doc.data()}));
 await verify();
 const units=[];let totalN=0,totalObtained=0,totalRated=0;
 (model.themes??[]).forEach((theme,i)=>{
  const slots=draftThemeSlots(model,i),n=slots.length;
  const latest=new Map();
  for(const d of records.filter(d=>d.unit===theme.theme).sort(latestFirst)){
   const key=d.topic+'|'+((d.stage??'')==='support'?'support':'regular');
   if(!latest.has(key))latest.set(key,d);
  }
  let obtained=0,rated=0;
  for(const slot of slots){
   const title=slot.sourceText?.title;const d=latest.get(title+'|support')??latest.get(title+'|regular');
   const level=Number(d?.level);if(Number.isInteger(level)&&level>=1&&level<=4){obtained+=level;rated++}
  }
  const complete=rated===n&&n>0;
  units.push(Object.freeze({number:i+1,name:slots[0]?.cdcReference?.unit??theme.theme,nla:n,fullMarks:n*4,obtained:rated?obtained:null,rated,
   percentage:rated?obtained/(4*rated)*100:null,complete,grade:complete?gradeFor(obtained,n):''}));
  totalN+=n;totalObtained+=obtained;totalRated+=rated;
 });
 const complete=totalRated===totalN&&totalN>0;
 return Object.freeze({units:Object.freeze(units),total:Object.freeze({nla:totalN,fullMarks:totalN*4,obtained:totalRated?totalObtained:null,rated:totalRated,
  percentage:totalRated?totalObtained/(4*totalRated)*100:null,complete,grade:complete?gradeFor(totalObtained,totalN):''}),
  studentName:String(student.nameEnglish??student.name??''),section:String(student.section??'')});
}
