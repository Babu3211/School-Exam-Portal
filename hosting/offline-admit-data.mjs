// Read-only projection from the original V47 admit routine and subject-selection rules.
// A simple card remains usable if a routine is missing or not yet completely reviewed.
import {admitDocId,cleanExamDate,englishTime,studentSubjects,examRows} from '../v47/admit-card.mjs';
import {mayHaveSubjectList,reviewElectiveRosters} from '../v47/elective-roster-review.mjs';
import {upperRosterIds,takesSubject} from '../v47/upper-subject-roster.mjs';
import {orderV46SubjectRows} from '../v47/v46-subject-order.mjs';
import {studentPerson} from '../v47/native-id-cards-view.mjs';
import {projectCardPerson} from './offline-id-card-contract.mjs';
import {idOK} from './offline-device-contract.mjs';
import {decode,encode} from './values.mjs';
const str=(v,n)=>typeof v==='string'&&v.length<=n;
export async function makeOfflineAdmitData({selection,root,schoolId,year,eligible,rosterIds,manifestVersion,school,logo,get,backend,user}){
 const {classId,term}=selection;
 const people=eligible.map(r=>({id:r.id,ne:projectCardPerson(studentPerson(r,true),'admit'),en:projectCardPerson(studentPerson(r,false),'admit')}));
 const data={school:{ne:{name:school.ne.name,address:school.ne.address},en:{name:school.en.name,address:school.en.address}},logo,year,rosterIds,people,number:people.some(p=>p.en.symbol)?'symbol':'roll',routine:null};
 const [saved]=await get(root+'/school_settings/'+admitDocId(year,term));
 if(!saved||saved.schoolId!==schoolId||saved.year!==year||saved.term!==term)return data;
 const plan=saved.classes?.[classId];
 if(!plan||typeof plan!=='object'||!plan.subjects||typeof plan.subjects!=='object')return data;
 const collection=root+'/subjects',query={collection,filters:[{field:['class'],op:'==',value:encode(classId)}],orders:[{field:null,down:false}],limit:101};
 const found=(await backend.query(user,query)).docs;
 if(found.length>100)return data;
 const all=found.map(r=>({...decode(r.data),id:r.path.slice(collection.length+1)}));
 if(all.some(s=>s.schoolId!==schoolId||s.class!==classId||!idOK(s.id)||!str(s.name,200)||!s.name.trim()))return data;
 const subjects=orderV46SubjectRows(all.filter(s=>s.active!==false),classId);
 if(!subjects.length)return data;
 // Refuse an incomplete/stale subject list; only the saved routine can be printed offline.
 const entries=Object.keys(plan.subjects).sort(),ids=subjects.map(s=>s.id).sort();
 if(entries.length!==ids.length||entries.some((id,i)=>id!==ids[i]))return data;
 const dates={};
 for(const s of subjects){
  const row=plan.subjects[s.id];
  if(!row||typeof row.off!=='boolean'||typeof row.date!=='string')return data;
  let date;try{date=cleanExamDate(row.date);}catch{return data;}
  if(!row.off&&!date)return data;
  dates[s.id]={date,off:row.off};
 }
 let assignments=null,lists=null;
 const activeIds=new Set(rosterIds);
 if(['9','10','11','12'].includes(classId)){
  lists=new Map();
  for(const s of subjects.filter(s=>mayHaveSubjectList(classId,s.name))){
   const [raw]=await get(root+'/elective_roster_manifests/'+classId+'_'+s.id);let ids;
   try{ids=upperRosterIds(raw,{schoolId,classId,subjectId:s.id});}catch{return data;}
   if(ids&&(ids.some(id=>!activeIds.has(id))||(['9','10'].includes(classId)&&raw.classVersion!==manifestVersion)))return data;
   lists.set(s.id,ids);
  }
  if(['11','12'].includes(classId)){
   assignments=new Map(eligible.map(r=>[r.id,new Set(subjects.filter(s=>takesSubject(lists.get(s.id),r.id)).map(s=>s.id))]));lists=null;
  }else{
   // The original optional-I/II projector must not fall back to a full roster
   // or silently omit an unresolved selection.
   try{if(!reviewElectiveRosters({schoolId,classId,students:eligible,subjects:subjects.map(s=>({...s,active:true}))}).summary.complete)return data;}catch{return data;}
  }
 }
 const rows=[];
 for(const student of eligible){
  const picked=studentSubjects({student,subjects,classId,assignments,lists});
  if(picked.unsure)return data;
  const selected=examRows(picked.subjects,{subjects:dates}).map(({name,date})=>({name,date}));
  if(!selected.length)return data;
  rows.push({id:student.id,subjects:selected});
 }
 const time=plan.time??'',note=plan.note??'परीक्षामा यो प्रवेशपत्र अनिवार्य ल्याउनुहोस्।';
 if(!str(time,100)||!str(note,1000)||plan.timeEn!=null&&!str(plan.timeEn,100)||plan.noteEn!=null&&!str(plan.noteEn,1000))return data;
 data.routine={words:{ne:{time,note},en:{time:plan.timeEn??englishTime(time),note:plan.noteEn??(note?'Please bring this admit card to every examination.':'')}},rows};
 return data;
}
