// Read-only elective enrollment review. Never authorize a subject-subset Draft
// until its manifest, rules and trusted publication contracts are implemented.
import {electiveSlotForSubject,reviewElectiveRosters,mayHaveSubjectList} from './elective-roster-review.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readUpperSubjectRoster} from './upper-subject-roster.mjs';
import {isUpperClass as upper} from './class-scope.mjs';
const relevant=classId=>['9','10'].includes(classId);
const sameIds=(a,b)=>{const left=[...a].sort(),right=[...b].sort();return left.length===right.length&&left.every((id,i)=>id===right[i])};
export function projectElectiveSubject({schoolId,classId,subjectId,students,subjects,expectedStudentIds}){
 if(!relevant(classId))return null;
 const subject=subjects.find(s=>s.id===subjectId);
 if(!subject||subject.active!==true||subject.schoolId!==schoolId||subject.class!==classId)throw Error('Active class subject missing');
 if(!electiveSlotForSubject(subject.name))return null;
 if(!Array.isArray(expectedStudentIds)||new Set(expectedStudentIds).size!==expectedStudentIds.length||!sameIds(students.map(s=>s.id),expectedStudentIds))throw Error('Class roster changed; review required');
 const review=reviewElectiveRosters({schoolId,classId,students,subjects:subjects.filter(s=>s.active===true)});
 const row=review.rows.find(s=>s.subjectId===subjectId);
 const ids=new Set(row.studentIds);
 return {students:students.filter(s=>ids.has(s.id)),studentIds:row.studentIds,count:row.count,classCount:review.summary.activeStudents,complete:review.summary.complete,missingSelections:review.summary.missingSelections,unresolvedSelections:review.summary.unmatchedSelections+review.summary.ambiguousSelections+review.summary.selectionWithoutSlot,writeAuthorized:false};
}
export async function readElectiveSubjectRoster({db,api,actor,schoolId,classId,subjectId,expectedStudentIds,assertCurrent}){
 if(!relevant(classId)&&!upper(classId))return null;
 await assertCurrent();
 const subjects=(await readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:()=>{}})).map(s=>({...s,schoolId,class:classId}));
 await assertCurrent();
 const subject=subjects.find(s=>s.id===subjectId);
 if(!subject||subject.active!==true)throw Error('Active class subject missing');
 if(mayHaveSubjectList(classId,subject.name)){
  // No saved list means the whole class takes the subject.
  const chosen=await readUpperSubjectRoster({db,api,schoolId,classId,subjectId});await assertCurrent();
  if(!chosen)return null;
  const roster=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId,activeOnly:true,maxStudents:1500});await assertCurrent();
  if(!sameIds(roster.studentIds,expectedStudentIds))throw Error('Class roster changed; review required');
  const ids=new Set(chosen),students=roster.students.filter(s=>ids.has(s.id)),studentIds=roster.studentIds.filter(id=>ids.has(id));
  return {students,studentIds,count:studentIds.length,classCount:roster.count,complete:true,missingSelections:0,unresolvedSelections:0,writeAuthorized:false};
 }
 // A compact names-only manifest cannot supply optionalSubject1/2.
 const roster=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId,maxStudents:1500});
 await assertCurrent();
 return projectElectiveSubject({schoolId,classId,subjectId,students:roster.students,subjects,expectedStudentIds});
}
export function electiveReviewNotice(result){
 return result.count+' / '+result.classCount+' विद्यार्थीको ऐच्छिक विषय पुष्टि भयो। '+(result.complete?'':'छुटेका '+result.missingSelections+' र नमिलेका '+result.unresolvedSelections+' विषय छनोट अझै समीक्षा गर्नुपर्छ। ')+'सूची हेर्न मात्र मिल्छ। ऐच्छिक विषयको सुरक्षित मस्यौदा तथा प्रकाशन अझै सक्रिय छैन।';
}
export function assertFullClassReportEnrollment({schoolId,classId,students,subjects,configuredSubjects}){
 if(!relevant(classId)||!configuredSubjects.some(s=>electiveSlotForSubject(s.name)))return;
 const review=reviewElectiveRosters({schoolId,classId,students,subjects:subjects.filter(s=>s.active===true)});
 const configured=new Set(configuredSubjects.map(s=>s.id));
 if(!review.summary.complete||review.rows.some(s=>configured.has(s.subjectId)&&s.slot&&s.count!==review.summary.activeStudents))throw Object.assign(Error('Elective report requires verified subject-specific roster'),{code:'smss/elective-roster-required'});
}

// Only a complete ready-mode class may enter the new elective private-Draft
// route. Legacy-mode and unresolved selections retain read-only protection.
export function selectSubjectDraftRoster(roster,elective){
 if(!elective)return roster;
 if(roster.mode!=='ready'||!elective.complete||!elective.count)throw Object.assign(Error('Elective Draft requires verified subject-specific roster'),{code:'smss/elective-roster-required'});
 return {...roster,students:elective.students,studentIds:elective.studentIds,count:elective.count,elective:true};
}
export function subjectDraftLoadedContext(roster,settings){
 if(roster.mode!=='ready')return null;
 return {rosterVersion:roster.version,components:structuredClone(settings.components),...(roster.elective?{electiveStudentIds:[...roster.studentIds]}:{})};
}

export async function refreshSubjectDraftRoster({roster,assertCurrent=()=>{},...scope}){
 const elective=await readElectiveSubjectRoster({...scope,expectedStudentIds:roster.studentIds,assertCurrent});
 return selectSubjectDraftRoster(roster,elective);
}

// Pure report enrollment: all configured subject rows must be based on the
// verified full active catalogue, never on a subset inferred from marks.
// upperRosters (Classes 9–12): subject id -> chosen student ids; a subject without a list is taken by the whole class.
// openChoices (saved ledgers and Grade Sheets): a student whose optional subject is not chosen yet does not
// close the class. They stand in every subject of that group without marks ('—'), so their result stays incomplete.
export function configuredReportEnrollment({schoolId,classId,students,subjects,registeredSubjects=subjects,upperRosters=null,openChoices=false}){
 const ids=students.map(s=>s.id).sort(),result=new Map(subjects.map(s=>[s.id,ids]));
 for(const s of subjects){const chosen=mayHaveSubjectList(classId,s.name)&&upperRosters?.get(s.id);if(chosen){const set=new Set(chosen);result.set(s.id,ids.filter(id=>set.has(id)))}}
 if(upper(classId))return result;
 if(!['9','10'].includes(classId)||!subjects.some(s=>electiveSlotForSubject(s.name)))return result;
 const active=registeredSubjects.filter(s=>s.active===true);
 const review=reviewElectiveRosters({schoolId,classId,students,subjects:active});
 const fail=()=>Object.assign(Error('Elective report requires verified subject-specific roster'),{code:'smss/elective-roster-required'});
 if(!openChoices&&!review.summary.complete||review.summary.activeStudents!==students.length)throw fail();
 const undecided=openChoices?undecidedElectiveStudents(review,students.map(s=>s.id)):null;
 for(const sub of subjects){
  const row=review.rows.find(r=>r.subjectId===sub.id);
  if(!row||row.name!==sub.name||!openChoices&&!row.count)throw fail();
  if(!row.slot)continue;
  result.set(sub.id,undecided?.get(row.slot).size?[...row.studentIds,...undecided.get(row.slot)].sort():row.studentIds);
 }
 return result;
}
// Class 9/10 students without a (known) choice, by optional group: they are on no list of that group.
export function undecidedElectiveStudents(review,studentIds){
 const result=new Map();
 for(const slot of ['optionalSubject1','optionalSubject2']){
  const chosen=new Set([...review.rows.filter(r=>r.slot===slot).flatMap(r=>r.studentIds),...review.notTaken[slot]]);
  result.set(slot,new Set(studentIds.filter(id=>!chosen.has(id))));
 }
 return result;
}
