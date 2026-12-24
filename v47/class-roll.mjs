// The class list is A to Z by English name, and a student's place in it is the roll number.
// It is worked out from the whole class each time it is read, so a new, renamed or deleted
// student moves everyone at once on every page. Nothing is written to a student's record.
import {studentDisplayName} from './student-display-name.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
// The same comparison the mark ledgers use, so S.N. there and roll number here agree.
export const byStudentName=(a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{numeric:true,sensitivity:'base'})||(a.id<b.id?-1:a.id>b.id?1:0);
const classOf=s=>String(s.class??s.className??'');
const place=s=>{const i=SCHOOL_CLASSES.indexOf(classOf(s));return i<0?SCHOOL_CLASSES.length:i};
// Class by class, A to Z; students who have left come after the class.
export const byClassList=(a,b)=>place(a)-place(b)||isActiveEnrolledStudent(b)-isActiveEnrolledStudent(a)||byStudentName(a,b);
// Give it complete classes only: a part of a class would number its students wrongly.
// The order of the given list is kept. A student who has left has no roll number.
export function withClassRolls(students){
 const next=new Map(),roll=new Map();
 for(const s of [...students].sort(byStudentName)){
  if(!isActiveEnrolledStudent(s))continue;
  const c=classOf(s),n=(next.get(c)??0)+1;next.set(c,n);roll.set(s.id,String(n));
 }
 return students.map(s=>({...s,rollNo:roll.get(s.id)??''}));
}
