// Marks Entry of a teacher: one subject with a fault must never hide the students of the others.
// Reading only. Every Save still passes its own full check and the Firestore Rules.
import {readElectiveSubjectRoster} from './elective-roster-display.mjs';
import {readElectiveManifest,verifyElectiveManifest} from './elective-roster-manifest.mjs';
import {neError} from './nepali-feedback.mjs';
// A fault of the subject's own records. Connection, login and permission failures carry a server code and stop the page.
export const subjectFault=e=>e instanceof Error&&(e.code===undefined||String(e.code).startsWith('smss/'));
const reasons={
 'smss/no-exam-settings':'पूर्णाङ्क (Assessment Settings) राखिएको छैन',
 'smss/duplicate-exam-settings':'पूर्णाङ्क (Assessment Settings) दोहोरो छ',
 'smss/elective-roster-stale':'विद्यार्थीको विषय सूची पुरानो छ। School Admin ले Marks Entry मा "Update Optional Lists" थिच्नुपर्छ',
 'smss/elective-roster-required':'विद्यार्थीको Optional Subject छान्न बाँकी छ',
};
export const subjectFaultText=e=>reasons[e?.code]??(e?.message==='Saved class is missing or stale'?'सुरक्षित अङ्क र अहिलेको पूर्णाङ्क मिलेनन्':neError(e).replace(/।\s*$/,''));
// Each reason once, with the subjects it closes.
export function closedText(closed){
 const by=new Map();for(const {name,reason} of closed)by.set(reason,[...(by.get(reason)??[]),name]);
 return [...by].map(([reason,names])=>names.join(', ')+' ('+reason+')').join('; ');
}
// Optional I/II of Classes 9/10 while some students have not chosen yet: those who chose this subject are shown, but only
// when the saved list names exactly them (the list every Save is checked against). openChoices = choices still to be made.
export async function readTeacherSubjectRoster({roster,...scope}){
 const elective=await readElectiveSubjectRoster({...scope,expectedStudentIds:roster.studentIds});
 if(!elective||elective.complete||!elective.count||roster.mode!=='ready')return elective;
 const {db,api,schoolId,classId,subjectId,assertCurrent}=scope;
 const list=await readElectiveManifest({db,api,schoolId,classId,subjectId});await assertCurrent();
 const ids=verifyElectiveManifest({schoolId,classId,subjectId,manifest:{schoolId,classId,version:roster.version,ids:roster.studentIds},elective:list});
 const chosen=[...elective.studentIds].sort();
 if(ids.length!==chosen.length||ids.some((id,i)=>id!==chosen[i]))throw Object.assign(Error('Optional subject list is out of date'),{code:'smss/elective-roster-stale'});
 return {...elective,complete:true,openChoices:elective.missingSelections+elective.unresolvedSelections};
}
