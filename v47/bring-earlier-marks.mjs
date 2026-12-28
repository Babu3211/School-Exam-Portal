// Marks that were entered in V46 and never saved here: shown by class and subject first, then saved
// to the Main Ledger with the same verified Save as Marks Entry, once the Admin confirms.
// A subject already in the Main Ledger is never written, and the V46 records are only read.
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readConfiguredSubjectScope} from './configured-subject-scope.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {readElectiveSubjectRoster,selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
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
import {askOption} from './exam-choice.mjs';
import {neError} from './nepali-feedback.mjs';

export const V46_CLASSES=Object.freeze(['1','2','3','4','5','6','7','8','9','10']);
const sameEntry=(a,b)=>!!a&&!!b&&a.isAbsent===b.isAbsent&&(a.isAbsent||Object.keys(a.values).length===Object.keys(b.values).length&&Object.entries(a.values).every(([k,v])=>b.values[k]===v));
export const sameEntries=(a,b)=>{const by=new Map(b.map(x=>[x.studentId,x]));return a.length===b.length&&by.size===b.length&&a.every(x=>sameEntry(x,by.get(x.studentId)))};
const asDrafts=entries=>entries.map(e=>e.isAbsent?{studentId:e.studentId,isAbsent:true}:{studentId:e.studentId,isAbsent:false,values:{...e.values}});

// One class: every V46 record of the term is accounted for as saved here, ready, or left with its reason.
export async function reviewEarlierClass({db,api,actor,schoolId,classId,examId,check}){
 const at=(...p)=>api.doc(db,'schools',schoolId,...p);
 const raw=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'marks'),api.where('class','==',classId),api.where('term','==',examId),api.limit(3001)));check();
 if(raw.docs.length>3000)throw Error('Marks history limit exceeded');
 const records=raw.docs.map(d=>d.data()),rows=[];
 if(!records.length)return {classId,records:0,rows};
 const [school,subjects,roster]=await Promise.all([api.getDocFromServer(at()),readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:check}),loadDisplayClassRoster({db,api,actor,schoolId,classId})]);check();
 if(!school.exists()||roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in roster');
 const inventory=await readConfiguredSubjectScope({db,api,schoolId,classId,examId,assertCurrent:check,subjects:subjects.map(s=>({...s,schoolId,class:classId}))});
 const studentReader=createLegacyGridStudentReader({db,api,actor,schoolId,classId,term:examId,assertCurrent:check,roster});
 const names=new Map(roster.students.map(s=>[s.id,studentDisplayName(s)])),active=new Map(inventory.registeredSubjects.map(s=>[s.id,s]));
 const counted=new Map();for(const r of records)counted.set(r.subjectId,(counted.get(r.subjectId)??0)+1);
 for(const [subjectId,n] of counted)if(!active.has(subjectId))rows.push({classId,subjectId,name:String(records.find(r=>r.subjectId===subjectId).subject??subjectId),records:n,state:'left',reason:'यो विषय यहाँको Subject सूचीमा छैन'});
 const listed=orderV46SubjectRows([...active.values()].filter(s=>counted.has(s.id)),classId);
 rows.push(...await Promise.all(listed.map(async sub=>{
  const row={classId,subjectId:sub.id,name:sub.name,records:counted.get(sub.id)},left=(reason,missing=[])=>({...row,state:'left',reason,missing});
  try{
   const context={schoolId,classId,subjectId:sub.id,examId},id=completeClassDraftId(context);
   const [ledger,draft]=await Promise.all([api.getDocFromServer(at('spark_reviewed_class_saves',id)),api.getDocFromServer(at('class_mark_drafts',id))]);check();
   if(ledger.exists())return {...row,state:'saved'};
   const found=inventory.settings.find(x=>x.subjectId===sub.id);if(!found)return left('Examinations मा पूर्णाङ्क राखिएको छैन');
   const settings={...found,settingsId:id};
   const elective=await readElectiveSubjectRoster({db,api,actor,schoolId,classId,subjectId:sub.id,expectedStudentIds:roster.studentIds,assertCurrent:check});check();
   if(elective&&(!elective.complete||!elective.count||roster.mode!=='ready'))return left('विद्यार्थीको ऐच्छिक विषय छनोट पूरा छैन');
   const scoped=selectSubjectDraftRoster(roster,elective),loadedContext=subjectDraftLoadedContext(scoped,settings);
   const history=await loadAdminLegacyMarks({...context,db,api,actor,term:examId,assertCurrent:check,studentReader});check();
   const prefill=prepareLegacyDraftPrefill({history,settings,studentIds:scoped.studentIds});
   if(prefill.reason)return left(prefill.reason.startsWith('Multiple')?'पुरानो पोर्टलमा एकभन्दा बढी परीक्षाको अङ्क छ':'पुरानो अङ्कमा २०८३ साल लेखिएको छैन');
   const have=new Set(prefill.entries.map(e=>e.studentId)),recorded=new Set(history.rows.map(r=>r.studentId));
   const missing=scoped.studentIds.filter(x=>!have.has(x)),name=x=>names.get(x)??x;
   if(missing.length){const differ=missing.filter(x=>recorded.has(x)).map(name),none=missing.filter(x=>!recorded.has(x)).map(name);
    return left([none.length?none.length+' विद्यार्थीको अङ्क पुरानो पोर्टलमा छैन':'',differ.length?differ.length+' विद्यार्थीको अङ्क यहाँको पूर्णाङ्कसँग मिलेन':''].filter(Boolean).join(', '),[...none,...differ]);}
   const drafts=asDrafts(prefill.entries);
   if(!inspectConfiguredClassMarks({...context,settings,expectedStudentIds:scoped.studentIds,drafts}).complete)return left('अङ्क पूर्णाङ्कसँग मिलेन');
   if(!canFinalizeAdminSubject({school:school.data(),actor,...context,loadedContext}))return left('यो कक्षाको अङ्क Ledger मा Save गर्न मिल्दैन');
   let revision=0;
   if(draft.exists()){
    // A Save that was interrupted earlier may go on; other marks typed here are never replaced.
    const stored=verifyStoredCompleteClassDraftFor({...context,settings,expectedStudentIds:scoped.studentIds,stored:draft.data()});
    if(!sameEntries(asDrafts(stored.entries),drafts))return left('यहाँ अर्कै अङ्कको Draft छ, Marks Entry मा हेरेर Save गर्नुहोस्');
    revision=stored.revision;
   }
   // Records of students who are no longer in the class stay in V46 only.
   return {...row,state:'ready',students:scoped.studentIds.length,gone:row.records-scoped.studentIds.length,plan:{context,settings,studentIds:scoped.studentIds,loadedContext,drafts,revision}};
  }catch(e){check();return left(neError(e))}
 })));
 return {classId,records:records.length,rows};
}

// The ordinary verified Save, only while the Main Ledger still has nothing for this subject; then read back and compared.
export async function saveEarlierSubject({db,api,auth,actor,plan,check}){
 const {context,settings,studentIds,loadedContext,drafts,revision}=plan;
 await verifyAdminInternalSaveEnabled({db,api,actor,context,loadedContext,check});
 const now=await api.getDocFromServer(api.doc(db,'schools',context.schoolId,'spark_reviewed_class_saves',completeClassDraftId(context)));check();
 if(now.exists())return {already:true,matched:0};
 const saved=await saveVerifiedCompleteClassDraft({db,api,auth,actor,...context,drafts,expectedRevision:revision,loadedContext,assertCurrent:check});check();
 if(saved.rosterReverified!==true)throw Error('Saved revision verification incomplete; reload first');
 await finalizeVerifiedAdminSubject({db,api,auth,actor,context,settings,studentIds,drafts,revision:saved.revision,check,onlyNew:true});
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
  const cell=(tag,text)=>{const e=make(tag,{textContent:text});e.style.cssText='text-align:left;vertical-align:top;padding:7px 12px 7px 0;border-top:1px solid #dbe5f0;word-break:normal;overflow-wrap:normal';return e};
  return [make('h4',{textContent:title}),make('table',{},make('thead',{},make('tr',{},...heads.map(t=>cell('th',t)))),make('tbody',{},...rows.map(r=>make('tr',{},...r.map(t=>cell('td',String(t)))))))];
 };
 // Shows what is in V46 for the whole term. Returns the groups; writes nothing.
 async function review(check){
  const examId=term.value,all=[];
  for(const classId of V46_CLASSES){status.textContent='Class '+classId+' जाँच हुँदैछ…';all.push(await reviewEarlierClass({db,api,actor,schoolId,classId,examId,check}));check()}
  const total=(await api.getCountFromServer(api.query(api.collection(db,'schools',schoolId,'marks'),api.where('term','==',examId)))).data().count;check();
  const rows=all.flatMap(c=>c.rows),of=s=>rows.filter(r=>r.state===s),sum=x=>x.reduce((n,r)=>n+r.records,0),saved=of('saved'),left=of('left');
  ready=of('ready');const other=total-all.reduce((n,c)=>n+c.records,0);
  const gone=ready.reduce((n,r)=>n+r.gone,0);
  list.replaceChildren(
   ...table('Ready to Save',['Class','Subjects','Marks'],V46_CLASSES.map(c=>ready.filter(r=>r.classId===c)).filter(x=>x.length).map(x=>[x[0].classId,x.map(r=>r.name).join(', '),sum(x)])),
   ...(gone?[make('p',{textContent:'यीमध्ये '+gone+' अङ्क अहिले कक्षामा नभएका विद्यार्थीका हुन्, ती पुरानो पोर्टलमै रहन्छन्।'})]:[]),
   ...table('Not Matched',['Class','Subject','Reason'],left.map(r=>[r.classId,r.name+' ('+r.records+')',r.reason+(r.missing?.length?': '+r.missing.slice(0,8).join(', ')+(r.missing.length>8?' …':''):'')])));
  save.hidden=!ready.length;save.textContent='Save '+ready.length+' Subjects';
  return {total,text:total?'पुरानो पोर्टलमा '+total+' अङ्क छन्। यहाँ भइसकेका विषयका: '+sum(saved)+'। ल्याउन तयार: '+sum(ready)+'। नमिलेका: '+(sum(left)+other)+(other?' (तीमध्ये '+other+' को कक्षा चिनिएन)':'')+'।':'यस Exam Type को अङ्क पुरानो पोर्टलमा छैन।'};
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
