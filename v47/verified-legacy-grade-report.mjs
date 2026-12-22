import {electiveSlotForSubject} from './elective-roster-review.mjs';
// Authenticated, bounded V47 class report reader; never writes or publishes marks.
// Incompatible raw marks produce an explicit error rather than fabricated V46 GPA.
import {verifySchoolSession} from './verified-school-session.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {loadAllClassMarks} from './complete-class-marks-query.mjs';
import {prepareLegacyGradeReport,prepareIndividualLegacySheetReview,prepareHistoricalMarksInventory} from './legacy-grade-report-preview.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {resolveScopedReportExam} from './scoped-legacy-report-exam.mjs';
import {selectConfiguredLegacyReportSubjects,summarizeLegacyReportSubjectCoverage,filterLegacyReportMarksToConfiguredSubjects} from './legacy-grade-report-subject-scope.mjs';
// The existing preview requires a complete class × subject grid. A count
// mismatch explains the block, not which marks are absent or optional.
export function assertLegacyReportGridCount(students,subjects,records,subjectCoverage=[]){
 if(!Number.isSafeInteger(students)||students<1||students>1500||!Number.isSafeInteger(subjects)||subjects<1||subjects>30||!Number.isSafeInteger(records)||records<0||records>30000)throw Error('Invalid report inventory counts');
 const expected=students*subjects;
 const hasSubjectGaps=Array.isArray(subjectCoverage)&&subjectCoverage.some(row=>Number.isSafeInteger(row?.missing)&&row.missing>0);
 if(records!==expected||hasSubjectGaps){
  const error=Error('Complete class and subject marks required');
  error.code='smss/incomplete-legacy-grid';
  error.reportCounts=Object.freeze({students,subjects,records,expected,subjectCoverage:Object.freeze(subjectCoverage)});
  throw error;
 }
}
export async function loadVerifiedLegacyGradeReport({db,api,auth,actor,schoolId,classNo,term,selectedExamId=null,individualOnly=false,partialMarksOnly=false,partialOnIncomplete=false,readDocument,assertCurrent,onProgress=()=>{}}){
 validateSchoolId(schoolId);
 if(typeof assertCurrent!=='function'||typeof readDocument!=='function'||typeof onProgress!=='function')throw TypeError('Verified report callbacks required');
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor?.schoolId!==schoolId)throw Error('Verified school sign-in required');
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid)throw Error('Authentication changed during report load')};
 check();
 const before=await verifySchoolSession({schoolId,uid,readDocument});check();
 if(before.role!==actor.role)throw Error('School role changed');
 if(!/^(?:[1-9]|10)$/.test(String(classNo))||!['1st','2nd','3rd','final'].includes(term))throw Error('Only verified V46 IEMIS class and term preview supported');
 const school=await readDocument('schools/'+schoolId);check();
 if(!school||school.id!==schoolId||school.active!==true)throw Error('School inactive');
 const profile=await readDocument('schools/'+schoolId+'/school_settings/profile');check();
 if(profile&&profile.schoolId!==schoolId)throw Error('Cross-school profile blocked');
 // The logo saved in the school's own profile/branding/settings (never another school's).
 const safeLogo=v=>typeof v==='string'&&v.length<=900000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
 const logoOf=r=>r&&r.schoolId===schoolId?[r.logoDataUrl,r.schoolLogo,r.logo,r.schoolLogoDataUrl].find(safeLogo)??'':'';
 // The logo the School Admin chose in School Profile comes first.
 let logoDataUrl='';
 try{logoDataUrl=logoOf(await readDocument('schools/'+schoolId+'/login_branding/main'))}catch{}
 check();
 if(!logoDataUrl)logoDataUrl=logoOf(profile);
 for(const path of ['school_public_branding/main','school_settings/main']){
  if(logoDataUrl)break;
  try{logoDataUrl=logoOf(await readDocument('schools/'+schoolId+'/'+path))}catch{}
  check();
 }
 const branding={nameEnglish:profile?.nameEnglish||school.name,nameNepali:profile?.nameNepali||'',addressEnglish:profile?.addressEnglish||'',addressNepali:profile?.addressNepali||'',...(logoDataUrl?{logoDataUrl}:{})};
 // The roster and catalogue do not depend on each other. Complete and
 // validate both before reading marks; do not change report or grade logic.
 const [roster,response]=await Promise.all([
  loadCompleteClassRoster({db,api,actor,schoolId,classId:String(classNo)}),
  api.getDocs(api.query(api.collection(db,'schools',schoolId,'subjects'),
   api.where('class','==',String(classNo)),api.orderBy('__name__'),api.limit(31)))
 ]);check();
 onProgress('Full class roster: '+roster.count+' students');
 if(!Array.isArray(response?.docs)||response.docs.length<1||response.docs.length>30)throw Error('Complete class subject catalog unavailable or over 30 subjects');
 const registeredSubjects=response.docs.map(doc=>({...doc.data(),id:doc.id}));
 if(registeredSubjects.some(s=>s.schoolId!==schoolId||s.class!==String(classNo)))throw Error('Foreign or wrong-class subject');
 // Settings IDs are canonical: class_subjectId_term. Read only this
 // class/term's exact candidates; no broad settings scan or query index.
 const settingsDocs=(await Promise.all(registeredSubjects.filter(s=>s.active===true).map(async subject=>{
  const settingsId=String(classNo)+'_'+subject.id+'_'+term;
  const snap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'mark_settings',settingsId));check();
  return snap.exists()?{id:snap.id,data:snap.data()}:null;
 }))).filter(Boolean);
 const subjects=selectConfiguredLegacyReportSubjects({schoolId,classNo:String(classNo),term,registeredSubjects,settingsDocs});
 onProgress('Class subjects: '+subjects.length);
 const marks=await loadAllClassMarks({db,api,actor,schoolId,schoolClass:String(classNo),term,examId:selectedExamId,maxRecords:30000});check();
 const scoped=filterLegacyReportMarksToConfiguredSubjects({subjects,records:marks.records}),records=scoped.records;
 onProgress('Read-only V46-compatible marks: '+records.length+' configured records; '+scoped.excludedCount+' unconfigured records excluded');
 if(selectedExamId!==null&&records.some(r=>r.examId!==selectedExamId))throw Error('No matching records for selected exam');
 const examId=await resolveScopedReportExam({schoolId,classNo:String(classNo),term,records,readDocument,assertCurrent:check});check();
 const after=await verifySchoolSession({schoolId,uid,readDocument});check();
 if(after.role!==before.role)throw Error('School membership changed during report load');
 // Empty selections have no records whose exam identity could be resolved.
 // Report zero records without substituting another exam or producing a sheet.
 if(partialMarksOnly===true){
  if(individualOnly===true)throw Error('Conflicting historical review modes');
  if(selectedExamId!==null&&records.length&&examId!==selectedExamId)throw Error('No matching records for selected exam');
  const result=prepareHistoricalMarksInventory({schoolId,classNo:String(classNo),term,examId:selectedExamId??examId,students:roster.students,subjects,records});check();return result;
 }
 if(individualOnly===true){
  if(selectedExamId!==null&&records.length&&examId!==selectedExamId)throw Error('No matching records for selected exam');
  const result=prepareIndividualLegacySheetReview({schoolId,school:branding,classNo:String(classNo),term,examId:selectedExamId??examId,students:roster.students,subjects,records});
  check();return result;
 }
 // The elective adapter independently requires the exact enrolled pairs,
 // not an unverified lower record count. Other classes keep the old gate.
 const elective=['9','10'].includes(String(classNo))&&subjects.some(s=>electiveSlotForSubject(s.name));
 if(selectedExamId!==null&&records.length&&examId!==selectedExamId)throw Error('No matching records for selected exam');
 // Only an explicitly enabled marks-only screen may show the verified
 // inventory on the exact incomplete-grid error, without rereading Firestore.
 if(!elective){
  try{assertLegacyReportGridCount(roster.count,subjects.length,records.length,summarizeLegacyReportSubjectCoverage({students:roster.students,subjects,records}))}
  catch(error){
   if(partialOnIncomplete!==true||error.code!=='smss/incomplete-legacy-grid')throw error;
   const result=prepareHistoricalMarksInventory({schoolId,classNo:String(classNo),term,examId:selectedExamId??examId,students:roster.students,subjects,records});check();return result;
  }
 }
 if(selectedExamId!==null&&examId!==selectedExamId)throw Error('No matching records for selected exam');
 const result=prepareLegacyGradeReport({schoolId,school:branding,classNo:String(classNo),term,examId,students:roster.students,subjects,records});
 check();
 return result;
}
