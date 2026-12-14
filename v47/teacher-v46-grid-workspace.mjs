import {createReadyGridData} from './ready-grid-data.mjs';
import {boundedReadBatch} from './bounded-read-batch.mjs';
// Same V46 configured entry renderer and Excel tools as Admin, but a separate
// least-privilege teacher adapter. Never read Admin drafts or publish results.
import {ConfiguredV46Grid,configuredGridSchema,assertDistinctGridSubjects,gridTerms,guardGridScopeChange} from './configured-v46-entry-grid.mjs';
import {selectedGridSubject,gridExcelSample,gridExcelCurrent,applyGridExcel,pasteGridSubject} from './v46-grid-excel.mjs';
import {readSmssMarksExcel} from './import-class-marks-excel.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {discoverVerifiedSubjectExamSettings} from './discover-subject-exam-settings.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {readElectiveSubjectRoster,selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {verifyStoredTeacherClassDraft} from './teacher-class-draft.mjs';
import {saveVerifiedTeacherClassDraft} from './save-verified-teacher-class-draft.mjs';
import {prepareTeacherInternalSave,finalizeTeacherInternalSave} from './teacher-internal-ledger-save.mjs';
import {loadAssignedLegacyMarks,createLegacyGridStudentReader} from './assigned-legacy-marks.mjs';
import {prepareLegacyDraftPrefill} from './legacy-draft-prefill.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';

export const teacherGridEligible=(classId,examId)=>/^(?:[1-9]|10)$/.test(classId)&&Object.hasOwn(gridTerms,examId);
export function mountTeacherV46Grid({root,connection,member,isCurrent,entryController}){
 if(member?.role!=='teacher'||!member.uid||!member.schoolId)throw Error('Verified Teacher required'); // verified session projection omits active; every operation rechecks live membership
 const {db,api,auth,authSdk}=connection,schoolId=member.schoolId,uid=member.uid;
 const actor=Object.freeze({uid,schoolId,role:'teacher',active:true});
 const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
 const $=id=>root.getElementById(id),work=$('work'),doc=work.ownerDocument;
 const filters=[$('classId'),$('draftTerm')],subject=$('subjectId'),subjectLabel=subject.closest('label'),refresh=$('loadAssignments');
 const single=doc.createElement('div');single.id='teacherSingleMode';$('teacherDraftArea').before(single);single.append($('teacherDraftArea'));
 const mode=doc.createElement('div');mode.className='marks-entry-mode';mode.setAttribute('aria-label','Marks entry mode');
 mode.innerHTML='<button type="button" id="teacherAllSubjects">All Subjects</button><button type="button" id="teacherSingleSubject">Single Subject</button>';
 work.prepend(mode);
 const panel=doc.createElement('section');panel.className='compact-marks-grid';panel.id='teacherAllMode';
 panel.innerHTML='<div class="marks-grid-tools"><button type="button" id="v46GridLoad" disabled>Show Students</button><button type="button" id="v46GridSample" disabled>Sample Excel</button><button type="button" id="v46GridExport" disabled>Export Excel</button><label class="marks-grid-import">Import Excel <input id="v46GridFile" aria-label="Import Excel" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled></label></div><label class="marks-student-search" hidden>Search <input type="search" id="v46GridSearch" placeholder="Name or roll number"></label><p id="v46GridStatus" role="status" aria-live="polite"></p><div id="v46GridBody"></div><div class="marks-actions marks-grid-footer"><button type="button" id="v46GridSave" disabled>Save</button></div>';
 work.append(panel);
 const all=$('teacherAllSubjects'),one=$('teacherSingleSubject'),body=$('v46GridBody'),load=$('v46GridLoad'),save=$('v46GridSave'),sample=$('v46GridSample'),exportExcel=$('v46GridExport'),file=$('v46GridFile'),search=$('v46GridSearch'),status=$('v46GridStatus');
 let grid=null,seq=0,busy=false,recovery=false,disposed=false,preferAll=true,previous=filters.map(f=>f.value);
 const ready=createReadyGridData();let prepareTimer;
 const selected=()=>[...subject.options].filter(o=>o.value).map(o=>o.value);
 const dirty=()=>!!grid&&(recovery||[...grid.drafts.values()].some(d=>d.dirty));
 const checkMode=()=>preferAll&&teacherGridEligible(filters[0].value,filters[1].value);
 const sync=()=>{
  const useGrid=checkMode();const waiting=refresh.disabled;all.disabled=busy||waiting||!teacherGridEligible(filters[0].value,filters[1].value);one.disabled=busy||waiting;
  mode.hidden=waiting&&!grid;
  all.setAttribute('aria-pressed',String(useGrid));one.setAttribute('aria-pressed',String(!useGrid));
  panel.hidden=!useGrid;single.hidden=useGrid;subjectLabel.hidden=useGrid;
  load.disabled=busy||refresh.disabled||!selected().length;
  const j=grid?.selectedSubjects.size===1?[...grid.selectedSubjects][0]:null,scope=j===null?null:grid.options.scopes[j];
  save.disabled=busy||recovery||!scope;sample.disabled=exportExcel.disabled=file.disabled=busy||recovery||!scope;
  search.closest('label').hidden=!grid;save.parentElement.hidden=!grid;body.inert=busy||recovery;
  setRevisionAction(save,scope?.revision,'assigned subject draft (not published)');
 };
 const clear=()=>{clearTimeout(prepareTimer);ready.invalidate();seq++;grid?.destroy();grid=null;recovery=false;search.value='';file.value='';status.textContent='';sync()};
 const changed=event=>{
  if(!guardGridScopeChange({event,filters,previous,busy,dirty:dirty(),confirmDiscard:()=>window.confirm('असुरक्षित अङ्क हटाउने?')}))return;
  clear();previous=filters.map(f=>f.value);sync();schedulePreparation();
 };
 // Mode changes cannot hide or discard an unsaved draft without confirmation.
 const switchMode=wantAll=>{
  if(busy||refresh.disabled||entryController.hasPendingOperation?.()||wantAll&&!teacherGridEligible(filters[0].value,filters[1].value)||wantAll===checkMode())return;
  if((dirty()||entryController.hasPendingChanges?.())&&!window.confirm('असुरक्षित अङ्क हटाउने?'))return;
  if(wantAll&&entryController.discardLocalDraft?.()!==true)return;
  clear();preferAll=wantAll;sync();schedulePreparation();
 };
 all.onclick=()=>switchMode(true);one.onclick=()=>switchMode(false);
 const onRefresh=event=>{if(busy||dirty()&&!window.confirm('असुरक्षित अङ्क हटाएर Refresh गर्ने?')){event.preventDefault();event.stopImmediatePropagation();return;}clear()};
 refresh.addEventListener('click',onRefresh,true);
 for(const filter of filters)filter.addEventListener('change',changed,true);
 const observer=new MutationObserver(()=>{if(work.hidden){clear();return}if(!grid&&!busy)previous=filters.map(f=>f.value);sync();schedulePreparation()});
 observer.observe(work,{attributes:true,attributeFilter:['hidden']});
 observer.observe(refresh,{attributes:true,attributeFilter:['disabled']});
 observer.observe(subject,{childList:true});
 observer.observe(filters[0],{childList:true});
 const scopeCheck=(n,classId,examId)=>()=>{if(disposed||!isCurrent()||seq!==n||auth.currentUser?.uid!==uid||work.hidden||filters[0].value!==classId||filters[1].value!==examId||!checkMode())throw Error('Teacher scope changed; Reload')};
 const verify=async check=>{check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');const m=await verifySchoolSession({schoolId,uid,readDocument:async path=>{const snap=await serverApi.getDoc(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});check();if(m.role!=='teacher')throw Error('Teacher membership revoked')};
 const duty=(subjectId,classId,check)=>verifyTeacherSubjectAssignment({db,api:serverApi,actor,schoolId,classId,subjectId,revalidate:check});
 const setBusy=value=>{busy=value;sync()};
 async function prepareGrid(classId,examId,ids,check){
   await verify(check);
   if(!ids.length||new Set(ids).size!==ids.length||ids.length>100)throw Error('Verified assigned subjects required');
   // These options were enumerated by the existing duty controller; never
   // trust DOM alone. Verify every selected ID against the current server duty.
   const assigned=await boundedReadBatch(ids,2,subjectId=>duty(subjectId,classId,check),check);
   const roster=await loadDisplayClassRoster({db,api:serverApi,actor,schoolId,classId});check();
   if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive roster');
   const studentReader=createLegacyGridStudentReader({db,api:serverApi,actor,schoolId,classId,term:examId,assertCurrent:check,roster});
   const scopes=[],skipped=[];let reviewCount=0;
   const loaded=await boundedReadBatch(assigned,2,async assignedSubject=>{
    const subjectId=assignedSubject.subjectId,context={schoolId,classId,subjectId,examId};
    const settings=await discoverVerifiedSubjectExamSettings({db,api:serverApi,...context,revalidate:check});check();
    let schema;try{schema=configuredGridSchema({...context,settings})}catch{return {skipped:assignedSubject.subjectName}}
    const elective=await readElectiveSubjectRoster({db,api:serverApi,actor,schoolId,classId,subjectId,expectedStudentIds:roster.studentIds,assertCurrent:check});check();
    if(elective&&(!elective.complete||!elective.count||roster.mode!=='ready')){return {skipped:assignedSubject.subjectName};}
    const scoped=selectSubjectDraftRoster(roster,elective);
    const snap=await serverApi.getDoc(api.doc(db,'schools',schoolId,'teacher_mark_drafts',uid,'class_drafts',settings.settingsId));check();
    const restored=snap.exists()?verifyStoredTeacherClassDraft({actor,...context,settings,expectedStudentIds:scoped.studentIds,stored:snap.data()}):null;
    let entries=restored?.entries??[],needsReview=false;
    if(!restored){
     const history=await loadAssignedLegacyMarks({db,api:serverApi,actor,schoolId,classId,subjectId,term:examId,assertCurrent:check,studentReader});check();
     const prefill=prepareLegacyDraftPrefill({history,settings,studentIds:scoped.studentIds});entries=prefill.entries;
     needsReview=!!(prefill.reason||prefill.skipped);
    }
    await duty(subjectId,classId,check);
    return {scope:{name:assignedSubject.subjectName,context,settings,schema,studentIds:scoped.studentIds,loadedContext:subjectDraftLoadedContext(scoped,settings),saved:new Map(entries.map(row=>[row.studentId,row])),revision:restored?.revision??0},needsReview};
   },check);
   for(const item of loaded){if(item.skipped!==undefined)skipped.push(item.skipped);else{scopes.push(item.scope);if(item.needsReview)reviewCount++;}}
   await verify(check);if(scopes.length){assertDistinctGridSubjects(scopes);if(roster.count*scopes.length>12000)throw Error('Grid too large; use Single Subject');}
   return {roster,scopes,skipped,reviewCount};
 }
 const gridKey=(classId,examId,ids)=>JSON.stringify([seq,uid,schoolId,classId,examId,ids]);
 const preparationCheck=(n,classId,examId,ids)=>{const check=scopeCheck(n,classId,examId),key=JSON.stringify(ids);return ()=>{check();if(refresh.disabled||JSON.stringify(selected())!==key)throw Error('Teacher assignment selection changed; Refresh');}};
 function schedulePreparation(){
  clearTimeout(prepareTimer);
  if(disposed||busy||grid||!isCurrent()||work.hidden||!checkMode()||refresh.disabled||!selected().length||auth.currentUser?.uid!==uid)return;
  prepareTimer=setTimeout(()=>{
   if(disposed||busy||grid||!isCurrent()||work.hidden||!checkMode()||refresh.disabled||auth.currentUser?.uid!==uid)return;
   const classId=filters[0].value,examId=filters[1].value,ids=selected(),check=preparationCheck(seq,classId,examId,ids);
   if(!ids.length)return;
   void ready.start(gridKey(classId,examId,ids),()=>prepareGrid(classId,examId,ids,check)).catch(()=>{});
  },350);
 }
 schedulePreparation();
 load.onclick=async()=>{
  if(busy||!checkMode()||refresh.disabled)return;
  if(dirty()&&!window.confirm('असुरक्षित अङ्क हटाउने?'))return;
  clearTimeout(prepareTimer);if(grid)clear();
  previous=filters.map(f=>f.value);const n=seq,classId=filters[0].value,examId=filters[1].value,ids=selected(),check=preparationCheck(n,classId,examId,ids);
  setBusy(true);status.textContent='Mark Entry लोड हुँदैछ…';
  try{
   const {roster,scopes,skipped,reviewCount}=await ready.take(gridKey(classId,examId,ids),()=>prepareGrid(classId,examId,ids,check));check();
   await verify(check);
   await boundedReadBatch(ids,8,subjectId=>duty(subjectId,classId,check),check);
   await verify(check);
   if(!scopes.length){status.textContent='Single Subject प्रयोग गर्नुहोस्।';return;}
   const students=[...roster.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id)).map(s=>({...s,studentNameEnglish:studentDisplayName(s)}));
   const applicable=(student,name)=>scopes.find(s=>s.name===name)?.studentIds.includes(student.id)===true;
   grid=new ConfiguredV46Grid(body,{classNo:classId,term:gridTerms[examId],examId,students,subjects:scopes.map(s=>s.name),scopes,records:[],canView:applicable,canEdit:(student,name)=>!disposed&&isCurrent()&&auth.currentUser?.uid===uid&&applicable(student,name),message:s=>{status.textContent=s}});
   grid.selectedSubjects.add(0);grid.render();
   status.textContent=roster.count+' विद्यार्थी · '+scopes.length+' विषय'+(skipped.length?' · Single Subject: '+skipped.join(', '):'')+(reviewCount?' · पुराना अङ्क जाँच्नुहोस्।':'');
  }catch(e){if(n===seq&&!disposed){clear();status.textContent='अङ्क खोल्न सकिएन: '+neError(e)}}
  finally{setBusy(false)}
 };
 const syncAfterEdit=()=>queueMicrotask(()=>{if(!disposed)sync()});
 body.addEventListener('input',syncAfterEdit);body.addEventListener('change',syncAfterEdit);search.oninput=()=>grid?.filter(search.value);
 const download=(blob,name)=>{const url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=name;doc.body.append(a);try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}};
 const withScope=async action=>{
  if(busy||recovery||!grid)return;const current=grid,n=seq,classId=filters[0].value,examId=filters[1].value,check=scopeCheck(n,classId,examId);
  setBusy(true);try{await verify(check);const target=selectedGridSubject(current);await duty(target.scope.context.subjectId,classId,check);check();if(grid!==current)throw Error('Grid changed');await action({current,target,check,classId,verifyDuty:()=>duty(target.scope.context.subjectId,classId,check)});}
  catch(e){if(n===seq&&!disposed)status.textContent=neError(e)}finally{setBusy(false)}
 };
 sample.onclick=()=>withScope(({current,target})=>download(gridExcelSample(current),'SMSS-'+target.scope.context.subjectId+'-Sample.xlsx'));
 exportExcel.onclick=()=>withScope(({current,target})=>download(gridExcelCurrent(current),'SMSS-'+target.scope.context.subjectId+'-Marks.xlsx'));
 file.onchange=()=>{const f=file.files?.[0];file.value='';if(!f)return;return withScope(async({current,target,check,verifyDuty})=>{const rows=await readSmssMarksExcel(f,target.args);await verifyDuty();check();if(!window.confirm('फारामका अङ्क Excel बाट बदल्ने?'))return;const count=applyGridExcel(current,target.j,rows);status.textContent=count+' विद्यार्थीका अङ्क भरिए।';})};
 body.addEventListener('paste',event=>{const input=event.target,text=event.clipboardData?.getData('text/plain');if(busy||recovery||!grid||!input?.matches?.('input[data-grid-key]')||!text||!/[\t\r\n]/.test(text))return;event.preventDefault();try{scopeCheck(seq,filters[0].value,filters[1].value)();const count=pasteGridSubject(grid,{text,i:Number(input.dataset.gridSi),j:Number(input.dataset.gridSj),key:input.dataset.gridKey});status.textContent=count+' कोठामा अङ्क भरिए।';sync()}catch(e){status.textContent=neError(e)}});
 save.onclick=async()=>{
  if(busy||recovery||!grid)return;const current=grid,n=seq,classId=filters[0].value,examId=filters[1].value,check=scopeCheck(n,classId,examId);let plan;
  try{check();plan=current.prepareSubject()}catch(e){status.textContent=neError(e);return}
  setBusy(true);current.busy=true;
  try{await verify(check);const s=plan.scope;await duty(s.context.subjectId,classId,check);check();
   const internalArgs={db,api,auth,actor,scope:s.context,loadedContext:s.loadedContext,subjectName:s.name,check};
   const internal=await prepareTeacherInternalSave(internalArgs);
   if(!confirmSaveReview('Class: '+classId+' | Term: '+examId+' | Subject: '+s.name+'\nStudents: '+s.studentIds.length+'\n'+(internal?'Save marks in school-internal ledger.':'Save for Admin review only; internal Ledger Save is not enabled.'),s.revision>0?'Update':'Save'))return;
   const result=await saveVerifiedTeacherClassDraft({db,api,auth,actor,...s.context,drafts:plan.drafts,expectedRevision:s.revision,loadedContext:s.loadedContext});check();
   if(result.rosterReverified!==true)throw Error('Saved revision verification incomplete');
   if(internal){const ledger=await finalizeTeacherInternalSave({...internalArgs,...internal,expectedDraftRevision:result.revision});if(ledger.schoolInternalSaved!==true)throw Error('Ledger Save not verified');}
   s.revision=result.revision;for(const [key,d] of current.drafts)if(Number(key.split(':')[1])===plan.j)d.dirty=false;
   status.textContent=s.name+' · '+result.rosterCount+' विद्यार्थी · '+(internal?'Ledger Save सफल।':'Admin review का लागि सुरक्षित।');
   window.alert(internal?(result.revision>1?'Updated successfully.':'Saved successfully.'):'Saved for Admin review. Ledger Save is not enabled for this scope.');
  }catch(e){if(n===seq&&!disposed){recovery=true;status.textContent='Save पुष्टि भएन। अङ्क यहीँ सुरक्षित राखिएको छ; फेरि Save नगर्नुहोस्। '+neError(e.cause??e)}}
  finally{current.busy=false;setBusy(false)}
 };
 const dispose=()=>{disposed=true;observer.disconnect();refresh.removeEventListener('click',onRefresh,true);for(const filter of filters)filter.removeEventListener('change',changed,true);clear();panel.remove();mode.remove()};
 dispose.hasPendingChanges=dirty;dispose.hasPendingOperation=()=>busy;sync();return dispose;
}
