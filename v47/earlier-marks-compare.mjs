// "Check" of Bring Earlier Marks, second half: subject by subject, every old mark beside the mark kept here.
// Only compares records already read; nothing is written. A saved subject is not taken as right because it is
// there: each student's old mark is compared, and records nobody can see elsewhere are named.
import {prepareLegacyDraftPrefill} from './legacy-draft-prefill.mjs';
import {savedRowIds} from './class-scope.mjs';
const entriesOf=stored=>Array.isArray(stored?.entries)?stored.entries:Object.entries(stored?.entries??{}).map(([studentId,e])=>({...e,studentId}));
const sameValues=(a,b)=>a.isAbsent===true===(b.isAbsent===true)&&(a.isAbsent===true||Object.keys(a.values).every(k=>Number(b.values?.[k])===Number(a.values[k])));
export const oldMarkText=r=>r.isAbsent?'Absent':(r.scores??[]).map(s=>s.name+' '+(s.obtained??'—')+'/'+s.fullMarks).join(', ');
export const markText=(entry,components)=>entry.isAbsent===true?'Absent':components.map(c=>c.name+' '+(entry.values?.[c.key]??'—')).join(', ');
// records: the old records of one subject. ledger: its Main Ledger record, or null.
export function compareWithLedger({context,records,ledger,inClass}){
 const mine=records.filter(r=>inClass.has(r.studentId)),out={old:records.length,here:ledger?savedRowIds(ledger.draft).length:0,same:0,different:[],missing:[],outside:records.filter(r=>!inClass.has(r.studentId))};
 if(!ledger){out.missing=mine;return out}
 const here=new Map(entriesOf(ledger.draft).map(e=>[e.studentId,e])),components=ledger.components??[],id=[context.classId,context.subjectId,context.examId].join('_');
 for(const r of mine){
  const now=here.get(r.studentId);if(!now){out.missing.push(r);continue}
  // The same reading of an old mark as the one that brings it here.
  let was=null;
  try{was=prepareLegacyDraftPrefill({history:{schoolId:context.schoolId,classId:context.classId,subjectId:context.subjectId,term:context.examId,readOnly:true,publicationAllowed:false,rows:[r]},settings:{...context,id,settingsId:id,active:true,components},studentIds:[r.studentId]}).entries[0]??null}catch{was=null}
  if(was&&sameValues(was,now))out.same++;
  else out.different.push({studentId:r.studentId,old:oldMarkText(r),here:markText(now,components)});
 }
 return out;
}
// Old records the Check by class and term never meets: another class label, or a term the copy could not name.
export function unplacedRecords(records,classes,terms){
 const groups=new Map();
 for(const r of records){
  if(classes.includes(r.class)&&terms.includes(r.term))continue;
  const key=JSON.stringify([String(r.class??r.className??'—'),String(r.subject??'—'),String(r.term??r.termKey??'—')]);groups.set(key,(groups.get(key)??0)+1);
 }
 return [...groups].map(([k,n])=>{const [classId,subject,term]=JSON.parse(k);return {classId,subject,term,records:n}});
}
