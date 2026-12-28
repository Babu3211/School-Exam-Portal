// Marks that were entered in V46 and never saved here: shown by class and subject first, then saved
// to the Main Ledger with the same verified Save as Marks Entry, once the Admin confirms.
// A subject already in the Main Ledger is never written, and the V46 records are only read.
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readConfiguredSubjectScope} from './configured-subject-scope.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {readElectiveSubjectRoster,selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {savedRowIds} from './class-scope.mjs';
import {legacySettingsSubjectKey} from './preview-v46-mark-settings-migration.mjs';
import {saveEarlierPart,saveEarlierChoices} from './earlier-part-save.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {verifyStoredCompleteClassDraftFor} from './restore-complete-class-draft.mjs';
import {loadAdminLegacyMarks,createLegacyGridStudentReader} from './assigned-legacy-marks.mjs';
import {prepareLegacyDraftPrefill} from './legacy-draft-prefill.mjs';
import {saveVerifiedCompleteClassDraft} from './save-verified-class-draft.mjs';
import {canFinalizeAdminSubject,verifyAdminInternalSaveEnabled,finalizeVerifiedAdminSubject} from './admin-internal-subject-save.mjs';
import {readReviewedClass} from './spark-reviewed-class-save.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {gridTerms} from './configured-v46-entry-grid.mjs';
import {compareWithLedger,unplacedRecords} from './earlier-marks-compare.mjs';
import {marksForTerm} from './marks-in-other-term.mjs';
import {askOption} from './exam-choice.mjs';
import {neError} from './nepali-feedback.mjs';

export const V46_CLASSES=Object.freeze(['1','2','3','4','5','6','7','8','9','10']);
const sameEntry=(a,b)=>!!a&&!!b&&a.isAbsent===b.isAbsent&&(a.isAbsent||Object.keys(a.values).length===Object.keys(b.values).length&&Object.entries(a.values).every(([k,v])=>b.values[k]===v));
export const sameEntries=(a,b)=>{const by=new Map(b.map(x=>[x.studentId,x]));return a.length===b.length&&by.size===b.length&&a.every(x=>sameEntry(x,by.get(x.studentId)))};
const asDrafts=entries=>entries.map(e=>e.isAbsent?{studentId:e.studentId,isAbsent:true}:{studentId:e.studentId,isAbsent:false,values:{...e.values}});

const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const oldMark=r=>r.isAbsent?'Absent':r.scores.map(s=>s.name+' '+(s.obtained??'—')+'/'+s.fullMarks).join(', ');
// Classes 9/10: marks in an optional subject say that the student takes it. A choice already made is never changed.
function earlierChoices({students,subjects,records}){
 const bySlot=new Map(['optionalSubject1','optionalSubject2'].map(slot=>[slot,subjects.filter(s=>electiveSlotForSubject(s.name)===slot)])),chosen=new Map(),conflict=new Set();
 for(const [slot,list] of bySlot)for(const st of students){
  const now=list.find(s=>norm(s.name)===norm(st[slot])),has=[...new Set(records.filter(r=>r.studentId===st.id&&list.some(s=>s.id===r.subjectId)).map(r=>r.subjectId))];
  for(const id of has)if(now?now.id!==id:has.length>1)conflict.add(id+'|'+st.id);
  if(!now&&has.length===1)chosen.set(has[0]+'|'+st.id,{studentId:st.id,slot,name:list.find(s=>s.id===has[0]).name,seen:st[slot]??''});
 }
 return {conflict:(sub,id)=>conflict.has(sub+'|'+id),choice:(sub,id)=>chosen.get(sub+'|'+id)};
}

// One class: every V46 record of the term is accounted for as saved here, ready, or left with its reason.
export async function reviewEarlierClass({db,api,actor,schoolId,classId,examId,check}){
 const at=(...p)=>api.doc(db,'schools',schoolId,...p);
 const raw=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'marks'),api.where('class','==',classId),api.where('term','==',examId),api.limit(3001)));check();
 if(raw.docs.length>3000)throw Error('Marks history limit exceeded');
 const records=raw.docs.map(d=>d.data()),rows=[];
 const optional=['9','10'].includes(classId);
 const compared=[];
 const [school,subjects,roster,profiles]=await Promise.all([api.getDocFromServer(at()),readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:check}),loadDisplayClassRoster({db,api,actor,schoolId,classId}),optional?loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId,classId,maxStudents:1500}):null]).catch(e=>{if(!records.length)e.noRecords=true;throw e});check();
 if(!school.exists()||roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in roster');
 const inventory=await readConfiguredSubjectScope({db,api,schoolId,classId,examId,assertCurrent:check,subjects:subjects.map(s=>({...s,schoolId,class:classId}))});
 const studentReader=createLegacyGridStudentReader({db,api,actor,schoolId,classId,term:examId,assertCurrent:check,roster});
 const names=new Map(roster.students.map(s=>[s.id,studentDisplayName(s)])),active=new Map(inventory.registeredSubjects.map(s=>[s.id,s]));
 const inClass=new Set(roster.studentIds),name=x=>names.get(x)??x;
 // Marks of a subject that was not on the list when they were copied carry its name only.
 const nameKey=label=>typeof label==='string'?legacySettingsSubjectKey(label,classId):null,group=r=>r.subjectId??'name:'+(nameKey(r.subject)??r.subject);
 const counted=new Map();for(const r of records)counted.set(group(r),(counted.get(group(r))??0)+1);
 // A subject set up again here under the same name takes the marks of its earlier record.
 const source=new Map([...active.keys()].filter(id=>counted.has(id)).map(id=>[id,id]));
 for(const [subjectId,n] of counted)if(!active.has(subjectId)){
  const label=String(records.find(r=>group(r)===subjectId).subject??subjectId),key=nameKey(label);
  const same=[...active.values()].filter(s=>key&&legacySettingsSubjectKey(s.name,classId)===key);
  if(same.length===1&&!source.has(same[0].id))source.set(same[0].id,subjectId);
  else rows.push({classId,subjectId,name:label,records:n,state:'left',reason:'यो विषय यहाँ Class '+classId+' को Subject सूचीमा छैन। सूचीमा थपेपछि आउँछ।'});
 }
 // Every subject of the class, old marks beside the marks here; also those without a single old mark.
 compared.push(...await Promise.all(orderV46SubjectRows([...active.values()],classId).map(async sub=>{
  const context={schoolId,classId,subjectId:sub.id,examId},from=source.get(sub.id),snap=await api.getDocFromServer(at('spark_reviewed_class_saves',completeClassDraftId(context)));
  return {classId,subjectId:sub.id,name:sub.name,...compareWithLedger({context,records:from===undefined?[]:records.filter(r=>group(r)===from),ledger:snap.exists()?snap.data():null,inClass})};
 })));check();
 const elsewhere=[...new Set(compared.flatMap(c=>c.outside.map(r=>r.studentId)))].slice(0,300),where=new Map(await Promise.all(elsewhere.map(async id=>{const s=await api.getDocFromServer(at('students',id));return [id,s.exists()?studentDisplayName(s.data())+' (Class '+s.data().class+')':null]})));check();
 for(const c of compared){
  c.different=c.different.map(d=>({...d,name:name(d.studentId)}));c.missing=c.missing.map(r=>name(r.studentId));
  c.outside=c.outside.map(r=>where.get(r.studentId)??String(r.studentName??'नाम नभएको विद्यार्थी')+' (हटाइएको)');
 }
 // The verified Save of these marks, for the whole class or for the part of it that has marks.
 const planOf=async({context,settings,slot,entries,draft})=>{
  const have=new Set(entries.map(e=>e.studentId)),elective=slot?await readElectiveSubjectRoster({db,api,actor,schoolId,classId,subjectId:context.subjectId,expectedStudentIds:roster.studentIds,assertCurrent:check}):null;check();
  const takers=slot?elective.studentIds:roster.studentIds,whole=(!slot||elective.complete)&&takers.length===have.size&&takers.every(x=>have.has(x));
  const scoped=whole?selectSubjectDraftRoster(roster,elective):{...roster,studentIds:[...have].sort()},loadedContext=subjectDraftLoadedContext(whole?scoped:roster,settings);
  const drafts=asDrafts(entries);
  if(!inspectConfiguredClassMarks({...context,settings,expectedStudentIds:scoped.studentIds,drafts}).complete)return {reason:'अङ्क पूर्णाङ्कसँग मिलेन'};
  if(!canFinalizeAdminSubject({school:school.data(),actor,...context,loadedContext}))return {reason:'यो कक्षाको अङ्क Ledger मा Save गर्न मिल्दैन'};
  let revision=0;
  if(draft.exists()){
   // A Save that was interrupted earlier may go on; other marks typed here are never replaced.
   const stored=verifyStoredCompleteClassDraftFor({...context,settings,expectedStudentIds:scoped.studentIds,stored:draft.data()});
   if(!sameEntries(asDrafts(stored.entries),drafts))return {reason:'यहाँ अर्कै अङ्कको Draft छ, Marks Entry मा हेरेर Save गर्नुहोस्'};
   revision=stored.revision;
  }
  return {takers,plan:{context,settings,studentIds:scoped.studentIds,loadedContext,drafts,revision,part:!whole,choices:null}};
 };
 // Nothing in this term, but saved in another one: offered to the Admin, subject by subject.
 const moved=(await Promise.all(compared.filter(c=>!c.here&&!c.old).map(async c=>{
  const ledgers=(await Promise.all(Object.keys(gridTerms).filter(t=>t!==examId).map(async t=>[t,await api.getDocFromServer(at('spark_reviewed_class_saves',completeClassDraftId({schoolId,classId,subjectId:c.subjectId,examId:t})))]))).filter(([,s])=>s.exists());check();
  return Promise.all(ledgers.map(async ([from,snap])=>{
   const ledger=snap.data(),row={classId,subjectId:c.subjectId,name:c.name,from,students:savedRowIds(ledger.draft).length,savedAt:ledger.savedAt?.toDate?.()??null};
   try{
    const context={schoolId,classId,subjectId:c.subjectId,examId},id=completeClassDraftId(context),found=inventory.settings.find(x=>x.subjectId===c.subjectId);
    if(!found)return {...row,reason:'Examinations मा पूर्णाङ्क राखिएको छैन'};
    if(roster.mode!=='ready')return {...row,reason:'यो कक्षाको अङ्क Ledger मा Save गर्न मिल्दैन'};
    const settings={...found,settingsId:id},same=marksForTerm({ledger,components:settings.components,inClass});if(same.reason)return {...row,reason:same.reason};
    const draft=await api.getDocFromServer(at('class_mark_drafts',id));check();
    return {...row,...await planOf({context,settings,slot:optional?electiveSlotForSubject(c.name):null,entries:same.entries,draft})};
   }catch(e){check();return {...row,reason:neError(e)}}
  }));
 }))).flat();
 if(!records.length)return {classId,records:0,rows,compared,moved};
 const choices=optional?earlierChoices({students:profiles.students,subjects:[...active.values()],records}):null;
 const listed=orderV46SubjectRows([...active.values()].filter(s=>source.has(s.id)),classId);
 rows.push(...(await Promise.all(listed.map(async sub=>{
  const from=source.get(sub.id),row={classId,subjectId:sub.id,name:sub.name,records:counted.get(from)},left=reason=>[{...row,state:'left',reason}];
  // Marks that stay out of this Save, one line for each student.
  const kept=list=>list.length?[{...row,records:list.length,state:'left',reason:list.length+' विद्यार्थीको अङ्क आएन',missing:list}]:[];
  try{
   const context={schoolId,classId,subjectId:sub.id,examId},id=completeClassDraftId(context);
   const [ledger,draft]=await Promise.all([api.getDocFromServer(at('spark_reviewed_class_saves',id)),api.getDocFromServer(at('class_mark_drafts',id))]);check();
   if(ledger.exists()){
    const here=new Set(savedRowIds(ledger.data().draft)),out=records.filter(r=>group(r)===from&&inClass.has(r.studentId)&&!here.has(r.studentId));
    return [{...row,records:row.records-out.length,state:'saved'},...kept(out.map(r=>name(r.studentId)+' ('+oldMark(r)+')'))];
   }
   const found=inventory.settings.find(x=>x.subjectId===sub.id);if(!found)return left('Examinations मा पूर्णाङ्क राखिएको छैन');
   const settings={...found,settingsId:id},slot=optional?electiveSlotForSubject(sub.name):null;
   if(roster.mode!=='ready')return left('यो कक्षाको अङ्क Ledger मा Save गर्न मिल्दैन');
   const history=await loadAdminLegacyMarks({...context,db,api,actor,term:examId,assertCurrent:check,studentReader,fromSubjectId:from.startsWith('name:')?null:from});check();
   const prefill=prepareLegacyDraftPrefill({history,settings,studentIds:roster.studentIds});
   if(prefill.reason)return left(prefill.reason.startsWith('Multiple')?'पुरानो पोर्टलमा एकभन्दा बढी परीक्षाको अङ्क छ':prefill.reason.startsWith('No original')?'पुरानो पोर्टलमा यो विषयको अङ्क भेटिएन':'पुरानो अङ्कमा २०८३ साल लेखिएको छैन');
   const entries=prefill.entries.filter(e=>!slot||!choices.conflict(sub.id,e.studentId)),have=new Set(entries.map(e=>e.studentId));
   const out=history.rows.filter(r=>inClass.has(r.studentId)&&!have.has(r.studentId)).map(r=>name(r.studentId)+' ('+oldMark(r)+(slot&&choices.conflict(sub.id,r.studentId)?', अर्कै ऐच्छिक विषय छानिएको छ':', यहाँको पूर्णाङ्कसँग मिलेन')+')');
   if(!entries.length)return out.length?kept(out):left('यी विद्यार्थी अहिले यो कक्षामा छैनन्');
   const planned=await planOf({context,settings,slot,entries,draft});if(planned.reason)return left(planned.reason);
   const none=planned.takers.filter(x=>!have.has(x)&&!history.rows.some(r=>r.studentId===x)).map(name);
   // Records of students who are no longer in the class stay in V46 only.
   const gone=row.records-entries.length-out.length;
   return [{...row,records:entries.length+gone,state:'ready',students:entries.length,gone,none,plan:{...planned.plan,choices:slot?entries.map(e=>choices.choice(sub.id,e.studentId)).filter(Boolean):null}},...kept(out)];
  }catch(e){check();return left(neError(e))}
 }))).flat());
 return {classId,records:records.length,rows,compared,moved};
}

// The ordinary verified Save, only while the Main Ledger still has nothing for this subject; then read back and compared.
export async function saveEarlierSubject({db,api,auth,actor,plan,check}){
 const {context,settings,studentIds,loadedContext,drafts,revision,part,choices}=plan;
 await verifyAdminInternalSaveEnabled({db,api,actor,context,loadedContext,check});
 const now=await api.getDocFromServer(api.doc(db,'schools',context.schoolId,'spark_reviewed_class_saves',completeClassDraftId(context)));check();
 if(now.exists())return {already:true,matched:0};
 if(part){
  if(choices)await saveEarlierChoices({db,api,auth,actor,schoolId:context.schoolId,classId:context.classId,choices,check});
  await saveEarlierPart({db,api,actor,context,settings,drafts,check});
 }else{
  const saved=await saveVerifiedCompleteClassDraft({db,api,auth,actor,...context,drafts,expectedRevision:revision,loadedContext,assertCurrent:check});check();
  if(saved.rosterReverified!==true)throw Error('Saved revision verification incomplete; reload first');
  await finalizeVerifiedAdminSubject({db,api,auth,actor,context,settings,studentIds,drafts,revision:saved.revision,check,onlyNew:true});
 }
 const ledger=await readReviewedClass({db,api,auth,actor,...context});check();
 if(!sameEntries(asDrafts(ledger.entries),drafts))throw Error('Saved marks differ from the V46 marks');
 return {already:false,matched:ledger.entries.length};
}

export function mountEarlierMarks({after,connection,member,isCurrent}){
 if(member.role!=='school_admin')return ()=>{};
 const {db,api,auth,authSdk}=connection,schoolId=member.schoolId,doc=after.ownerDocument,actor={uid:member.uid,schoolId,role:'school_admin',active:true};
 const make=(tag,props={},...children)=>{const e=Object.assign(doc.createElement(tag),props);e.append(...children);return e};
 const term=make('select',{id:'earlierTerm'});term.append(askOption(doc),...[['1st','First Term'],['2nd','Second Term'],['3rd','Third Term'],['final','Final']].filter(([v])=>Object.hasOwn(gridTerms,v)).map(([value,textContent])=>make('option',{value,textContent})));term.value='';
 const look=make('button',{type:'button',id:'earlierCheck',textContent:'Check'}),save=make('button',{type:'button',id:'earlierSave',hidden:true}),status=make('p',{id:'earlierStatus'}),list=make('div',{id:'earlierList'});
 status.setAttribute('role','status');save.style.cssText='background:#0f766e;color:#fff;border-color:#0f766e';list.style.cssText='overflow:auto;max-width:100%';
 const box=make('details',{id:'earlierMarks'},make('summary',{textContent:'Bring Earlier Marks'}),make('div',{className:'marks-actions'},make('label',{},'Exam Type ',term),look),status,list,save);
 box.style.cssText='margin-top:16px;padding:10px 12px;border:1px solid #dbe5f0;border-radius:10px';box.firstChild.style.cssText='cursor:pointer;min-height:44px;display:list-item;align-content:center;font-weight:600';
 after.after(box);
 let busy=false,disposed=false,run=0,ready=[];
 const lock=v=>{busy=v;look.disabled=term.disabled=save.disabled=v};
 const guard=()=>{const n=run,examId=term.value;return ()=>{if(disposed||!isCurrent()||n!==run||term.value!==examId||auth.currentUser?.uid!==actor.uid)throw Error('School session changed')}};
 const verify=async check=>{
  check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  const m=await verifySchoolSession({schoolId,uid:actor.uid,readDocument:async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return s.exists()?s.data():null}});check();
  if(m.role!=='school_admin')throw Error('School Admin required');
 };
 const reset=()=>{run++;ready=[];save.hidden=true;list.replaceChildren();status.textContent=''};
 term.onchange=reset;
 const table=(title,heads,rows)=>{
  if(!rows.length)return [];
  const cell=(tag,text)=>{const e=text?.nodeType?make(tag,{},text):make(tag,{textContent:String(text)});e.style.cssText='text-align:left;vertical-align:top;padding:7px 12px 7px 0;border-top:1px solid #dbe5f0;word-break:normal;overflow-wrap:normal';return e};
  return [make('h4',{textContent:title}),make('table',{},make('thead',{},make('tr',{},...heads.map(t=>cell('th',t)))),make('tbody',{},...rows.map(r=>make('tr',{},...r.map(t=>cell('td',t))))))];
 };
 const termName=id=>[...term.options].find(o=>o.value===id)?.textContent??id;
 // Marks saved under the wrong term: copied to the chosen term on the Admin's own press; the other term keeps its record.
 const copyButton=m=>{
  const to=termName(term.value),b=make('button',{type:'button',className:'copyTerm',textContent:'Copy to '+to});b.style.cssText='white-space:nowrap';
  b.onclick=async()=>{
   if(busy||disposed)return;
   if(!window.confirm('Class '+m.classId+' '+m.name+' को '+termName(m.from)+' मा Save भएको '+m.students+' विद्यार्थीको अङ्क '+to+' मा राख्ने?\n\n'+termName(m.from)+' को अङ्क मेटिँदैन।'))return;
   const check=guard();lock(true);list.inert=true;
   try{
    await verify(check);status.textContent='Class '+m.classId+' '+m.name+' Save हुँदैछ… पेज बन्द नगर्नुहोस्।';
    const done=await saveEarlierSubject({db,api,auth,actor,plan:m.plan,check}),after=await review(check);
    status.textContent=(done.already?'⚠️ '+to+' मा अङ्क पहिल्यै रहेछ, केही बदलिएन। ':'✅ Class '+m.classId+' '+m.name+' का '+done.matched+' विद्यार्थीको अङ्क '+to+' मा आयो। ')+after.text;
   }catch(e){if(!disposed){reset();status.textContent='⚠️ '+neError(e)+'। फेरि Check थिच्नुहोस्।'}}
   finally{lock(false);list.inert=false}
  };
  return b;
 };
 // Shows what is in V46 for the whole term. Returns the groups; writes nothing.
 async function review(check){
  const examId=term.value,all=[];
  for(const classId of V46_CLASSES){
   status.textContent='Class '+classId+' जाँच हुँदैछ…';
   try{all.push(await reviewEarlierClass({db,api,actor,schoolId,classId,examId,check}))}
   catch(e){check();if(e?.noRecords!==true)throw e;all.push({classId,records:0,rows:[],compared:[],moved:[]})} // a class not set up here and without old marks
   check();
  }
  const total=(await api.getCountFromServer(api.query(api.collection(db,'schools',schoolId,'marks'),api.where('term','==',examId)))).data().count;check();
  const everything=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'marks'),api.limit(6001)));check();
  const unplaced=unplacedRecords(everything.docs.map(d=>d.data()),V46_CLASSES,Object.keys(gridTerms)),compared=all.flatMap(c=>c.compared),moved=all.flatMap(c=>c.moved);
  const rows=all.flatMap(c=>c.rows),of=s=>rows.filter(r=>r.state===s),sum=x=>x.reduce((n,r)=>n+r.records,0),saved=of('saved'),left=of('left');
  ready=of('ready');const other=total-all.reduce((n,c)=>n+c.records,0);
  const gone=ready.reduce((n,r)=>n+r.gone,0);
  list.replaceChildren(
   ...table('Ready to Save',['Class','Subjects','Marks'],V46_CLASSES.map(c=>ready.filter(r=>r.classId===c)).filter(x=>x.length).map(x=>[x[0].classId,x.map(r=>r.name).join(', '),sum(x)])),
   ...(gone?[make('p',{textContent:'यीमध्ये '+gone+' अङ्क अहिले कक्षामा नभएका विद्यार्थीका हुन्, ती पुरानो पोर्टलमै रहन्छन्।'})]:[]),
   ...table('Saved in Another Term',['','Class','Subject','Saved In','Students','Date'],moved.map(m=>[m.plan?copyButton(m):m.reason,m.classId,m.name,termName(m.from),m.students,m.savedAt?m.savedAt.toLocaleDateString('en-CA',{timeZone:'Asia/Kathmandu'}):'—'])),
   ...table('Not Matched',['Class','Subject','Reason'],left.map(r=>[r.classId,r.name+' ('+r.records+')',r.reason+(r.missing?.length?': '+r.missing.join('; '):'')])),
   ...table('No Earlier Marks',['Class','Subject','Students'],ready.filter(r=>r.none.length).map(r=>[r.classId,r.name,r.none.length+' विद्यार्थीको अङ्क पुरानो पोर्टलमै छैन: '+r.none.slice(0,8).join(', ')+(r.none.length>8?' …':'')])),
   ...table('Different Marks',['Class','Subject','Student','Earlier','Here'],compared.flatMap(c=>c.different.map(d=>[c.classId,c.name,d.name,d.old,d.here]))),
   ...table('Students Not in the Class Now',['Class','Subject','Students'],compared.filter(c=>c.outside.length).map(c=>[c.classId,c.name,c.outside.join(', ')])),
   ...table('Class or Term Not Known',['Class','Subject','Term','Marks'],unplaced.map(u=>[u.classId,u.subject,u.term,u.records])),
   ...table('All Subjects',['Class','Subject','Earlier','Here','Same','Different','Not Here'],compared.map(c=>[c.classId,c.name,c.old,c.here,c.same,c.different.length,c.missing.length])));
  save.hidden=!ready.length;save.textContent='Save '+ready.length+' Subjects';
  const odd=compared.reduce((n,c)=>n+c.different.length,0);
  return {total,text:(moved.length?'अर्को Term मा Save भएका विषय: '+moved.length+', तलको सूची हेर्नुहोस्। ':'')+(total?'पुरानो पोर्टलमा '+total+' अङ्क छन्। यहाँ भइसकेका विषयका: '+sum(saved)+'। ल्याउन तयार: '+sum(ready)+'। नमिलेका: '+(sum(left)+other)+(other?' (तीमध्ये '+other+' को कक्षा चिनिएन)':'')+'।'+(odd?' यहाँ फरक अङ्क भएका: '+odd+'।':''):'यस Exam Type को अङ्क पुरानो पोर्टलमा छैन।')};
 }
 look.onclick=async()=>{
  if(busy||disposed)return;if(!term.value){status.textContent='पहिले Exam Type छान्नुहोस्।';term.focus();return}
  reset();const check=guard();lock(true);
  try{await verify(check);status.textContent=(await review(check)).text}
  catch(e){if(!disposed){reset();status.textContent='जाँच पूरा भएन: '+neError(e)}}
  finally{lock(false)}
 };
 save.onclick=async()=>{
  if(busy||disposed||!ready.length)return;
  const plans=ready,check=guard(),name=term.selectedOptions[0].textContent;
  if(!window.confirm(name+' का '+plans.length+' विषयको अङ्क पुरानो पोर्टलबाट यहाँ Save गर्ने?\n\nयहाँ भइसकेको अङ्क बदलिँदैन। पुरानो अङ्क जस्ताको तस्तै रहन्छ। नतिजा प्रकाशन हुँदैन।'))return;
  lock(true);let done=0,marks=0,tried=0;const failed=[];
  try{
   await verify(check);
   for(const r of plans){
    status.textContent=(++tried)+'/'+plans.length+' — Class '+r.classId+' '+r.name+' Save हुँदैछ… पेज बन्द नगर्नुहोस्।';
    try{const x=await saveEarlierSubject({db,api,auth,actor,plan:r.plan,check});marks+=x.matched;done++}
    catch(e){check();failed.push('Class '+r.classId+' '+r.name+' ('+neError(e)+')')} // one subject never holds up the rest
   }
   const after=await review(check);
   status.textContent=(failed.length?'⚠️ ':'✅ ')+done+' विषय, '+marks+' अङ्क यहाँ Save भयो र पुरानो अङ्कसँग मिल्यो। '+(failed.length?'Save नभएका: '+failed.join(', ')+'। फेरि Save थिच्न मिल्छ। ':'')+after.text;
  }catch(e){if(!disposed){reset();status.textContent='⚠️ '+done+' विषय Save भयो। बाँकी हेर्न फेरि Check थिच्नुहोस्। '+neError(e)}}
  finally{lock(false)}
 };
 const dispose=()=>{disposed=true;run++;box.remove()};
 dispose.hasPendingOperation=()=>busy;dispose.hasPendingChanges=()=>false;
 return dispose;
}
