// Explicitly requested editable preview, not an authorized Settings write.
// Carry existing school-defined first-term maxima; the V46 annual Theory
// reference is a suggested starting value only, never a limit or an approval.
import {iemisEntrySchema} from './iemis-entry.js';
import {iemisComponentKey} from './iemis-ledger.js';
import {prepareNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
export function laterTermSettingsForm({schoolId,classId,subject,first,examId}){
 if(!/^(?:[1-9]|10)$/.test(classId)||!['2nd','3rd','final'].includes(examId)||subject?.schoolId!==schoolId||subject.class!==classId||subject.active!==true||typeof subject.name!=='string'||!subject.name.trim())throw Error('Verified subject and later term required');
 const scope={schoolId,classId,subjectId:subject.id};
 if(!first||first.active!==true||first.schoolId!==schoolId||first.classId!==classId||first.subjectId!==subject.id||first.examId!=='1st'||first.id!==classId+'_'+subject.id+'_1st')throw Error('Verified first-term Settings required');
 const source=prepareNewSubjectExamSettings(first);
 const mapped=new Map();
 for(const c of source.components){const key=iemisComponentKey(c.name);if(!key||mapped.has(key))throw Error('Custom components need manual review');mapped.set(key,c)}
 const primary=Number(classId)<=5;
 const required=primary?['count','obtained']:['participation','practical','term'];
 if(mapped.size!==required.length||required.some(key=>!mapped.has(key)))throw Error('Custom components need manual review');
 if(primary&&(!Number.isSafeInteger(mapped.get('count').fullMarks)||mapped.get('obtained').fullMarks!==mapped.get('count').fullMarks*4))throw Error('Primary achievement structure needs manual review');
 const components=required.map(key=>({...mapped.get(key),...(key==='term'?{name:examId==='final'?'Total of Term':examId==='2nd'?'Second Term Examination':'Third Term Examination'}:{})}));
 if(!primary&&examId==='final'){
  const ref=iemisEntrySchema(classId,'annual',subject.name).find(c=>c.key==='theory');
  if(!ref||!Number.isFinite(ref.max))throw Error('Theory reference unavailable');
  let key='theory',n=1;while(components.some(c=>c.key===key))key='theory_'+n++;
  components.push({key,name:ref.name,fullMarks:ref.max});
 }
 return {settings:prepareNewSubjectExamSettings({...scope,examId,components}),theorySuggested:!primary&&examId==='final',requiresManualApproval:true,writeAuthorized:false};
}
