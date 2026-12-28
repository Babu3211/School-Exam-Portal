// Pure enrollment projection for V46 elective parity. No inferred selections,
// mark generation, Firestore writes or permission changes. A complete review
// is not yet an authorized compact subject manifest or Draft Save.
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
export function electiveSlotForSubject(name){
 const v=norm(name);
 // Longer numeral first, with word boundaries, so II is never I.
 if(/ऐच्छिक\s*(?:द्वितीय|दोस्रो|२|2)|optional\s*(?:ii|2|second)\b|\bopt\.?\s*ii\b/.test(v))return 'optionalSubject2';
 if(/ऐच्छिक\s*(?:प्रथम|पहिलो|१|1)|optional\s*(?:i|1|first)\b|\bopt\.?\s*i\b/.test(v))return 'optionalSubject1';
 return null;
}
// Kept as the choice of a student who takes no subject of an optional group (a Technical student in Class 9/10).
export const NOT_TAKEN='Not Taken';
export const isNotTaken=v=>norm(v)===norm(NOT_TAKEN);
// Subjects that may have a list of their students, where no list means the whole class: every subject of
// Classes 11/12, and those of Classes 9/10 outside Optional I/II.
export const mayHaveSubjectList=(classId,name)=>['11','12'].includes(String(classId))||['9','10'].includes(String(classId))&&!electiveSlotForSubject(name);
export function reviewElectiveRosters({schoolId,classId,students,subjects}){
 if(!/^\d{5,20}$/.test(schoolId)||!['9','10'].includes(classId)||!Array.isArray(students)||students.length<1||students.length>1500||!Array.isArray(subjects)||subjects.length<1||subjects.length>100)throw Error('Invalid elective review scope');
 const catalogue=new Map(),slots={optionalSubject1:[],optionalSubject2:[]},rosters=new Map(),ids=new Set(),notTaken={optionalSubject1:[],optionalSubject2:[]};
 for(const s of subjects){
  if(s?.schoolId!==schoolId||s.class!==classId||s.active!==true||!idOK(s.id)||catalogue.has(s.id)||!norm(s.name))throw Error('Invalid active subject catalogue');
  catalogue.set(s.id,s);rosters.set(s.id,[]);
  const slot=electiveSlotForSubject(s.name);if(slot)slots[slot].push(s);
 }
 const summary={students:students.length,activeStudents:0,inactiveStudents:0,optionalSubjects:slots.optionalSubject1.length+slots.optionalSubject2.length,missingSelections:0,unmatchedSelections:0,ambiguousSelections:0,selectionWithoutSlot:0,complete:false,writeAuthorized:false};
 for(const st of students){
  if(st?.schoolId!==schoolId||st.class!==classId||!idOK(st.id)||ids.has(st.id))throw Error('Foreign or duplicate student in elective review');
  ids.add(st.id);
  if(!isActiveEnrolledStudent(st)){summary.inactiveStudents++;continue}
  summary.activeStudents++;
  for(const s of catalogue.values())if(!electiveSlotForSubject(s.name))rosters.get(s.id).push(st.id);
  for(const [slot,choices] of Object.entries(slots)){
   if(isNotTaken(st[slot])){notTaken[slot].push(st.id);continue}
   const selected=norm(st[slot]);
   if(!choices.length){if(selected)summary.selectionWithoutSlot++;continue}
   if(!selected){summary.missingSelections++;continue}
   const matches=choices.filter(s=>norm(s.name)===selected);
   if(matches.length===0){summary.unmatchedSelections++;continue}
   if(matches.length!==1){summary.ambiguousSelections++;continue}
   rosters.get(matches[0].id).push(st.id);
  }
 }
 summary.complete=summary.activeStudents>0&&summary.missingSelections===0&&summary.unmatchedSelections===0&&summary.ambiguousSelections===0&&summary.selectionWithoutSlot===0;
 const rows=[...catalogue.values()].map(s=>({subjectId:s.id,name:s.name,slot:electiveSlotForSubject(s.name),count:rosters.get(s.id).length,studentIds:rosters.get(s.id).sort()}));
 return {summary,rows,notTaken};
}

// Strict subject roster candidate for future Mark Entry / Draft / report
// integration. Does NOT authorize writes or replace the compact manifest.
// Never silently use the full class for an unresolved elective.
export function verifiedSubjectRosterCandidate({subjectId,expectedStudentIds,...scope}){
 if(!idOK(subjectId)||!Array.isArray(expectedStudentIds)||expectedStudentIds.length<1||
    expectedStudentIds.length>1500||expectedStudentIds.some(id=>!idOK(id))||
    new Set(expectedStudentIds).size!==expectedStudentIds.length)throw Error('Invalid authoritative class roster');
 const review=reviewElectiveRosters(scope);
 const actual=scope.students.filter(isActiveEnrolledStudent).map(s=>s.id).sort();
 const expected=[...expectedStudentIds].sort();
 if(actual.length!==expected.length||actual.some((id,i)=>id!==expected[i]))throw Error('Class roster changed; review required');
 const row=review.rows.find(s=>s.subjectId===subjectId);
 if(!row)throw Error('Subject outside active class catalogue');
 if(!review.summary.complete)throw Error('Elective selection review incomplete');
 return {subjectId,slot:row.slot,studentIds:[...row.studentIds],count:row.count,writeAuthorized:false};
}
