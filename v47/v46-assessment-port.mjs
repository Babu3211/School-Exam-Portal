// Builds v47/v46-assessment.mjs from V46's own index.html: the Classes 1–5 assessment code, word for
// word. Only the short list below changes, and each change must match exactly once (or `times`).
// Run from the repository root: node v47/v46-assessment-port.mjs
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const FIRST='// Ordered national subjects. The last slot uses the school\'s local curriculum.\n';
const LAST='let iemisEntryGrid=null;\n';
const BRIDGE=['SmssIemisTransfer','classNoFromName','entrySubjectKey','auth','db','window','getById','marksStudents','currentSchoolSettings','currentUserRole','roleHas','isAdmin','rolePageAllowed','safeNoticeError','classTeacherNames',
 'ledgerSubjectsForClass','entryClassGroup','doc','collection','query','where','getDocs','getDocsFromServer','getDocFromServer','setDoc','serverTimestamp','runTransaction',
 'attendanceDigitsToEnglish','attendancePad','attendanceAdToBs','attendanceBsToAd','attendanceNepalTodayAD','setReadUnit','setLeaveGuard'];
export const CHANGES=Object.freeze([
 // The page lives inside a V47 view, so elements are looked up in that view.
 {from:'document.getElementById(',to:'getById(',times:9},
 {from:'globalThis.SmssIemisTransfer',to:'SmssIemisTransfer',times:3},
 {from:'window.loadCdcAssessmentPage=loadCdcAssessmentPage;\n',to:''},
 {from:'window.loadCdcDashboardOverview=loadCdcDashboardOverview;\nwindow.loadCdcReportHub=loadCdcReportHub;\n',to:'export {openCdcAssessment,loadCdcAssessmentPage,loadCdcReportHub};\n'},
 // Texts V47 stores may have up to 500 characters.
 {from:'maxlength="2000"',to:'maxlength="500"',times:2},
 {from:'remarks.maxLength=toolsMode?180:2000;',to:'remarks.maxLength=toolsMode?180:500;'},
 {from:"' remarks',item.toolsMode?180:2000)",to:"' remarks',item.toolsMode?180:500)"},
 // Whole-class work reads the chosen theme only, once for the class, to spare the daily read limit.
 {from:"let cursor=0;status.textContent='सुरक्षित अभिलेख पढ्दै…';",to:"setReadUnit(unit);let cursor=0;status.textContent='सुरक्षित अभिलेख पढ्दै…';"},
 {from:'await Promise.all(Array.from({length:Math.min(4,roster.length)},readWorker));',to:"try{await Promise.all(Array.from({length:Math.min(4,roster.length)},readWorker));}finally{setReadUnit('');}"},
 {from:"batchPrinting=true;dialog.inert=true;field('printAll').disabled=true;",to:"setReadUnit(unit);batchPrinting=true;dialog.inert=true;field('printAll').disabled=true;"},
 {from:"finally{\n      if(current()){\n        choose(original);",to:"finally{\n      setReadUnit('');\n      if(current()){\n        choose(original);"},
 // The owner wants one short word while something opens.
 {from:'विद्यार्थीको प्रतिवेदन लोड हुँदैछ…',to:'Loading…'},{from:'फाराम लोड हुँदै…',to:'Loading…',times:2},
 // V47 asks before the page is left with unsaved marks.
 {from:'  function matrixSource(){\n',to:'  if(!embedded)setLeaveGuard(allowMatrixChange);\n  function matrixSource(){\n'},
 // Owner's rule of 2026-12-27: subject names on the screen are in English. CDC's own printed forms keep their wording.
 {from:"const label = mode==='en' ? en : mode==='ne' ? ne : ne+' / '+en;",to:'const label = en;'},
 {from:"const mode=subjectLanguage(key);\n      const label = en;",to:'const label = en;'},
 {from:"put(['Class '+grade,mode==='ne'?ne:mode==='en'?en:ne+' / '+en,",to:"put(['Class '+grade,en,"},
 {from:"[key,subjectLanguage(key)==='ne'?ne:subjectLanguage(key)==='en'?en:ne+' / '+en]",to:'[key,en]'}
]);
export function portV46Assessment(html){
 const a=html.indexOf(FIRST),b=html.indexOf(LAST);
 if(a<0||b<a||html.indexOf(FIRST,a+1)>=0)throw Error('V46 assessment code not found');
 let code=html.slice(a,b).trimEnd()+'\n';
 for(const {from,to,times=1} of CHANGES){
  const n=code.split(from).length-1;
  if(n!==times)throw Error('Expected '+times+' × '+from.slice(0,60)+', found '+n);
  code=code.replaceAll(from,()=>to);
 }
 return '// GENERATED from V46 index.html by v46-assessment-port.mjs. Do not edit by hand.\n'
  +'import {'+BRIDGE.join(',')+"} from './v46-assessment-bridge.mjs';\n"+code;
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)
 await writeFile(new URL('./v46-assessment.mjs',import.meta.url),portV46Assessment(await readFile(new URL('../index.html',import.meta.url),'utf8')));
