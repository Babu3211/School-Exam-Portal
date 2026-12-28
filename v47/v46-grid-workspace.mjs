import {createReadyGridData} from './ready-grid-data.mjs';
import {arrangeRegisteredPicker,reportSubjectNames} from './registered-subject-picker.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {selectedGridSubject,gridExcelSample,gridExcelCurrent,applyGridExcel,pasteGridSubject} from './v46-grid-excel.mjs';
import {readSmssMarksExcel} from './import-class-marks-excel.mjs';
import {ConfiguredV46Grid,configuredGridSchema,assertDistinctGridSubjects,gridTerms,guardGridScopeChange,blockSaveOnMistakes} from './configured-v46-entry-grid.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {readConfiguredSubjectScope} from './configured-subject-scope.mjs';
import {loadDisplayClassRoster} from './draft-roster-source.mjs';
import {readElectiveSubjectRoster,selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
import {verifyStoredCompleteClassDraft,verifyStoredCompleteClassDraftFor} from './restore-complete-class-draft.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {completeClassDraftId,CLASS_DRAFT_FORMAT} from './complete-class-draft-document.mjs';
import {saveVerifiedCompleteClassDraft} from './save-verified-class-draft.mjs';
import {canFinalizeAdminSubject,verifyAdminInternalSaveEnabled,finalizeVerifiedAdminSubject} from './admin-internal-subject-save.mjs';
import {savePrivateClassReview,loadCurrentPrivateClassReview} from './private-class-draft-review.mjs';
import {saveReviewedClass,readReviewedClass,verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {readElectiveManifest,isElectiveSubject} from './elective-roster-manifest.mjs';
import {saveSideBySide,saveStages} from './subjects-side-by-side.mjs';
import {sameFirestoreRecord} from './firestore-record-equality.mjs';
import {reviewedSaveReportAvailable} from './spark-reviewed-save-source.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {iemisEntryValues} from './iemis-entry.js';

// Keep the V46 subject order while overlapping at most two independent reads.
// Settle the entire batch before propagating failure; never start a later
// batch after a stale session or a rejected subject.
export const GRID_SUBJECT_READ_WINDOW=4;
// Up to four subjects load at once (faster Mark Entry); results keep source order.
// After any failure or stale scope no new subject starts; in-flight reads settle first.
export async function loadOrderedGridSubjects(subjects,load,check,width=GRID_SUBJECT_READ_WINDOW){
 const results=new Array(subjects.length);let next=0,failure=null;
 const worker=async()=>{
  while(!failure&&next<subjects.length){
   const i=next++;
   try{check();results[i]=await load(subjects[i]);check()}catch(e){failure??={e};}
  }
 };
 await Promise.all(Array.from({length:Math.min(width,subjects.length)},worker));
 if(failure)throw failure.e;
 return results;
}

// V46-style bulk prefetch, scoped to the selected school, class and term.
// Admin rules allow list; teacher drafts remain individual authorized reads.
export async function readAdminGridDraftInventory({db,api,schoolId,classId,examId,check}){
 check();
 const q=api.query(api.collection(db,'schools',schoolId,'class_mark_drafts'),api.where('classId','==',classId),api.where('examId','==',examId),api.limit(101));
 const snap=await api.getDocsFromServer(q);check();
 if(!Array.isArray(snap?.docs)||snap.docs.length>100)throw Error('Class Draft inventory exceeds limit');
 const drafts=new Map();
 for(const doc of snap.docs){
  const row=doc.data();
  if(!row||row.schoolId!==schoolId||row.classId!==classId||row.examId!==examId||!/^([A-Za-z0-9_-]{1,128})$/.test(row.subjectId)||doc.id!==completeClassDraftId({classId,examId,subjectId:row.subjectId})||drafts.has(doc.id)||doc.ref?.path!==undefined&&doc.ref.path!=='schools/'+schoolId+'/class_mark_drafts/'+doc.id)throw Error('Class Draft inventory scope mismatch');
  drafts.set(doc.id,row);
 }
 return drafts;
}

class RegisteredSubjectGrid extends ConfiguredV46Grid{
 render(){
  super.render();
  arrangeRegisteredPicker(this.root.querySelector('.iemis-subject-picker'),this.options.registered,this.options.scopes,this.options.missing);
 }
 // A whole subject exactly as shown, edited or not: earlier marks fill the form
 // without counting as an edit, yet still need one Save to reach the Main Ledger.
 // Same validator as an ordinary Save; an incomplete subject gives null.
 completeSubject(j){
  const scope=this.options.scopes[j],drafts=[];
  try{
   for(let i=0;i<this.options.students.length;i++){
    const student=this.options.students[i];
    if(!scope.studentIds.includes(student.id))continue;
    if(!this.selectedStudents.has(student.id)||!this.allowed(i,j))return null;
    const d=this.draft(i,j);
    if(d.isAbsent){drafts.push({studentId:student.id,isAbsent:true});continue}
    iemisEntryValues(scope.schema,d);
    drafts.push({studentId:student.id,isAbsent:false,values:Object.fromEntries(scope.schema.filter(c=>!c.readonly).map(c=>[c.storageKey,d.values[c.key]]))});
   }
   return drafts.length&&inspectConfiguredClassMarks({...scope.context,settings:scope.settings,expectedStudentIds:scope.studentIds,drafts}).complete?{j,scope,drafts}:null;
  }catch{return null}
 }
 changed(j){return [...this.drafts].some(([key,d])=>Number(key.split(':')[1])===j&&d.dirty)}
}
export function mountV46GridWorkspace({root,connection,member,isCurrent}){
 if(member.role!=='school_admin')return ()=>{};
 const {db,api,auth,authSdk}=connection,schoolId=member.schoolId;
 const actor={uid:member.uid,schoolId,role:'school_admin',active:true};
 const $=id=>root.getElementById(id),doc=$('work').ownerDocument;
 const panel=doc.createElement('section');
 panel.innerHTML='<h3>IEMIS Mark Entry (All Subjects in One Ledger)</h3><p>कक्षा र Exam Type छान्नुहोस्। एक पटकमा एउटा पूरा विषयका अङ्क सुरक्षित गर्नुहोस्।</p><button type="button" id="v46GridLoad">Show Students — IEMIS Grid</button><label>Search Students <input type="search" id="v46GridSearch" placeholder="Name, roll or registration number (if available)"></label><div class="marks-actions"><button type="button" id="v46GridSample" disabled>Download Sample Excel</button><button type="button" id="v46GridExport" disabled>Export Excel</button><label>Import Excel <input id="v46GridFile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled></label></div><p id="v46GridStatus" role="status" aria-live="polite"></p><p id="v46GridMissingSettings" role="status" hidden></p><section id="v46GridSavedSubjects" hidden aria-label="Saved subject drafts"><h4>Saved Subject Drafts</h4><p>समीक्षा गर्न सुरक्षित विषय छान्नुहोस्। यस सूचीले आधिकारिक प्रकाशन पुष्टि गर्दैन।</p><div id="v46GridSavedActions" class="marks-actions"></div></section><div id="v46GridBody"></div><button type="button" id="v46GridSave" disabled>Save Subject Draft (Not Published)</button> <button type="button" id="v46GridReview" disabled>Review Saved Subject (Private)</button><p id="v46GridReviewStatus" role="status" aria-live="polite"></p>';
 $('classSaveArea').before(panel);
 const missing=$('v46GridMissingSettings');
 const body=$('v46GridBody'),load=$('v46GridLoad'),save=$('v46GridSave'),search=$('v46GridSearch'),status=$('v46GridStatus');
 let grid=null,seq=0,busy=false,disposed=false,reviewedSchool=null;
 const ready=createReadyGridData();let prepareTimer;
 const sample=$('v46GridSample'),exportExcel=$('v46GridExport'),file=$('v46GridFile'),review=$('v46GridReview'),reviewStatus=$('v46GridReviewStatus');
 const internalSave=doc.createElement('button');internalSave.type='button';internalSave.id='v46GridReviewedSave';internalSave.textContent='Save Reviewed Marks';internalSave.hidden=true;internalSave.disabled=true;review.after(internalSave);
 const saveAll=doc.createElement('button');saveAll.type='button';saveAll.id='v46GridSaveAll';saveAll.hidden=true;internalSave.after(saveAll);
 let readyTimer=null;
 const selectedCleanScope=()=>{
  if(!grid||grid.selectedSubjects.size!==1)return null;
  const j=[...grid.selectedSubjects][0],scope=grid.options.scopes[j];
  if(!Number.isSafeInteger(scope?.revision)||scope.revision<1||[...grid.drafts].some(([key,d])=>Number(key.split(':')[1])===j&&d.dirty))return null;
  return {j,scope};
 };
 const savedPanel=$('v46GridSavedSubjects'),savedActions=$('v46GridSavedActions');
 const syncSavedSubjects=()=>{
  const entries=grid?.options.scopes.map((scope,j)=>({scope,j})).filter(({scope})=>Number.isSafeInteger(scope.revision)&&scope.revision>0)??[];
  savedPanel.hidden=entries.length===0;
  const key=JSON.stringify(entries.map(({scope,j})=>[j,scope.name,scope.revision]));
  if(savedActions.dataset.scopeKey!==key){savedActions.dataset.scopeKey=key;savedActions.replaceChildren();for(const {scope,j} of entries){const button=doc.createElement('button');button.type='button';button.dataset.savedSubject=String(j);button.textContent=scope.name+' · Revision '+scope.revision;button.onclick=()=>{if(disposed||busy||!grid||!isCurrent()||auth.currentUser?.uid!==actor.uid||grid.options.scopes[j]!==scope)return;grid.selectedSubjects.clear();grid.selectedSubjects.add(j);grid.render();grid.filter(search.value);onGridChange();};savedActions.append(button)}}
  for(const button of savedActions.querySelectorAll('button')){button.disabled=busy;button.setAttribute('aria-pressed',String(grid?.selectedSubjects.size===1&&grid.selectedSubjects.has(Number(button.dataset.savedSubject))));}
 };
 const internalAvailable=()=>reviewedSaveReportAvailable({school:reviewedSchool,actor,classId:$('schoolClass').value,term:$('term').value});
 // The existing reviewed-save service accepts complete ready-roster subjects
 // only. Keep private drafts explicit for unsupported/uncommissioned scopes.
 const canFinalize=scope=>!!scope&&canFinalizeAdminSubject({school:reviewedSchool,actor,...scope.context,loadedContext:scope.loadedContext});
 const waiting=()=>grid?grid.options.scopes.map((scope,j)=>({scope,j})).filter(({scope,j})=>canFinalize(scope)&&(!scope.inLedger||grid.changed(j))):[];
 const readyPlans=()=>waiting().map(({j})=>grid.completeSubject(j)).filter(Boolean);
 const syncSaveAll=()=>{clearTimeout(readyTimer);const count=grid?readyPlans().length:0;saveAll.hidden=!count;saveAll.disabled=busy||!count;saveAll.textContent='तयार '+count+' विषय एकैपटक Save गर्नुहोस्'};
 const syncExcel=()=>{const selected=grid?.selectedSubjects;const scope=selected?.size===1?grid.options.scopes[[...selected][0]]:null;setRevisionAction(save,scope?.revision,canFinalize(scope)?'one complete subject (school internal)':'one complete subject draft (not published)');const disabled=busy||!grid||grid.selectedSubjects.size!==1;sample.disabled=disabled;exportExcel.disabled=disabled;file.disabled=disabled;review.disabled=busy||!selectedCleanScope();internalSave.hidden=!internalAvailable()||canFinalize(scope);review.hidden=canFinalize(scope);if(reviewStatus)reviewStatus.hidden=canFinalize(scope);internalSave.disabled=busy||!internalAvailable()||!selectedCleanScope();syncSavedSubjects();saveAll.disabled=busy;clearTimeout(readyTimer);if(!grid)saveAll.hidden=true;else readyTimer=setTimeout(()=>{if(!disposed)syncSaveAll()},250);};
 const clear=()=>{clearTimeout(prepareTimer);ready.invalidate();seq++;reviewedSchool=null;missing.hidden=true;missing.textContent='';body.removeEventListener('input',onGridChange);body.removeEventListener('change',onGridChange);grid?.destroy();grid=null;delete savedActions.dataset.scopeKey;save.disabled=true;search.value='';file.value='';reviewStatus.textContent='';syncExcel();};
 const filters=[$('schoolClass'),$('term')];
 let previous=filters.map(f=>f.value);
 const supportsIemisGrid=()=>/^(?:[1-9]|1[0-2])$/.test($('schoolClass').value)&&($('term').value===''||Object.hasOwn(gridTerms,$('term').value));
 const syncWorkspaceMode=()=>{
  const supported=supportsIemisGrid();
  if(!supported&&grid)clear();
  // Reconcile both panels on every class/term change. Do not rely on a
  // transition flag: other verified login/layout handlers may also update
  // hidden state while the workspace is mounted.
  panel.hidden=!supported;
  $('classSaveArea').hidden=supported;
 };
 const changed=event=>{
  if(!guardGridScopeChange({event,filters,previous,busy,dirty:!!grid&&[...grid.drafts.values()].some(d=>d.dirty),confirmDiscard:()=>window.confirm('असुरक्षित अङ्क हटाएर कक्षा वा Term परिवर्तन गर्ने?')}))return;
  clear();previous=filters.map(f=>f.value);syncWorkspaceMode();status.textContent='';schedulePreparation();
 };
 for(const f of filters)f.addEventListener('change',changed,true);
 syncWorkspaceMode();
 const verify=async check=>{
  check();if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  const verified=await verifySchoolSession({schoolId,uid:actor.uid,readDocument:async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return s.exists()?s.data():null}});
  check();if(verified.role!=='school_admin')throw Error('School Admin required');
 };
 const scopeCheck=(n,classId,examId)=>()=>{if(disposed||!isCurrent()||seq!==n||auth.currentUser?.uid!==actor.uid||$('work').hidden||$('schoolClass').value!==classId||$('term').value!==examId)throw Error('School or selected class changed')};
 function setBusy(value){busy=value;load.disabled=value;save.disabled=value||!grid;body.inert=value;syncExcel()}
 async function prepareGrid(classId,examId,check){
   if(!/^(?:[1-9]|1[0-2])$/.test(classId)||!Object.hasOwn(gridTerms,examId))throw Error('IEMIS grid supports Classes 1–12 and four terms; use subject entry otherwise');
   await verify(check);
   const schoolSnapshot=await api.getDocFromServer(api.doc(db,'schools',schoolId));check();const school=schoolSnapshot.exists()?schoolSnapshot.data():null;
   // Independent, school-scoped reads; retain the same validation and final role check.
   const [inventory,roster,draftInventory]=await Promise.all([
    (async()=>{const subjects=(await readSchoolSubjectCatalog({db,api,actor,schoolId,schoolClass:classId,assertCurrent:check})).map(s=>({...s,schoolId,class:classId}));check();return readConfiguredSubjectScope({db,api,schoolId,classId,examId,assertCurrent:check,subjects})})(),
    loadDisplayClassRoster({db,api,actor,schoolId,classId}),
    readAdminGridDraftInventory({db,api,schoolId,classId,examId,check})
   ]);check();
   if(roster.students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in roster');
   const scopes=[],skipped=[],undecided=[],untaken=[];
   // Main Mark Ledger (saved by Admin or an assigned Teacher): shown in the grid when present,
   // so Admin always sees the current saved marks. Read only when the school uses the shared ledger.
   const ledgerOn=school?.sparkReviewedClassSavesEnabled===true&&school?.rosterManifestMode==='ready'&&roster.mode==='ready';
   let manifestRead=null;const classManifest=()=>manifestRead??=api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',classId)).then(m=>{check();return m.exists()?m.data():null});
   const ordered=orderV46SubjectRows(inventory.subjects,classId);
   const loaded=await loadOrderedGridSubjects(ordered,async sub=>{
    const context={schoolId,classId,subjectId:sub.id,examId},settingsId=completeClassDraftId(context);
    const settings={...inventory.settings.find(x=>x.subjectId===sub.id),settingsId};
    let schema;try{schema=configuredGridSchema({...context,settings})}catch{return {skipped:sub.name}}
    const elective=await readElectiveSubjectRoster({db,api,actor,schoolId,classId,subjectId:sub.id,expectedStudentIds:roster.studentIds,assertCurrent:check});check();
    if(elective&&(!elective.complete||!elective.count||roster.mode!=='ready')){return elective.complete&&roster.mode==='ready'?{untaken:sub.name}:{undecided:sub.name}}
    const scoped=selectSubjectDraftRoster(roster,elective);
    const stored=draftInventory.get(settingsId);
    const restored=stored?verifyStoredCompleteClassDraftFor({...context,settings,expectedStudentIds:scoped.studentIds,stored}):null;
    // Only marks saved here are shown: the Main Ledger first, then a saved Draft.
    // A subject with neither opens empty. Never save during load.
    let mainLedger=null;
    if(ledgerOn){
     const ledgerSnap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'spark_reviewed_class_saves',settingsId));check();
     if(ledgerSnap.exists()){
      const electiveDoc=scoped.elective?await readElectiveManifest({db,api,schoolId,classId,subjectId:sub.id}):undefined;check();
      mainLedger=verifyReviewedClassSnapshot({schoolId,...context,manifest:await classManifest(),settings,saved:ledgerSnap.data(),elective:electiveDoc});
     }
    }
    let entries=restored?.entries??[];
    // The Main Ledger holds the latest saved marks (Admin's own Save ends there; a Teacher saves only there).
    if(mainLedger)entries=mainLedger.entries;
    return {scope:{name:sub.name,context,settings,schema,studentIds:scoped.studentIds,loadedContext:subjectDraftLoadedContext(scoped,settings),saved:new Map(entries.map(row=>[row.studentId,row])),revision:restored?.revision??0,inLedger:!!mainLedger}};
   },check);
   for(const item of loaded){
    if(item.skipped!==undefined){skipped.push(item.skipped);continue}
    if(item.undecided!==undefined){undecided.push(item.undecided);continue}
    if(item.untaken!==undefined){untaken.push(item.untaken);continue}
    scopes.push(item.scope);
   }
   if(scopes.length){assertDistinctGridSubjects(scopes);if(roster.count*scopes.length>12000)throw Error('Class grid too large; use subject-specific entry');}
   await verify(check);check();
   return {inventory,roster,scopes,skipped,undecided,untaken,school};
 }
 const gridKey=(classId,examId)=>JSON.stringify([seq,actor.uid,schoolId,classId,examId]);
 function schedulePreparation(){
  clearTimeout(prepareTimer);
  prepareTimer=setTimeout(()=>{
   if(disposed||busy||grid||!isCurrent()||$('work').hidden||panel.hidden||auth.currentUser?.uid!==actor.uid)return;
   const classId=$('schoolClass').value,examId=$('term').value,n=seq;
   if(!/^(?:[1-9]|1[0-2])$/.test(classId)||!Object.hasOwn(gridTerms,examId))return;
   const check=scopeCheck(n,classId,examId);
   void ready.start(gridKey(classId,examId),()=>prepareGrid(classId,examId,check)).catch(()=>{});
  },350);
 }
 const prepObserver=new MutationObserver(()=>{if($('work').hidden||panel.hidden){clearTimeout(prepareTimer);ready.invalidate();}else schedulePreparation()});
 prepObserver.observe($('work'),{attributes:true,attributeFilter:['hidden']});
 prepObserver.observe(panel,{attributes:true,attributeFilter:['hidden']});
 schedulePreparation();
 load.onclick=async()=>{
  if(busy||disposed)return;
  if(!$('term').value){status.textContent='पहिले Exam Type छान्नुहोस्।';$('term').focus();return}
  if(grid&&[...grid.drafts.values()].some(d=>d.dirty)&&!window.confirm('असुरक्षित सम्पादन हटाएर पुनः लोड गर्ने?'))return;
  clearTimeout(prepareTimer);if(grid)clear();
  previous=filters.map(f=>f.value);const n=seq,classId=$('schoolClass').value,examId=$('term').value,check=scopeCheck(n,classId,examId);setBusy(true);
  try{
   status.textContent='Loading…';
   const {inventory,roster,scopes,skipped,undecided,untaken,school}=await ready.take(gridKey(classId,examId),()=>prepareGrid(classId,examId,check));check();
   await verify(check);reviewedSchool=school;
   // Only configured subjects are selectable. Keep an actionable Settings notice separate from the picker.
   const names=inventory.unconfiguredSubjects.map(s=>s.name);
   missing.textContent=[reportSubjectNames(names,names.length).trim(),skipped.length?'Single Subject मा खोल्नुहोस्: '+skipped.join(', ')+'।':'',undecided.length?'केही विद्यार्थीको Optional Subject छानिएको छैन, त्यसैले यी विषय खुलेनन्: '+undecided.join(', ')+'। Students > Class '+classId+' > Optional Subjects मा छान्नुहोस्।':'',untaken.length?'कुनै विद्यार्थीले नलिएको विषय: '+untaken.join(', ')+'।':''].filter(Boolean).join(' ');
   missing.hidden=!missing.textContent;
   if(!scopes.length){status.textContent='अङ्क राख्न मिल्ने विषय भेटिएन।';return;}
   const students=[...roster.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id)).map(s=>({...s,studentNameEnglish:studentDisplayName(s)}));
   const applicable=(student,name)=>scopes.find(s=>s.name===name)?.studentIds.includes(student.id)===true;
   grid=new RegisteredSubjectGrid(body,{registered:orderV46SubjectRows(inventory.registeredSubjects,classId),missing:inventory.unconfiguredSubjects,classNo:classId,term:gridTerms[examId],examId,students,subjects:scopes.map(s=>s.name),scopes,records:[],canView:applicable,canEdit:(student,name)=>!disposed&&isCurrent()&&auth.currentUser?.uid===actor.uid&&applicable(student,name),message:s=>{status.textContent=s}});
   grid.selectedSubjects.add(0);grid.render();
   // Register AFTER the renderer's own synchronous input/change listeners.
   // The current edit is now in the draft before checking review eligibility.
   body.addEventListener('input',onGridChange);
   body.addEventListener('change',onGridChange);
   status.textContent=roster.count+' विद्यार्थी · '+scopes.length+' विषय';
  }catch(e){if(n===seq&&!disposed){clear();status.textContent='IEMIS Grid खोल्न सकिएन: '+neError(e)}}
  finally{setBusy(false)}
 };
 search.oninput=()=>grid?.filter(search.value);
 const onGridChange=()=>{reviewStatus.textContent='';syncExcel()};

 function download(blob,name){const url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=name;try{doc.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
 async function exportSubject(make,suffix){
  if(busy||!grid||disposed)return;
  const current=grid,n=seq,check=scopeCheck(n,$('schoolClass').value,$('term').value);
  setBusy(true);try{await verify(check);check();if(grid!==current)throw Error('Grid changed');const {scope}=selectedGridSubject(current);download(make(current),['SMSS',scope.context.classId,scope.context.examId,scope.context.subjectId,suffix].join('-')+'.xlsx')}
  catch(e){if(n===seq&&!disposed)status.textContent=neError(e)}
  finally{setBusy(false)}
 }
 sample.onclick=()=>void exportSubject(gridExcelSample,'Sample');
 exportExcel.onclick=()=>void exportSubject(gridExcelCurrent,'Marks');
 file.onchange=async()=>{
  const selectedFile=file.files?.[0];file.value='';
  if(!selectedFile||busy||!grid||disposed)return;
  const current=grid,n=seq,check=scopeCheck(n,$('schoolClass').value,$('term').value);
  setBusy(true);
  try{await verify(check);const {j,args}=selectedGridSubject(current);const drafts=await readSmssMarksExcel(selectedFile,args);check();
   if(grid!==current)throw Error('Grid changed');
   if(!window.confirm('छानिएको विषयका हाल फाराममा भएका अङ्क Excel बाट बदल्ने? अङ्क स्वतः सुरक्षित हुँदैनन्।'))return;
   check();const count=applyGridExcel(current,j,drafts);reviewStatus.textContent='';status.textContent=count+' विद्यार्थीका अङ्क फाराममा भरिए। Save गर्नुअघि जाँच्नुहोस्।';
  }catch(e){if(n===seq&&!disposed)status.textContent='Excel Import असफल: '+neError(e)}
  finally{setBusy(false)}
 };
 body.addEventListener('paste',event=>{
  const input=event.target;
  if(!input?.matches?.('input[data-grid-key]')||!grid||busy||disposed)return;
  const value=event.clipboardData?.getData('text/plain');
  if(!value||!/[\t\r\n]/.test(value))return;
  event.preventDefault();
  try{scopeCheck(seq,$('schoolClass').value,$('term').value)();const count=pasteGridSubject(grid,{text:value,i:Number(input.dataset.gridSi),j:Number(input.dataset.gridSj),key:input.dataset.gridKey});onGridChange();status.textContent=count+' कोठामा अङ्क भरिए। Save गरिएको छैन।'}
  catch(e){status.textContent=neError(e)}
 });
 save.onclick=async()=>{
  if(busy||!grid||disposed)return;const current=grid,n=seq,classId=$('schoolClass').value,examId=$('term').value,check=scopeCheck(n,classId,examId);
  // Earlier marks shown unchanged may be saved as they are, once, when complete.
  const only=grid.selectedSubjects.size===1?[...grid.selectedSubjects][0]:null;
  const asShown=only!==null&&!grid.options.scopes[only].inLedger&&!grid.changed(only)&&canFinalize(grid.options.scopes[only])?grid.completeSubject(only):null;
  let plan;const pre=asShown?{total:asShown.drafts.length,absent:asShown.drafts.filter(d=>d.isAbsent).length}:blockSaveOnMistakes(grid,status);if(!pre)return;
  try{check();plan=asShown??grid.prepareSubject()}catch(e){status.textContent=neError(e);window.alert('⚠️ Save भएन\n'+neError(e)+'\nOK थिचेर सच्याउनुहोस्।');return}
  const finalize=canFinalize(plan.scope);
  if(!confirmSaveReview('Class: '+classId+' | Term: '+examId+' | Subject: '+plan.scope.name+'\nStudents: '+plan.scope.studentIds.length+(pre.total?' | अनुपस्थित: '+pre.absent:'')+'\n✔ सबै अङ्क जाँचियो, गल्ती छैन।\n'+(finalize?'Save verified marks for school-internal ledgers. No public result publication.':'Marks will be saved for review. Ledger Save is unavailable for this subject.'),plan.scope.revision>0?'Update':'Save'))return;
  setBusy(true);current.busy=true;
  try{await verify(check);const s=plan.scope;
   if(finalize)await verifyAdminInternalSaveEnabled({db,api,actor,context:s.context,loadedContext:s.loadedContext,check});
   const result=await saveVerifiedCompleteClassDraft({db,api,auth,actor,...s.context,drafts:plan.drafts,expectedRevision:s.revision,loadedContext:s.loadedContext,assertCurrent:check});check();
   if(result.rosterReverified!==true)throw Error('Saved revision verification incomplete; reload first');
   s.revision=result.revision;reviewStatus.textContent='';
   for(const [key,d] of current.drafts)if(Number(key.split(':')[1])===plan.j)d.dirty=false;
   if(finalize){
    await finalizeVerifiedAdminSubject({db,api,auth,actor,context:s.context,settings:s.settings,studentIds:s.studentIds,drafts:plan.drafts,revision:result.revision,check});s.inLedger=true;
    status.textContent=s.name+' · '+result.rosterCount+' विद्यार्थी · Save सफल। Ledger मा हेर्न मिल्छ।';
    window.alert((result.revision>1?'Updated successfully.':'Saved successfully.')+'\n✅ '+s.name+' — '+result.rosterCount+' विद्यार्थीको अङ्क Save भयो। OK थिच्नुहोस्।');
   }else{
    status.textContent=s.name+' · '+result.rosterCount+' विद्यार्थी · Save सफल। समीक्षाका लागि सुरक्षित; Ledger मा राखिएको छैन।';
    window.alert('Saved for review. Ledger Save is unavailable for this subject.');
   }
  }catch(e){if(n===seq&&!disposed){clear();status.textContent='Save स्थिति पुष्टि गर्न कक्षा पुनः लोड गर्नुहोस्। '+(finalize?'अङ्क सुरक्षित भएको हुन सक्छ; Ledger Save पुष्टि भएको छैन। ':'')+neError(e)}}
  finally{current.busy=false;setBusy(false)}
 };
 // One confirmation, then the ordinary verified Save for each complete subject, several at the same time.
 // After a failure no new subject is started; those under way are finished first, and subjects already saved stay saved and are named.
 saveAll.onclick=async()=>{
  if(busy||!grid||disposed)return;
  const current=grid,n=seq,classId=$('schoolClass').value,examId=$('term').value,check=scopeCheck(n,classId,examId),plans=readyPlans();
  if(!plans.length)return;
  const names=plans.map(p=>p.scope.name),left=waiting().filter(({j})=>!plans.some(p=>p.j===j)).map(({scope})=>scope.name);
  if(!window.confirm('कक्षा '+classId+' | '+$('term').selectedOptions[0].textContent+'\n\n'+plans.length+' विषयका अङ्क एकैपटक सुरक्षित गर्ने?\n'+names.map((x,i)=>(i+1)+'. '+x).join('\n')+(left.length?'\n\nअङ्क अपूरो भएकाले छुट्ने: '+left.join(', '):'')+'\n\nफाराममा देखिएका अङ्क नै Ledger मा जान्छन्। नतिजा प्रकाशन हुँदैन।'))return;
  setBusy(true);current.busy=true;const done=[];let failed=null,working='';
  const nameOf=p=>p.scope.name,listed=()=>plans.map(nameOf).filter(x=>done.includes(x)).join(', ');
  // One subject from start to end: its own Draft, review, Ledger Save and read-back, exactly as a single Save.
  const saveOne=async plan=>{
    const s=plan.scope;
    await verifyAdminInternalSaveEnabled({db,api,actor,context:s.context,loadedContext:s.loadedContext,check});
    const result=await saveVerifiedCompleteClassDraft({db,api,auth,actor,...s.context,drafts:plan.drafts,expectedRevision:s.revision,loadedContext:s.loadedContext,assertCurrent:check});check();
    if(result.rosterReverified!==true)throw Error('Saved revision verification incomplete; reload first');
    s.revision=result.revision;
    await finalizeVerifiedAdminSubject({db,api,auth,actor,context:s.context,settings:s.settings,studentIds:s.studentIds,drafts:plan.drafts,revision:result.revision,check});
    s.inLedger=true;for(const [key,d] of current.drafts)if(Number(key.split(':')[1])===plan.j)d.dirty=false;
    done.push(s.name);
  };
  const progress=({running})=>{if(n===seq&&!disposed)status.textContent=done.length+'/'+plans.length+' सकियो — '+running.map(nameOf).join(', ')+' सुरक्षित हुँदैछ… पेज बन्द नगर्नुहोस्।'};
  try{
   await verify(check);
   for(const group of saveStages(plans,p=>['9','10'].includes(classId)&&isElectiveSubject(classId,p.scope.name))){
    const result=await saveSideBySide(group,saveOne,{check,progress});
    if(result.failed.length){working=result.failed.map(f=>nameOf(f.item)).join(', ');throw result.failed[0].error}
   }
   reviewStatus.textContent='';
   status.textContent=done.length+' विषय सुरक्षित भयो। Ledger मा हेर्न मिल्छ।'+(left.length?' अङ्क भर्न बाँकी: '+left.join(', ')+'।':'');
  }catch(e){failed=e;if(n===seq&&!disposed){clear();status.textContent=(done.length?done.length+' विषय सुरक्षित भयो ('+listed()+')। ':'')+(working?working+' मा रोकियो: ':'')+neError(e)+' कक्षा फेरि खोलेर बाँकी विषय सुरक्षित गर्नुहोस्।'}}
  finally{current.busy=false;setBusy(false)}
  if(n===seq&&!disposed||failed)window.alert(failed?'⚠️ '+status.textContent:'✅ '+status.textContent);
 };
 const reviewSelected=async(internal=false)=>{
  if(busy||disposed||internal&&!internalAvailable())return;
  const selected=selectedCleanScope();if(!selected)return;
  const {j,scope}=selected,current=grid,n=seq,revision=scope.revision;
  const baseCheck=scopeCheck(n,$('schoolClass').value,$('term').value);
  const check=()=>{baseCheck();const s=selectedCleanScope();if(grid!==current||s?.j!==j||s.scope!==scope||scope.revision!==revision)throw Error('Selected saved subject changed; reload')};
  setBusy(true);reviewStatus.textContent='सुरक्षित विषयको Revision जाँच भइरहेको छ…';
  try{
   await verify(check);check();
   const snap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'class_mark_drafts',completeClassDraftId(scope.context)));check();
   if(!snap.exists())throw Error('Saved Draft missing; reload');
   const snapshot=snap.data();
   const verified=verifyStoredCompleteClassDraft({...scope.context,settings:scope.settings,expectedStudentIds:scope.studentIds,stored:snapshot});
   if(verified.revision!==revision)throw Error('Saved Draft revision changed; reload');
   // Use the same strict Settings validator as Save: decimal spelling is not
   // a changed mark. Blank, out-of-range, malformed or changed values still fail.
   const localRows=[];
   for(let i=0;i<current.options.students.length;i++){
    const st=current.options.students[i];if(!scope.studentIds.includes(st.id))continue;
    const local=current.draft(i,j);
    if(local.dirty)throw Error('Displayed marks differ from saved revision; reload');
    localRows.push(local.isAbsent?{studentId:st.id,isAbsent:true}:{studentId:st.id,isAbsent:false,values:Object.fromEntries(scope.schema.filter(x=>!x.readonly).map(x=>[x.storageKey,local.values[x.key]]))});
   }
   const normalized=inspectConfiguredClassMarks({...scope.context,settings:scope.settings,expectedStudentIds:scope.studentIds,drafts:localRows});
   const byId=new Map(verified.entries.map(row=>[row.studentId,row]));
   if(!normalized.complete||normalized.ready.length!==verified.rosterCount||normalized.ready.some(local=>{
    const stored=byId.get(local.studentId);
    return !stored||stored.isAbsent!==local.isAbsent||(!local.isAbsent&&normalized.components.some(c=>stored.values[c.key]!==local.values[c.key]));
   }))throw Error('Displayed marks differ from saved revision; reload');
   check();
   // Already-saved revision: avoid a repeat private review and its roster reads.
   // Verify the current server snapshot, permissions, roster and settings first.
   // Never claim success for stale or malformed saved data.
   let prior=null;
   if(internal){
    const priorSnap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'spark_reviewed_class_saves',completeClassDraftId(scope.context)));check();
    prior=priorSnap.exists()?priorSnap.data():null;
    if(prior?.draft?.revision===revision&&prior.draft.format===CLASS_DRAFT_FORMAT){
     if(!sameFirestoreRecord(prior.draft,snapshot))throw Error('Saved revision differs; reload');
     const existing=await readReviewedClass({db,api,auth,actor,...scope.context});check();
     if(existing.revision!==revision||existing.saveRevision!==prior.saveRevision)throw Error('Saved revision changed; reload');
     reviewStatus.textContent='यो Revision पहिले नै Save गरिएको छ। नयाँ परिवर्तन गरेर मात्र Update गर्नुहोस्।';return;
    }
   }
   if(!window.confirm(scope.name+' — Revision '+revision+', '+verified.rosterCount+' विद्यार्थीको सुरक्षित निजी समीक्षा पुष्टि गर्ने? आधिकारिक अङ्क प्रकाशन हुँदैन।')){reviewStatus.textContent='निजी समीक्षा रद्द भयो।';return}
   check();const args={db,api,auth,actor,...scope.context,expectedRevision:revision,assertCurrent:check};
   const saved=await savePrivateClassReview({...args,confirmed:true,expectedDraftSnapshot:snapshot});check();
   if(saved.reviewReverified!==true)throw Error('Review may be saved; reload and verify');
   const confirmed=await loadCurrentPrivateClassReview(args);check();
   if(confirmed.privateReviewVerified!==true||confirmed.publicationAllowed!==false)throw Error('Private review verification failed');
   reviewStatus.textContent='Revision '+confirmed.revision+' — '+confirmed.rosterCount+' विद्यार्थीको निजी समीक्षा पुष्टि भयो। आधिकारिक प्रकाशनका लागि छुट्टै स्वीकृति आवश्यक छ।';
   if(internal){
    const schoolSnap=await api.getDocFromServer(api.doc(db,'schools',schoolId));check();
    if(!schoolSnap.exists()||!reviewedSaveReportAvailable({school:schoolSnap.data(),actor,classId:scope.context.classId,term:scope.context.examId}))throw Error('Reviewed Save not enabled for this school');
    if(!window.confirm(scope.name+' — '+confirmed.rosterCount+' विद्यार्थीको समीक्षा गरिएको अङ्क विद्यालयभित्र Admin, Teacher र Viewer लाई हेर्न मिल्ने गरी Save गर्ने? आधिकारिक नतिजा प्रकाशित हुँदैन।')){reviewStatus.textContent='विद्यालयभित्र Save रद्द भयो। निजी समीक्षा सुरक्षित छ।';return;}
    check();const result=await saveReviewedClass({...args,expectedDraftRevision:revision,expectedSaveRevision:prior?.saveRevision??0,expectedDraftSnapshot:snapshot,assertCurrent:check});check();
    reviewStatus.textContent=scope.name+' — '+result.saved+' विद्यार्थीको समीक्षा गरिएको अङ्क Save भयो। Ledger मा हेर्न मिल्छ। आधिकारिक प्रकाशन भएको छैन।';window.alert('Saved successfully.\nMarks are not published.');
   }
  }catch(e){if(n===seq&&!disposed)reviewStatus.textContent=(internal?'समीक्षा वा Save स्थिति पुनः लोड गरी जाँच गर्नुहोस्। ':'निजी समीक्षा पुष्टि भएन; सुरक्षित Draft पुनः लोड गरी जाँच गर्नुहोस्। ')+neError(e)}
  finally{setBusy(false)}
 };
 review.onclick=()=>reviewSelected(false);internalSave.onclick=()=>reviewSelected(true);
 const dispose=()=>{disposed=true;prepObserver.disconnect();clear();for(const f of filters)f.removeEventListener('change',changed,true);panel.remove()};
 dispose.hasPendingChanges=()=>!!grid&&[...grid.drafts.values()].some(d=>d.dirty);
 dispose.hasPendingOperation=()=>!!grid&&busy;
 return dispose;
}
