import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {createReadyGridData} from './ready-grid-data.mjs';
import {boundedReadBatch} from './bounded-read-batch.mjs';
// Same V46 configured entry renderer and Excel tools as Admin, but a separate
// least-privilege teacher adapter. Never read Admin drafts or publish results.
import {ConfiguredV46Grid,configuredGridSchema,assertDistinctGridSubjects,gridTerms,guardGridScopeChange,blockSaveOnMistakes} from './configured-v46-entry-grid.mjs';
import {selectedGridSubject,gridExcelSample,gridExcelCurrent,applyGridExcel,pasteGridSubject} from './v46-grid-excel.mjs';
import {readSmssMarksExcel} from './import-class-marks-excel.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifyTeacherSubjectAssignment} from './verified-teacher-subject-assignment.mjs';
import {discoverVerifiedSubjectExamSettings} from './discover-subject-exam-settings.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
import {readTeacherSubjectRoster,subjectFault,subjectFaultText,closedText} from './teacher-subject-opening.mjs';
import {ASK_EXAM_FIRST} from './exam-choice.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {saveTeacherMarksToMainLedger} from './teacher-direct-main-ledger-save.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {readElectiveManifest} from './elective-roster-manifest.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';

export const teacherGridEligible=(classId,examId)=>/^(?:[1-9]|1[0-2])$/.test(classId)&&Object.hasOwn(gridTerms,examId);
export function mountTeacherV46Grid({root,connection,member,isCurrent,entryController,initialSubject=null}){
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
 const selected=()=>[...subject.options].filter(o=>o.value&&!o.dataset.closed).map(o=>o.value);
 const dirty=()=>!!grid&&(recovery||[...grid.drafts.values()].some(d=>d.dirty));
 // Until a Term is chosen the page already looks the way it will after the choice.
 const eligible=()=>teacherGridEligible(filters[0].value,filters[1].value||'1st'),checkMode=()=>preferAll&&eligible();
 const sync=()=>{
  const useGrid=checkMode();const waiting=refresh.disabled;all.disabled=busy||waiting||!eligible();one.disabled=busy||waiting;
  mode.hidden=waiting&&!grid;
  all.setAttribute('aria-pressed',String(useGrid));one.setAttribute('aria-pressed',String(!useGrid));
  panel.hidden=!useGrid;single.hidden=useGrid;subjectLabel.hidden=useGrid;
  load.disabled=busy||refresh.disabled;
  const j=grid?.selectedSubjects.size===1?[...grid.selectedSubjects][0]:null,scope=j===null?null:grid.options.scopes[j];
  save.disabled=busy||recovery||!scope||scope.classRosterCount>MAX_CLASS_STUDENTS;sample.disabled=exportExcel.disabled=file.disabled=busy||recovery||!scope;
  search.closest('label').hidden=!grid;save.parentElement.hidden=!grid;body.inert=busy||recovery;
  setRevisionAction(save,scope?.revision,'Main Mark Ledger (not published)');
 };
 const clear=()=>{clearTimeout(prepareTimer);ready.invalidate();seq++;grid?.destroy();grid=null;recovery=false;search.value='';file.value='';status.textContent='';delete status.dataset.loadPhase;delete status.dataset.errorCode;delete status.dataset.errorMessage;sync()};
 const changed=event=>{
  if(!guardGridScopeChange({event,filters,previous,busy,dirty:dirty(),confirmDiscard:()=>window.confirm('असुरक्षित अङ्क हटाउने?')}))return;
  clear();previous=filters.map(f=>f.value);sync();schedulePreparation();
 };
 // Mode changes cannot hide or discard an unsaved draft without confirmation.
 const switchMode=wantAll=>{
  if(busy||refresh.disabled||entryController.hasPendingOperation?.()||wantAll&&!eligible()||wantAll===checkMode())return;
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
   status.dataset.loadPhase='verify-session';await verify(check);
   if(!ids.length||new Set(ids).size!==ids.length||ids.length>100)throw Error('Verified assigned subjects required');
   // These options were enumerated by the existing duty controller; never
   // trust DOM alone. Verify every selected ID against the current server duty.
   status.dataset.loadPhase='verify-assigned-subjects';const assigned=await boundedReadBatch(ids,8,subjectId=>duty(subjectId,classId,check),check);
   status.dataset.loadPhase='load-class-roster';const roster=await loadDisplayClassRoster({db,api:serverApi,actor,schoolId,classId});check();
   if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive roster');
   const scopes=[],skipped=[],undecided=[],closed=[];
   const openSubject=async assignedSubject=>{
    const subjectId=assignedSubject.subjectId,context={schoolId,classId,subjectId,examId};
    status.dataset.loadPhase='load-subject-settings';const settings=await discoverVerifiedSubjectExamSettings({db,api:serverApi,...context,revalidate:check});check();
    let schema;try{schema=configuredGridSchema({...context,settings})}catch{return {skipped:assignedSubject.subjectName}}
    status.dataset.loadPhase='load-elective-roster';const elective=await readTeacherSubjectRoster({roster,db,api:serverApi,actor,schoolId,classId,subjectId,assertCurrent:check});check();
    if(elective&&(!elective.complete||!elective.count||roster.mode!=='ready')){return {undecided:assignedSubject.subjectName};}
    const scoped=selectSubjectDraftRoster(roster,elective);
    // Main Mark Ledger is the sole live teacher save source.
    // Firestore Rules intentionally deny reads of the class manifest and
    // ledger until the school's shared Main Mark Ledger feature is enabled.
    // Keep the V46-compatible Draft-only grid without probing either path.
    status.dataset.loadPhase='read-school-ledger-gate';const schoolSnap=await serverApi.getDoc(api.doc(db,'schools',schoolId));check();
    const schoolData=schoolSnap.exists()?schoolSnap.data():null;
    const ledgerReadable=schoolData?.sparkReviewedClassSavesEnabled===true&&schoolData?.sparkAssignedTeacherInternalSaveEnabled===true&&roster.mode==='ready';
    if(!ledgerReadable)return {skipped:assignedSubject.subjectName};
    let ledgerSnap=null,manifestSnap=null;
    if(ledgerReadable){
     status.dataset.loadPhase='read-class-roster-manifest';manifestSnap=await serverApi.getDoc(api.doc(db,'schools',schoolId,'class_roster_manifests',classId));check();
     status.dataset.loadPhase='read-shared-main-ledger';ledgerSnap=await serverApi.getDoc(api.doc(db,'schools',schoolId,'spark_reviewed_class_saves',settings.settingsId));check();
    }
    const electiveDoc=ledgerSnap?.exists()&&scoped.elective?await readElectiveManifest({db,api:serverApi,schoolId,classId,subjectId,get:r=>serverApi.getDoc(r)}):undefined;check();
    const savedLedger=ledgerSnap?.exists()?verifyReviewedClassSnapshot({schoolId,...context,manifest:manifestSnap.data(),settings:{...settings,id:settings.settingsId},saved:ledgerSnap.data(),elective:electiveDoc}):null;
    await duty(subjectId,classId,check);
    return {openChoices:elective?.openChoices??0,scope:{name:assignedSubject.subjectName,context,settings,schema,studentIds:scoped.studentIds,classRosterCount:roster.count,loadedContext:subjectDraftLoadedContext(scoped,settings),saved:new Map((savedLedger?.entries??[]).map(row=>[row.studentId,row])),revision:savedLedger?.saveRevision??0}};
   };
   // A fault in one subject's own records closes that subject only, and says why.
   const loaded=await boundedReadBatch(assigned,8,async assignedSubject=>{
    try{return await openSubject(assignedSubject)}
    catch(e){check();if(!subjectFault(e))throw e;return {closed:{name:assignedSubject.subjectName,reason:subjectFaultText(e)}}}
   },check);
   let openChoices=0;
   for(const item of loaded){openChoices=Math.max(openChoices,item.openChoices??0);if(item.closed!==undefined)closed.push(item.closed);else if(item.skipped!==undefined)skipped.push(item.skipped);else if(item.undecided!==undefined)undecided.push(item.undecided);else{
    // Two subjects of the same name: the second stays closed, the rest of the class opens.
    try{assertDistinctGridSubjects([...scopes,item.scope])}catch{closed.push({name:item.scope.name,reason:'यही नामको विषय दोहोरो छ'});continue}
    scopes.push(item.scope);}}
   status.dataset.loadPhase='final-session-check';await verify(check);if(scopes.length){assertDistinctGridSubjects(scopes);if(roster.count*scopes.length>12000)throw Error('Grid too large; use Single Subject');}
   return {roster,scopes,skipped,undecided,closed,openChoices};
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
  if(!filters[1].value){status.textContent=ASK_EXAM_FIRST;filters[1].focus();return}
  if(!selected().length){status.textContent=$('subjectNotice')?.textContent||$('message').textContent;return}
  if(dirty()&&!window.confirm('असुरक्षित अङ्क हटाउने?'))return;
  clearTimeout(prepareTimer);if(grid)clear();
  previous=filters.map(f=>f.value);const n=seq,classId=filters[0].value,examId=filters[1].value,ids=selected(),check=preparationCheck(n,classId,examId,ids);
  setBusy(true);status.textContent='Loading…';status.dataset.loadPhase='prepare-grid';
  try{
   const {roster,scopes,skipped,undecided,closed,openChoices}=await ready.take(gridKey(classId,examId,ids),()=>prepareGrid(classId,examId,ids,check));check();
   await verify(check);
   await boundedReadBatch(ids,8,subjectId=>duty(subjectId,classId,check),check);
   await verify(check);
   const notes=(skipped.length?' · Single Subject: '+skipped.join(', '):'')+(undecided.length?' · विद्यार्थीको Optional Subject छान्न बाँकी: '+undecided.join(', ')+'। School Admin लाई भन्नुहोस्।':'')+(closed.length?' · नखुलेका विषय: '+closedText(closed)+'। School Admin लाई भन्नुहोस्।':'');
   if(!scopes.length){status.textContent=undecided.length||closed.length?'विद्यार्थी देखाउन मिलेन'+notes:'Single Subject प्रयोग गर्नुहोस्।';return;}
   const students=[...roster.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id)).map(s=>({...s,studentNameEnglish:studentDisplayName(s)}));
   const applicable=(student,name)=>scopes.find(s=>s.name===name)?.studentIds.includes(student.id)===true;
   grid=new ConfiguredV46Grid(body,{classNo:classId,term:gridTerms[examId],examId,students,subjects:scopes.map(s=>s.name),scopes,records:[],canView:applicable,canEdit:(student,name)=>!disposed&&isCurrent()&&auth.currentUser?.uid===uid&&applicable(student,name),message:s=>{status.textContent=s}});
   grid.selectedSubjects.add(Math.max(0,scopes.findIndex(s=>s.context.subjectId===initialSubject)));grid.render();
   status.textContent=roster.count+' विद्यार्थी · '+scopes.length+' विषय'+(openChoices?' · '+openChoices+' Optional Subject छनोट बाँकी छ; छानेका विद्यार्थी मात्र देखाइएको छ। School Admin लाई भन्नुहोस्।':'')+notes;
  }catch(e){if(n===seq&&!disposed){const phase=status.dataset.loadPhase??'unknown';status.dataset.errorCode=String(e?.code??'unknown');status.dataset.errorMessage=String(e?.message??e).slice(0,240);clear();status.dataset.loadPhase=phase;status.dataset.errorCode=String(e?.code??'unknown');status.dataset.errorMessage=String(e?.message??e).slice(0,240);status.textContent='अङ्क खोल्न सकिएन: '+neError(e)}}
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
  const pre=blockSaveOnMistakes(current,status);if(!pre)return;
  try{check();plan=current.prepareSubject()}catch(e){status.textContent=neError(e);window.alert('⚠️ Save भएन\n'+neError(e)+'\nOK थिचेर सच्याउनुहोस्।');return}
  if(plan.scope.classRosterCount>MAX_CLASS_STUDENTS){status.textContent='एउटा कक्षामा अधिकतम १०० विद्यार्थी मात्र Save गर्न मिल्छ। समीक्षा/Excel मात्र उपलब्ध छ।';return}
  setBusy(true);current.busy=true;
  try{await verify(check);const s=plan.scope;await duty(s.context.subjectId,classId,check);check();
   if(!confirmSaveReview('Class: '+classId+' | Term: '+examId+' | Subject: '+s.name+'\nStudents: '+s.studentIds.length+(pre.total?' | अनुपस्थित: '+pre.absent:'')+'\n✔ सबै अङ्क जाँचियो, गल्ती छैन।\nSave directly to the shared Main Mark Ledger. Online Result publication is separate.',s.revision>0?'Update':'Save'))return;
   const result=await saveTeacherMarksToMainLedger({db,api:serverApi,auth,actor, ...s.context,drafts:plan.drafts,loadedContext:s.loadedContext,expectedSaveRevision:s.revision,check});check();
   s.revision=result.saveRevision;for(const [key,d] of current.drafts)if(Number(key.split(':')[1])===plan.j)d.dirty=false;
   status.textContent=s.name+' · '+result.rosterCount+' विद्यार्थी · साझा Main Mark Ledger मा सुरक्षित। Online Result Publish गरिएको छैन।';
   window.alert((result.saveRevision>1?'Updated successfully.':'Saved successfully.')+'\n✅ '+s.name+' — '+result.rosterCount+' विद्यार्थीको अङ्क Main Ledger मा Save भयो। OK थिच्नुहोस्।');
  }catch(e){if(n===seq&&!disposed){recovery=true;status.textContent='Save पुष्टि भएन। अङ्क यहीँ सुरक्षित राखिएको छ; फेरि Save नगर्नुहोस्। '+neError(e.cause??e)}}
  finally{current.busy=false;setBusy(false)}
 };
 const dispose=()=>{disposed=true;observer.disconnect();refresh.removeEventListener('click',onRefresh,true);for(const filter of filters)filter.removeEventListener('change',changed,true);clear();panel.remove();mode.remove()};
 dispose.hasPendingChanges=dirty;dispose.hasPendingOperation=()=>busy;sync();return dispose;
}
