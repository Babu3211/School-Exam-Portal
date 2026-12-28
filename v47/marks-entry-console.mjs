import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {refreshElectiveRosterManifests} from './elective-roster-manifest.mjs';
import {setRevisionAction} from './save-control-presentation.mjs';
import {redirectBareAcademicPage} from './academic-workspace-route.mjs';
import {marksInputSnapshot,guardMarksFilterChange} from './marks-workspace-leave-guard.mjs';
import {mountV46GridWorkspace} from './v46-grid-workspace.mjs';
import {listNebSubjectReferences,nebReferenceSettings,NEB_REFERENCE_URL} from './neb-upper-secondary-reference.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {readElectiveSubjectRoster,electiveReviewNotice,selectSubjectDraftRoster,subjectDraftLoadedContext,refreshSubjectDraftRoster} from './elective-roster-display.mjs';
import {readConfiguredSubjectScope} from './configured-subject-scope.mjs';
import {parseSettingsComponents,primarySettingsFromAchievementCount} from './settings-component-parser.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {loadAdminLegacyMarks} from './assigned-legacy-marks.mjs';
import {prepareLegacyDraftPrefill,legacyDraftPrefillStatus} from './legacy-draft-prefill.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {prepareLegacySettingsEditor,prepareReviewableLegacySettingsEditor,explainLegacySettingsReview} from './preview-v46-mark-settings-migration.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {neError,confirmSaveReview} from './nepali-feedback.mjs';
import {readSmssMarksExcel} from './import-class-marks-excel.mjs';
import {planClassMarksGridPaste} from './class-marks-grid-paste.mjs';
import {buildClassMarksExcelSample} from './class-marks-excel-sample.mjs';
import {buildClassReviewExcel} from './class-review-excel.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {saveVerifiedCompleteClassDraft} from './save-verified-class-draft.mjs';
import {canFinalizeAdminSubject,verifyAdminInternalSaveEnabled,finalizeVerifiedAdminSubject} from './admin-internal-subject-save.mjs';
import {savePrivateClassReview,loadCurrentPrivateClassReview} from './private-class-draft-review.mjs';
import {verifyStoredCompleteClassDraftFor} from './restore-complete-class-draft.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
// Draft/Ledger Save Rules allow at most 100 students per class (MAX_CLASS_STUDENTS). Larger verified rosters remain read-only for review/export; 1,500-student Teacher Ledger is an emulator-only candidate, not production-enabled.
import {loadDraftRoster,loadDisplayClassRoster} from './draft-roster-source.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {inspectClassMarkDraft} from './class-mark-draft-inspector.mjs';
import {iemisEntrySchema} from './iemis-entry.js';
import {readEntrySettingsCoverage,entrySettingsAuditWorkbook,readAllTermSettingsCoverage,allTermSettingsAuditWorkbook} from './entry-settings-coverage.mjs';
import {discoverVerifiedSubjectExamSettings} from './discover-subject-exam-settings.mjs';
import {inspectConfiguredClassMarks,primaryAchievementPair} from './configured-mark-preflight.mjs';
import {entryComponentLabel} from './teacher-mark-display.mjs';
import {prepareConfiguredClassPublication} from './configured-class-publication-preview.mjs';
import {prepareNewSubjectExamSettings,createNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
import {buildClassMarksReviewPackage} from './class-marks-review-package.mjs';
import {verifyClassMarksReviewPackage} from './verify-class-marks-review-package.mjs';
import {ASK_EXAM_FIRST} from './exam-choice.mjs';
export function mountMarksEntry({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true,initialClass=!connection&&location.hash==='#settingsCreateArea'?new URLSearchParams(location.search).get('classId'):null}={}){
let disposed=false,unsubscribe=null,connecting=false,disposeStandaloneGrid=null;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id),status=msg=>{if(active())$('message').textContent=msg};
// Route hints only preselect an existing class option. All reads/writes still
// verify the authenticated school's class, subject and term independently.
if(!connection){$('schoolClass').value='1';$('term').value='1st';}
if(typeof initialClass==='string'&&[...$('schoolClass').options].some(o=>o.value===initialClass))$('schoolClass').value=initialClass;
let auth,authSdk,api,db,actor,schoolId,epoch=0,busy=false,studentsLoaded=false,subjectsLoaded=false,loadedStudentClass=null,loadedSubjectClass=null;
let legacySettingsLoaded=false,primaryShortcutLoaded=false,legacyClassPreview=null;

let settingsEditorRows=[];
let settingsEditorRaw=null;
// Optional reference only, available in the existing class-specific Final
// Settings form. A local school subject must be explicitly selected first.
// The source code and credit split are displayed, never silently persisted.
const nebReferenceBox=document.createElement('details');
nebReferenceBox.id='nebAnnualReference';nebReferenceBox.hidden=true;
const nebSummary=document.createElement('summary');nebSummary.textContent='NEB 2083 — Final Subject Reference (selected subjects)';
const nebSelect=document.createElement('select');nebSelect.id='nebReferenceCode';nebSelect.setAttribute('aria-label','NEB reference subject code');
const nebText=document.createElement('p');nebText.id='nebReferenceSummary';
const nebApply=document.createElement('button');nebApply.type='button';nebApply.id='nebReferenceFill';nebApply.textContent='Fill Theory / Internal (Review)';
const nebSource=document.createElement('a');nebSource.href=NEB_REFERENCE_URL;nebSource.target='_blank';nebSource.rel='noopener noreferrer';nebSource.textContent='NEB source (2083 Ashadh)';
const nebHint=document.createElement('p');nebHint.textContent='सन्दर्भका केही विषय मात्र। आफ्नो विद्यालयको विषय र NEB कोड मिलाएर छान्नुहोस्। Credit Hours देखाइएको मात्र हो; यसबाट Save हुँदैन।';
nebReferenceBox.append(nebSummary,nebHint,nebSelect,nebText,nebApply,nebSource);
$('primarySettingsShortcut').after(nebReferenceBox);
let nebScope='';
function refreshNebReference(){
 const classId=$('schoolClass').value,term=$('term').value,subject=$('subjectId').value;
 const enabled=actor?.role==='school_admin'&&['11','12'].includes(classId)&&term==='final';
 nebReferenceBox.hidden=!enabled;
 const scope=enabled?JSON.stringify([classId,term,subject]):'';
 if(nebScope!==scope){nebScope=scope;nebSelect.replaceChildren(new Option('Select NEB reference',''));for(const row of enabled?listNebSubjectReferences(classId):[])nebSelect.append(new Option(row.code+' — '+row.name,row.code));nebText.textContent='';}
 nebSelect.disabled=!enabled||busy||!subject||$('createExamSettings').disabled;
 nebApply.disabled=nebSelect.disabled||!nebSelect.value;
}
nebSelect.onchange=()=>{
 const row=listNebSubjectReferences($('schoolClass').value).find(r=>r.code===nebSelect.value);
 nebText.textContent=row?'TH '+row.theoryFullMarks+' / IN '+row.internalFullMarks+'; Credit Hours: '+row.theoryCreditHour+' + '+row.internalCreditHour+' = '+row.creditHour:'';
 refreshNebReference();
};
nebApply.onclick=()=>{
 if(nebApply.disabled||busy||actor?.role!=='school_admin')return;
 try{
  const selected=nebReferenceSettings({classId:$('schoolClass').value,code:nebSelect.value,term:$('term').value});
  const name=$('subjectId').selectedOptions[0]?.textContent||'';
  if(!name||!window.confirm('विद्यालयको विषय '+name+' का लागि NEB '+selected.reference.code+' — '+selected.reference.name+' को पूर्णाङ्क फाराममा राख्ने? कुनै Settings वा अङ्क Save हुँदैन।'))return;
  clearLegacySettingsEditor();
  $('newSettingsComponents').value=selected.components.map(c=>[c.key,c.name,c.fullMarks].join(',')).join('\n');
  syncSettingsEditor();
  $('settingsCreateResult').textContent='NEB सन्दर्भका पूर्णाङ्क फाराममा राखियो। विषय र Credit Hours जाँचेर मात्र Settings Create गर्नुहोस्।';
 }catch(error){$('settingsCreateResult').textContent=neError(error);}
};
function settingsEditorTotal(){
 const total=$('settingsTotal');
 try{
  const components=parseSettingsComponents($('newSettingsComponents').value);
  if(!components.length){total.textContent='Total Full Marks: —';return}
  const pair=primaryAchievementPair(components,$('schoolClass').value);
  total.textContent='Total Full Marks: '+(pair?components.find(c=>c.key===pair.scoreKey).fullMarks:components.reduce((n,c)=>n+c.fullMarks,0));
 }catch{total.textContent='Total Full Marks: —'}
}
function saveSettingsEditorRows(){
 const used=new Set(settingsEditorRows.map(r=>r.key));
 for(const row of settingsEditorRows){
  if(row.key||!row.name.trim()&&!row.max.trim())continue;
  let key=row.name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60);
  if(!/^[a-z]/.test(key)||used.has(key)){let n=1;do{key='component_'+n++}while(used.has(key))}
  row.key=key;used.add(key);
 }
 settingsEditorRaw=settingsEditorRows.filter(r=>r.name.trim()||r.max.trim()).map(r=>[r.key,r.name,r.max].join(',')).join('\n');
 $('newSettingsComponents').value=settingsEditorRaw;settingsEditorTotal();
}
function paintSettingsEditor(){
 const area=$('settingsComponentRows');area.replaceChildren();
 const disabled=$('newSettingsComponents').disabled;
 const primary=/^[1-5]$/.test($('schoolClass').value);
 $('primarySettingsShortcut').hidden=!primary;
 $('primaryAchievementCount').disabled=disabled||!primary||$('createExamSettings').disabled;
 $('fillPrimarySettings').disabled=$('primaryAchievementCount').disabled;
 for(const row of settingsEditorRows){
  const line=document.createElement('div');line.className='settings-component-row';
  const field=(label,type,value,data)=>{const l=document.createElement('label');l.textContent=label;const input=document.createElement('input');input.type=type;input.value=value;input.dataset[data]='';input.disabled=disabled;if(type==='number'){input.min='0';input.max='100000';input.step='any'}else input.maxLength=160;l.append(input);line.append(l);return input;};
  const name=field('Component Name','text',row.name,'settingsName'),max=field('Full Marks','number',row.max,'settingsMax');
  name.oninput=()=>{row.name=name.value;saveSettingsEditorRows()};max.oninput=()=>{row.max=max.value;saveSettingsEditorRows()};
  const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove component');remove.disabled=disabled;remove.onclick=()=>{settingsEditorRows=settingsEditorRows.filter(r=>r!==row);if(!settingsEditorRows.length)settingsEditorRows.push({key:'',name:'',max:''});saveSettingsEditorRows();paintSettingsEditor()};line.append(remove);area.append(line);
 }
 $('addSettingsComponent').disabled=disabled||settingsEditorRows.length>=6;
 settingsEditorTotal();refreshNebReference();
}
function syncSettingsEditor(){
 const raw=$('newSettingsComponents').value;
 if(raw!==settingsEditorRaw){
  settingsEditorRaw=raw;
  settingsEditorRows=raw.split(/\r?\n/).filter(l=>l.trim()).slice(0,6).map(l=>{const [key,name,max]=l.split(',');return {key:key??'',name:name??'',max:max??''}});
  if(!settingsEditorRows.length)settingsEditorRows.push({key:'',name:'',max:''});
 }
 paintSettingsEditor();
}
$('addSettingsComponent').onclick=()=>{if($('newSettingsComponents').disabled||settingsEditorRows.length>=6)return;settingsEditorRows.push({key:'',name:'',max:''});paintSettingsEditor()};
$('newSettingsComponents').addEventListener('input',syncSettingsEditor);
$('fillPrimarySettings').onclick=()=>{
 if($('fillPrimarySettings').disabled||actor?.role!=='school_admin'||$('createExamSettings').disabled)return;
 try{
  const components=primarySettingsFromAchievementCount($('primaryAchievementCount').value,$('schoolClass').value);
  if($('newSettingsComponents').value.trim()&&!window.confirm('फारामका हालका शीर्षकहरू मात्र बदल्ने हो? सुरक्षित Settings र अङ्क परिवर्तन हुँदैनन्।'))return;
  clearLegacySettingsEditor();
  $('newSettingsComponents').value=components.map(c=>[c.key,c.name,c.fullMarks].join(',')).join('\n');
  primaryShortcutLoaded=true;
  $('primaryAchievementCount').value='';
  syncSettingsEditor();
  $('settingsCreateResult').textContent='पूर्णाङ्क गणना भयो। विषय, Term र शीर्षक जाँचेर मात्र Create गर्नुहोस्। अझै सुरक्षित भएको छैन।';
 }catch(e){$('settingsCreateResult').textContent='सिकाइ उपलब्धिको सही धनात्मक पूर्ण सङ्ख्या राख्नुहोस्। (१–५०००)';}
};

function clearLegacyClass(){legacyClassPreview=null;$('legacyClassRows').replaceChildren();$('legacyClassStatus').textContent='';$('createLegacyClass').disabled=true;}
function selectedLegacyRows(){return [...$('legacyClassRows').querySelectorAll('input:checked')].map(node=>legacyClassPreview?.find(r=>r.subjectId===node.value&&r.status==='Ready')).filter(Boolean)}
function clearLegacySettingsEditor(){$('savedSettingsSummary').textContent='';if(legacySettingsLoaded||primaryShortcutLoaded)$('newSettingsComponents').value='';legacySettingsLoaded=false;primaryShortcutLoaded=false;$('legacySettingsStatus').textContent='';$('legacyTermCoverage').textContent='';}
function clearSubjectSettingsEditor(){$('primaryAchievementCount').value='';clearLegacySettingsEditor();$('newSettingsComponents').value='';clearLegacyClass();$('laterTermSettingsNotice').textContent='';$('settingsCreateResult').textContent='';}
let classMarkRoster=[],classMarkContext=null,classMarkSettings=null,rosterRequest=0,optionRequest=0,reviewPackage=null,classDraftRevision=null;setRevisionAction($('saveClassDraft'),classDraftRevision,'complete subject for review');
let savedFormSnapshot=null;
const hasLocalMarkEdits=()=>!!classMarkContext&&savedFormSnapshot!==null&&marksInputSnapshot($('classMarkRows'))!==savedFormSnapshot;
const canDiscardLocalMarks=()=>!busy&&(!hasLocalMarkEdits()||window.confirm('असुरक्षित अङ्क हटाएर छनोट परिवर्तन वा Reload गर्ने?'));
// Native dashboard selection guard; existing grid guard remains independent.
const markFilterKeys={schoolClass:'classId',term:'term',subjectId:'subjectId'};
const guardLocalMarkFilter=event=>{if(connection&&classMarkContext)guardMarksFilterChange({event,previous:classMarkContext[markFilterKeys[event.currentTarget.id]],canDiscard:canDiscardLocalMarks})};
if(connection)for(const id of Object.keys(markFilterKeys))$(id).addEventListener('change',guardLocalMarkFilter,true);
function clearSettingsAudit(){$('exportAllTermSettingsAudit').disabled=true;$('exportEntrySettingsAudit').disabled=true;$('auditEntrySettingsRows').replaceChildren();$('auditEntrySettingsStatus').textContent='';$('auditEntrySettings').disabled=true;}
function reset(){disposeStandaloneGrid?.();disposeStandaloneGrid=null;setupSubjectMode=false;$('subjectScopeNotice').textContent='';$('prefillAdminLegacy').disabled=true;$('adminLegacyStatus').textContent='';clearSettingsAudit();clearSubjectSettingsEditor();$('loadLegacySettings').disabled=true;$('readSavedSettings').disabled=true;$('serverReviewMarks').disabled=true;$('serverPublicationStatus').textContent='';$('privateClassReview').disabled=true;$('privateClassReviewStatus').textContent='';$('saveClassDraft').disabled=true;$('classDraftStatus').textContent='';classDraftRevision=null;setRevisionAction($('saveClassDraft'),classDraftRevision,'complete subject for review');$('importClassExcelFile').value='';$('importClassExcelFile').disabled=true;$('importClassExcel').disabled=true;$('downloadClassTemplateExcel').disabled=true;$('reviewFile').value='';$('reviewFile').disabled=true;$('verifyClassReview').disabled=true;$('reviewVerifyResult').textContent='';reviewPackage=null;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;$('createExamSettings').disabled=true;$('settingsCreateResult').textContent='';$('iemisSchemaRows').replaceChildren();$('iemisSchemaStatus').textContent='';optionRequest++;rosterRequest++;classMarkRoster=[];classMarkContext=null;classMarkSettings=null;$('classMarkRows').replaceChildren();$('classMarkHeader').replaceChildren();$('classMarkCount').textContent='';$('saveClassMarks').disabled=true;$('inspectClassMarks').disabled=true;$('draftCheckResult').textContent='';$('loadClassMarks').disabled=true;epoch++;studentsLoaded=false;subjectsLoaded=false;loadedStudentClass=null;loadedSubjectClass=null;actor=null;schoolId=null;$('work').hidden=true;$('logout').disabled=true;$('save').disabled=true;$('studentId').replaceChildren();$('subjectId').replaceChildren();}
function lock(value){busy=value;$('loadSetupSubjects').hidden=actor?.role!=='school_admin';$('loadSetupSubjects').disabled=value||actor?.role!=='school_admin';$('refreshElectiveRosters').hidden=actor?.role!=='school_admin'||!['9','10'].includes($('schoolClass').value);$('refreshElectiveRosters').disabled=value||actor?.role!=='school_admin'||!['9','10'].includes($('schoolClass').value);$('prefillAdminLegacy').disabled=value||actor?.role!=='school_admin'||!classMarkContext||classDraftRevision!==0||classMarkContext.restoredFromMainLedger||!/^(?:[1-9]|10)$/.test(classMarkContext.classId)||!['1st','2nd','3rd','final'].includes(classMarkContext.term);const auditDisabled=value||actor?.role!=='school_admin'||!/^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test($('schoolClass').value)||!['1st','2nd','3rd','final'].includes($('term').value);$('auditEntrySettings').disabled=auditDisabled;$('exportEntrySettingsAudit').disabled=auditDisabled;$('exportAllTermSettingsAudit').disabled=value||actor?.role!=='school_admin'||!/^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test($('schoolClass').value);$('serverReviewMarks').disabled=value||actor?.role!=='school_admin'||!classMarkContext||!!classMarkContext.loadedContext?.electiveStudentIds||!Number.isSafeInteger(classDraftRevision)||classDraftRevision<1;$('privateClassReview').disabled=value||actor?.role!=='school_admin'||!classMarkContext||!Number.isSafeInteger(classDraftRevision)||classDraftRevision<1;$('newSettingsComponents').disabled=value||actor?.role!=='school_admin';$('saveClassDraft').disabled=value||!reviewPackage||classDraftRevision===null||actor?.role!=='school_admin'||classMarkRoster.length>MAX_CLASS_STUDENTS;$('importClassExcelFile').disabled=value||!classMarkContext;$('importClassExcel').disabled=value||!classMarkContext||!$('importClassExcelFile').files?.length;$('downloadClassTemplateExcel').disabled=value||!classMarkContext||!classMarkRoster.length;$('downloadClassReview').disabled=value||!reviewPackage;$('downloadClassReviewExcel').disabled=value||!reviewPackage;$('reviewFile').disabled=value||!classMarkContext;$('verifyClassReview').disabled=value||!classMarkContext||!$('reviewFile').files?.length;$('createExamSettings').disabled=value||!actor||actor.role!=='school_admin'||!subjectsLoaded||loadedSubjectClass!==$('schoolClass').value||!$('subjectId').value;$('readSavedSettings').disabled=$('createExamSettings').disabled;$('previewLaterTermSettings').disabled=$('createExamSettings').disabled||!/^(?:[1-9]|10)$/.test($('schoolClass').value)||!['2nd','3rd','final'].includes($('term').value);syncSettingsEditor();$('loadLegacySettings').disabled=$('createExamSettings').disabled||$('term').value!=='1st'||!/^(?:[1-9]|10)$/.test($('schoolClass').value);$('previewLegacyClass').disabled=value||actor?.role!=='school_admin'||['2nd','3rd','final'].includes($('term').value)||!/^(?:[1-9]|10)$/.test($('schoolClass').value);for(const input of $('legacyClassRows').querySelectorAll('input'))input.disabled=value;const n=selectedLegacyRows().length;$('createLegacyClass').disabled=value||actor?.role!=='school_admin'||n<1||n>5;for(const input of $('classMarkRows').querySelectorAll('input'))input.disabled=value||(input.matches('input[data-field]')&&input.closest('tr')?.querySelector('input[data-absent]')?.checked===true);$('loadClassMarks').disabled=value||!actor||actor.role!=='school_admin';$('saveClassMarks').disabled=true;$('inspectClassMarks').disabled=value||!actor||!classMarkContext;for(const id of ['login','logout','loadStudents','loadSubjects','save','schoolClass','term','subjectId','studentId','theory','practical'])$(id).disabled=value||(['loadStudents','loadSubjects','save'].includes(id)&&!actor)||(['theory','practical'].includes(id)&&actor?.role!=='school_admin');if(!value){$('login').disabled=!auth;$('logout').disabled=!actor;$('save').disabled=true;}}
$('connect').onclick=async()=>{if(!active()||connecting||auth)return;connecting=true;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){reset();status('प्रयोगकर्ता सत्र परिवर्तन भयो। अंक समीक्षा फेरि सुरु गर्न लगइन गर्नुहोस्।')}});$('connect').disabled=true;$('login').disabled=false;if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>{if(active())$('login').click()})}status(auth.currentUser?'Loading…':'Login गर्नुहोस्।')}catch(e){status('जडान असफल: '+neError(e))}finally{connecting=false}};
$('login').onclick=async()=>{if(!active()||busy||!auth)return;reset();const attempt=epoch;const loginAuth=auth;lock(true);try{const id=validateSchoolId($('schoolId').value.trim());if(connection&&id!==requestedSchool)throw Error('Dashboard school changed');const freshSignIn=!auth.currentUser;if(connection&&freshSignIn)throw Error('Dashboard login required');const credential=freshSignIn?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';if(!freshSignIn&&!await enforceSchoolIdle(auth,authSdk))throw Error('School session expired');if(!active()||attempt!==epoch){if(!connection&&freshSignIn&&loginAuth.currentUser?.uid===credential.user.uid)await authSdk.signOut(loginAuth);return}const uid=credential.user.uid;let schoolSnap=null;const session=await verifySchoolSession({schoolId:id,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));if(path==='schools/'+id)schoolSnap=snap;return snap.exists()?snap.data():null;}});if(!active()||attempt!==epoch){if(!connection&&freshSignIn&&loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}if(loginAuth.currentUser?.uid!==uid||(expectedRole&&session.role!==expectedRole))throw new Error('School session changed');const school=schoolSnap??await api.getDocFromServer(api.doc(db,'schools',id));if(!active()||attempt!==epoch){if(!connection&&freshSignIn&&loginAuth.currentUser?.uid===uid)await authSdk.signOut(loginAuth);return}if(loginAuth.currentUser?.uid!==uid||!school.exists()||school.data().active!==true)throw new Error('School inactive');actor={role:session.role,active:true,schoolId:id,uid};if(freshSignIn)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}schoolId=id;
 $('heading').textContent='Raw mark — '+String(school.data().name??id);$('work').hidden=false;
 const readOnly=session.role!=='school_admin';
 $('readOnlyNotice').hidden=!readOnly;$('readOnlyNav').hidden=!readOnly;
 $('settingsCreateArea').hidden=readOnly;{const l=$('simpleSettingsLink'),sid=schoolId;if(l&&sid){const upd=()=>{const u=new URLSearchParams({schoolId:sid});const c=$('schoolClass')?.value;if(/^(?:[1-9]|1[0-2])$/.test(c||''))u.set('classId',c);l.href='./subject-manager.html?'+u};upd();l.onpointerdown=upd;l.onfocus=upd;}}
 // Admin uses the single V46-style all-subject grid; hide the legacy duplicate form.
 $('classSaveArea').hidden=readOnly;
 $('newSettingsComponents').disabled=readOnly;
 // Dashboard mounts its own grid; direct/bookmarked pages use the same
 // controller only after the actual school membership is verified.
 if(!connection&&!readOnly&&location.hash!=='#settingsCreateArea'){
  const gridActor=actor;
  disposeStandaloneGrid=mountV46GridWorkspace({root,connection:{auth,authSdk,db,api},member:gridActor,isCurrent:()=>active()&&actor===gridActor&&auth.currentUser?.uid===gridActor.uid});
 }
 const previewUrl=new URL('./marks-preview.html',location.href);
 previewUrl.searchParams.set('schoolId',id);
 $('rawMarksPreviewLink').href=previewUrl.href;
 status(readOnly?'अङ्क हेर्न मात्र मिल्छ।':'कक्षा, परीक्षा र विषय छान्नुहोस्।')}catch(e){if(active()&&attempt===epoch){reset();try{if(!connection)await authSdk.signOut(auth)}catch{}status('लगइन असफल: '+neError(e))}}finally{if(active())lock(false)}};
$('logout').onclick=async()=>{if(!active()||busy||connection)return;lock(true);reset();try{await authSdk.signOut(auth);status('सफलतापूर्वक लगआउट भयो।')}catch(e){status('लगआउट असफल: '+neError(e))}finally{lock(false)}};
let setupSubjectMode=false;
async function loadOptions(collection,element,label,setup=false){if(busy||!actor)return;if(collection==='subjects'&&!setup&&!$('term').value){status(ASK_EXAM_FIRST);return}if(collection==='subjects'){if(connection&&!canDiscardLocalMarks())return;invalidateClassMarks();clearSubjectSettingsEditor()}const request=++optionRequest,attempt=epoch,schoolClass=$('schoolClass').value,uid=actor.uid,selectedSchoolId=schoolId;if(!auth?.currentUser?.uid||auth.currentUser.uid!==uid){status('प्रमाणीकरण परिवर्तन भयो। फेरि लगइन गर्नुहोस्।');return}lock(true);try{
 let rows=[];
 if(collection==='subjects'){
  // Use the same fresh, school/class-scoped catalogue as Subject Management.
  // Assessment Settings, single-subject entry and the IEMIS grid share these IDs.
  const member=actor,examId=$('term').value;
  const assertCurrent=()=>{if(!active()||request!==optionRequest||attempt!==epoch||schoolClass!==$('schoolClass').value||(!setup&&examId!==$('term').value)||auth?.currentUser?.uid!==uid||actor!==member||schoolId!==selectedSchoolId)throw Error('Subject selection changed')};
  rows=(await readSchoolSubjectCatalog({db,api,actor:member,schoolId:selectedSchoolId,schoolClass,assertCurrent})).map(row=>({...row,schoolId:selectedSchoolId,class:schoolClass}));
  assertCurrent();
 }else{
 let cursor=null;do{
  const constraints=[api.where('class','==',schoolClass),api.orderBy('__name__'),api.limit(100)];
  if(cursor)constraints.push(api.startAfter(cursor));
  const snap=await api.getDocs(api.query(api.collection(db,'schools',selectedSchoolId,collection),...constraints));
  if(request!==optionRequest||attempt!==epoch||schoolClass!==$('schoolClass').value||!actor)return;
  if(auth?.currentUser?.uid!==uid||actor.uid!==uid||schoolId!==selectedSchoolId)throw new Error('Authentication changed during options load');
  const page=snap.docs.map(doc=>({...doc.data(),id:doc.id}));
  for(const row of page)if(row.schoolId!==selectedSchoolId||row.class!==schoolClass)throw new Error('Cross-school or wrong-class record in marks selection');
  rows.push(...page);
  if(rows.length>5000)throw new Error('Class has over 5000 records; use searchable roster');
  cursor=snap.docs.length===100?snap.docs.at(-1):null;
 }while(cursor);
 }
 if(request!==optionRequest||attempt!==epoch||schoolClass!==$('schoolClass').value||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId)throw new Error('Options selection changed during load');
 let filtered=collection==='students'?rows:rows.filter(row=>row.active===true);
 if(collection==='subjects'){
  setupSubjectMode=setup;
  const examId=$('term').value;
  const check=()=>{if(request!==optionRequest||attempt!==epoch||schoolClass!==$('schoolClass').value||examId!==$('term').value||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId)throw Error('Subject selection changed')};
  if(!setup){const scope=await readConfiguredSubjectScope({db,api,schoolId:selectedSchoolId,classId:schoolClass,examId,assertCurrent:check,subjects:rows});check();filtered=scope.registeredSubjects;$('subjectScopeNotice').textContent=filtered.length+' विषय Subject Settings बाट पढियो। '+(scope.unconfiguredCount?'पूर्णाङ्क Settings बाँकी: '+scope.unconfiguredSubjects.map(s=>s.name).join(', ')+'. सम्बन्धित विषयको Settings तयार गरेपछि मात्र अङ्क राख्न मिल्छ।':'');}
  else $('subjectScopeNotice').textContent=filtered.length+' विषय Subject Settings बाट पढियो। छानिएको विषयको Assessment Settings तयार गर्नुहोस्।';
 }
 if(collection==='subjects'&&['11','12'].includes(schoolClass)&&!filtered.length){
  $('subjectScopeNotice').textContent='NEB कक्षा '+schoolClass+' मा सक्रिय विषय छैन। '+(actor?.role==='school_admin'?'Class-wise Subject Management मा विषय दर्ता गरी Assessment Settings मा Term र पूर्णाङ्क राख्नुहोस्।':'विद्यालय प्रशासकसँग सम्पर्क गर्नुहोस्।');
 }
 if(collection==='subjects')filtered=orderV46SubjectRows(filtered,schoolClass);
 element.replaceChildren();if(collection==='students'){studentsLoaded=true;loadedStudentClass=schoolClass}else{subjectsLoaded=true;loadedSubjectClass=schoolClass}
 for(const row of filtered){const option=document.createElement('option');option.value=row.id;const title=collection==='students'?studentDisplayName(row):String(row.name??row.id);option.textContent=collection==='subjects'&&filtered.filter(s=>String(s.name??s.id)===title).length===1?title:title+' ('+row.id+')';element.append(option)}
 // Daily native grid already announces the subject count and missing settings via subjectScopeNotice.
 // Preserve all error messages and the full Settings/standalone status.
 if(collection==='subjects'&&!setup&&$('work').classList.contains('compact-marks-workspace'))status('');
 else status(filtered.length+' '+label+' loaded. '+(collection==='students'?'सम्पूर्ण विषयको अङ्क राख्न Class Marks लोड गर्नुहोस्।':setup?'Settings जाँच वा सिर्जना गर्नुहोस्।':'विषय छानेर Class Marks लोड गर्नुहोस्।')+' पूर्ण विषयका अङ्क जाँचेर Save गर्नुहोस्। नतिजा प्रकाशन Online Result Publish बाट हुन्छ।');
 }catch(e){if(request===optionRequest&&attempt===epoch&&actor){if(collection==='students'){studentsLoaded=false;loadedStudentClass=null;$('studentId').replaceChildren()}else{subjectsLoaded=false;loadedSubjectClass=null;$('subjectId').replaceChildren()}status('विवरण लोड भएन: '+neError(e))}}finally{if(request===optionRequest&&attempt===epoch)lock(false)}}
$('loadStudents').onclick=()=>loadOptions('students',$('studentId'),'students');$('loadSubjects').onclick=()=>loadOptions('subjects',$('subjectId'),'subjects');$('loadSetupSubjects').onclick=()=>{if(actor?.role==='school_admin')return loadOptions('subjects',$('subjectId'),'subjects',true)};
$('schoolClass').onchange=()=>{optionRequest++;invalidateClassMarks();clearSettingsAudit();setupSubjectMode=false;$('subjectScopeNotice').textContent='';clearSubjectSettingsEditor();studentsLoaded=false;subjectsLoaded=false;loadedStudentClass=null;loadedSubjectClass=null;$('studentId').replaceChildren();$('subjectId').replaceChildren();lock(false)};
$('studentId').onchange=()=>lock(false);
$('save').onclick=()=>status('व्यक्तिगत अङ्क सुरक्षित गर्ने सुविधा बन्द छ। सम्पूर्ण कक्षाको अङ्क प्रयोग गर्नुहोस्।');
$('readSavedSettings').onclick=async()=>{
 if(!$('term').value){$('savedSettingsSummary').textContent=ASK_EXAM_FIRST;return}
 if(busy||actor?.role!=='school_admin'||!subjectsLoaded||loadedSubjectClass!==$('schoolClass').value||!$('subjectId').value)return;
 const member=actor,attempt=epoch,request=optionRequest,selectedSchoolId=schoolId,classId=$('schoolClass').value,subjectId=$('subjectId').value,examId=$('term').value;
 const check=()=>{if(epoch!==attempt||optionRequest!==request||actor!==member||auth?.currentUser?.uid!==member.uid||schoolId!==selectedSchoolId||classId!==$('schoolClass').value||subjectId!==$('subjectId').value||examId!==$('term').value)throw Error('Session or selection changed')};
 const verify=async()=>{check();const session=await verifySchoolSession({schoolId:selectedSchoolId,uid:member.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});check();if(session.role!=='school_admin')throw Error('School Admin required')};
 lock(true);$('savedSettingsSummary').textContent='सुरक्षित Settings पढिँदैछ…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  const settings=await discoverVerifiedSubjectExamSettings({db,api:{...api,getDocs:api.getDocsFromServer},schoolId:selectedSchoolId,classId,subjectId,examId,revalidate:verify});
  check();
  const pair=primaryAchievementPair(settings.components,classId);
  const total=pair?settings.components.find(c=>c.key===pair.scoreKey).fullMarks:settings.components.reduce((sum,c)=>sum+c.fullMarks,0);
  $('savedSettingsSummary').textContent=settings.components.map(c=>c.name+' : '+c.fullMarks).join(' | ')+' | Full Marks: '+total+'। Marks Entry ले यही सुरक्षित पूर्णाङ्क पढ्छ।';
 }catch(e){if(epoch===attempt&&optionRequest===request&&actor===member)$('savedSettingsSummary').textContent='सुरक्षित Settings उपलब्ध भएन। छानिएको कक्षा, विषय र Term जाँच्नुहोस्: '+neError(e)}
 finally{if(epoch===attempt&&optionRequest===request)lock(false)}
};
$('loadLegacySettings').onclick=async()=>{
  if($('term').value!=='1st')return;
 if(busy||actor?.role!=='school_admin'||!subjectsLoaded||loadedSubjectClass!==$('schoolClass').value||!$('subjectId').value)return;
 const member=actor,attempt=epoch,request=optionRequest,selectedSchoolId=schoolId,classId=$('schoolClass').value,subjectId=$('subjectId').value,examId=$('term').value;
 const group=Number(classId)<=3?'1-3':Number(classId)<=5?'4-5':Number(classId)<=8?'6-8':'9-10';
 const check=()=>{if(epoch!==attempt||optionRequest!==request||actor!==member||auth?.currentUser?.uid!==member.uid||schoolId!==selectedSchoolId||classId!==$('schoolClass').value||subjectId!==$('subjectId').value||examId!==$('term').value)throw Error('Session or selection changed')};
 const verify=async()=>{check();const session=await verifySchoolSession({schoolId:selectedSchoolId,uid:member.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});check();if(session.role!=='school_admin')throw Error('School Admin required')};
 lock(true);$('legacySettingsStatus').textContent='पुरानो Settings जाँच हुँदैछ…';$('legacyTermCoverage').textContent='';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  await verify();
  const subjects=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:selectedSchoolId,schoolClass:classId,assertCurrent:check});
  const selected=await api.getDocFromServer(api.doc(db,'schools',selectedSchoolId,'subjects',subjectId));check();
  if(!selected.exists()||typeof selected.data().name!=='string'||!selected.data().name.trim()||selected.data().name!==subjects.find(s=>s.id===subjectId)?.name)throw Error('Selected subject identity changed');
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',selectedSchoolId,'mark_settings'),api.where('classGroup','==',group),api.limit(201)));check();
  if(!Array.isArray(snap.docs)||snap.docs.length>200)throw Error('Legacy settings exceed class group limit');
  const records=snap.docs.map(d=>{if(d.ref?.path!==undefined&&d.ref.path!=='schools/'+selectedSchoolId+'/mark_settings/'+d.id)throw Error('Foreign legacy settings path');return {id:d.id,fields:d.data()}});
  const result=prepareReviewableLegacySettingsEditor({schoolId:selectedSchoolId,classId,subjectId,examId,subjects,records});
  // Six bounded, server-only canonical ID checks; advisory only, never select terms or authorize writes.
  const terms=['weekly','monthly','1st','2nd','3rd','final'];
  const coverage=await Promise.all(terms.map(async term=>{
   const target=prepareNewSubjectExamSettings({...result.settings,examId:term});
   const snapshot=await api.getDocFromServer(api.doc(db,'schools',selectedSchoolId,'mark_settings',target.id));check();
   return {term,exists:snapshot.exists()};
  }));
  await verify();check();
  if($('newSettingsComponents').value.trim()&&!window.confirm('हाल फाराममा भएका शीर्षक र पूर्णाङ्कलाई पुरानो Settings ले बदल्ने? कुनै अभिलेख Save हुँदैन।')){ $('legacySettingsStatus').textContent='पुरानो Settings लोड रद्द भयो।';return; }
  if(result.equivalentSources===true&&!window.confirm('मूल विषय '+result.sourceSubject+' का सबै प्राथमिकता प्राप्त Settings को शीर्षक र पूर्णाङ्क समान छन्। साझा सेटिङ फाराममा भर्ने? मूल अभिलेख परिवर्तन वा Save हुँदैन।')){ $('legacySettingsStatus').textContent='समान स्रोतको समीक्षा रद्द भयो।';return; }
  $('newSettingsComponents').value=result.settings.components.map(c=>[c.key,c.name,c.fullMarks].join(',')).join('\n');
  legacySettingsLoaded=true;
  $('legacyTermCoverage').textContent='Existing: '+(coverage.filter(x=>x.exists).map(x=>x.term).join(', ')||'—')+' | Missing: '+(coverage.filter(x=>!x.exists).map(x=>x.term).join(', ')||'—');

  $('legacySettingsStatus').textContent='मूल विषय: '+result.sourceSubject+' ('+result.sourceScope+')। पुराना सुरक्षित शीर्षक र पूर्णाङ्क मात्र भरिए। Term र पूर्णाङ्क जाँचेर Create गर्नुहोस्। Final को छुट्टै Theory पूर्णाङ्क स्वतः थपिएको छैन।';
 }catch(e){if(epoch===attempt&&optionRequest===request)$('legacySettingsStatus').textContent='पुरानो Settings लोड भएन। विषय, कक्षा र पूर्णाङ्क जाँच्नुहोस्। '+neError(e)}
 finally{if(epoch===attempt)lock(false)}
};
$('previewLaterTermSettings').onclick=()=>{
 if(busy||actor?.role!=='school_admin'||$('previewLaterTermSettings').disabled)return;
 const examId=$('term').value;
 if(!['2nd','3rd','final'].includes(examId))return;
 clearLegacySettingsEditor();
 $('newSettingsComponents').value='';
 syncSettingsEditor();
 $('laterTermSettingsNotice').textContent=examId+' का आफ्नै स्वतन्त्र Subject Assessment Settings बनाउनुहोस्। First Term बाट कुनै शीर्षक वा पूर्णाङ्क प्रतिलिपि हुँदैन। Add Component प्रयोग गरी आवश्यक शीर्षक र पूर्णाङ्क आफैँ राख्नुहोस्; Create अघि सबै जाँच गर्नुहोस्।';
};
$('createExamSettings').onclick=async()=>{
 if(!$('term').value){$('settingsCreateResult').textContent=ASK_EXAM_FIRST;return}
 if(busy||actor?.role!=='school_admin'||!subjectsLoaded||loadedSubjectClass!==$('schoolClass').value||!$('subjectId').value)return;
 const attempt=epoch,uid=actor.uid,selectedSchoolId=schoolId,classId=$('schoolClass').value,subjectId=$('subjectId').value,examId=$('term').value;
 const output=$('settingsCreateResult');output.textContent='';
 let settings;
 try{
  const components=parseSettingsComponents($('newSettingsComponents').value);
  settings=prepareNewSubjectExamSettings({schoolId:selectedSchoolId,classId,subjectId,examId,components});

  const summary=settings.components.map(c=>c.name+' / '+c.fullMarks).join('\n');
  const subjectLabel=$('subjectId').selectedOptions[0]?.textContent||subjectId;
  if(!confirmSaveReview('विद्यालय '+selectedSchoolId+' / कक्षा '+classId+' / विषय '+subjectLabel+' / Term '+examId+' का लागि स्वतन्त्र Settings सिर्जना गर्ने?\n'+summary+'\nयो Term को Settings मात्र सिर्जना हुन्छ।'))return;
 }catch(error){output.textContent='सेटिङ अमान्य: '+neError(error);return}
 lock(true);
 try{
  const revalidate=async()=>{if(attempt!==epoch||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId||classId!==$('schoolClass').value||subjectId!==$('subjectId').value||examId!==$('term').value)throw new Error('Session or selection changed');const session=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(session.role!=='school_admin')throw new Error('School Admin required')};
  await revalidate();
  const existing=await api.getDoc(api.doc(db,'schools',selectedSchoolId,'mark_settings',settings.id));
  await revalidate();
  if(existing.exists())throw new Error('Settings already exist. No changes made');
  const selectedSubject=await api.getDoc(api.doc(db,'schools',selectedSchoolId,'subjects',subjectId));
  await revalidate();
  if(!selectedSubject.exists()||selectedSubject.data().schoolId!==selectedSchoolId||selectedSubject.data().class!==classId||selectedSubject.data().active!==true)throw new Error('Selected subject is no longer active in this class');
  const result=await createNewSubjectExamSettings({db,api,actor,settings});
  if(attempt===epoch){clearSettingsAudit();invalidateClassMarks();clearLegacyClass();$('legacyTermCoverage').textContent='';output.textContent='Settings created for '+examId+' only. अर्को Term का लागि छुट्टै Settings सिर्जना गर्नुहोस्। कक्षाको अङ्क पुनः लोड गर्नुहोस्।';window.alert('Saved successfully.');}
 }catch(error){if(attempt===epoch)output.textContent='सेटिङ सिर्जना भएन: '+neError(error)}
 finally{if(attempt===epoch)lock(false)}
};

async function readLegacyClassPreview(){
 if(!$('term').value)throw Error(ASK_EXAM_FIRST);
  if(['2nd','3rd','final'].includes($('term').value))throw new Error('Second, Third र Final Term का Settings स्वतन्त्र रूपमा राख्नुहोस्। First Term को पुरानो Settings समीक्षा यहाँ प्रयोग हुँदैन।');
 const member=actor,attempt=epoch,request=optionRequest,selectedSchoolId=schoolId,classId=$('schoolClass').value,examId=$('term').value;
 const check=()=>{if(!member||member.role!=='school_admin'||epoch!==attempt||optionRequest!==request||actor!==member||auth?.currentUser?.uid!==member.uid||schoolId!==selectedSchoolId||classId!==$('schoolClass').value||examId!==$('term').value)throw Error('Session or selection changed')};
 const verify=async()=>{check();const session=await verifySchoolSession({schoolId:selectedSchoolId,uid:member.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});check();if(session.role!=='school_admin')throw Error('School Admin required')};
 if(!/^(?:[1-9]|10)$/.test(classId)||!await enforceSchoolIdle(auth,authSdk))throw Error('Unsupported class or expired login');
 await verify();
 const subjects=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:selectedSchoolId,schoolClass:classId,assertCurrent:check});
 const group=Number(classId)<=3?'1-3':Number(classId)<=5?'4-5':Number(classId)<=8?'6-8':'9-10';
 const collection=api.collection(db,'schools',selectedSchoolId,'mark_settings');
 const [legacy,canonical]=await Promise.all([
  api.getDocsFromServer(api.query(collection,api.where('classGroup','==',group),api.limit(201))),
  api.getDocsFromServer(api.query(collection,api.where('classId','==',classId),api.where('examId','==',examId),api.limit(201)))
 ]);check();
 const unpack=snap=>{
  if(!Array.isArray(snap.docs)||snap.docs.length>200)throw Error('Incomplete settings inventory');
  return snap.docs.map(d=>{const fields=d.data();if(fields.schoolId!==selectedSchoolId||d.ref?.path!==undefined&&d.ref.path!=='schools/'+selectedSchoolId+'/mark_settings/'+d.id)throw Error('Foreign settings record');return {id:d.id,fields}});
 };
 const records=unpack(legacy),existing=unpack(canonical);
 check();
 const rows=[];
 for(const subject of subjects.filter(x=>x.active===true)){
  check();const row={subjectId:subject.id,subject:subject.name,status:'Review required',source:'',settings:null};
  if(existing.some(r=>r.fields.subjectId===subject.id||r.id===classId+'_'+subject.id+'_'+examId)){row.status='Existing — protected';rows.push(row);continue}
  let candidate;
  const input={schoolId:selectedSchoolId,classId,subjectId:subject.id,examId,subjects,records};
  try{candidate=prepareReviewableLegacySettingsEditor(input)}catch(error){
   const detail=explainLegacySettingsReview(input,error);
   row.source=detail.notice+(detail.sources.length?' '+detail.sources.map(s=>s.name+': '+(s.invalid?'अमान्य':s.components.map(c=>c.name+' / '+c.fullMarks).join(' | ')+'; Full Marks: '+s.fullMarks)).join(' ; '):'');
   rows.push(row);continue
  }
  const snap=await api.getDocFromServer(api.doc(db,'schools',selectedSchoolId,'mark_settings',candidate.settings.id));check();
  if(snap.exists()){row.status='Existing — protected';rows.push(row);continue}
  rows.push({...row,status:'Ready',source:'पहिलेका सामान्य Settings बाट '+examId+' का लागि स्वतन्त्र समीक्षा — '+candidate.sourceSubject+' ('+candidate.sourceScope+(candidate.equivalentSources?' — समान प्रमाणित स्रोत, Admin समीक्षा आवश्यक':'')+')',sourceId:candidate.sourceId,sourceIds:candidate.sourceIds??[candidate.sourceId],settings:candidate.settings});
 }
 await verify();check();return rows;
}
function renderLegacyClassRows(rows){
 $('legacyClassRows').replaceChildren();
  legacyClassPreview=rows;
  for(const row of rows){
   const tr=document.createElement('tr'),select=document.createElement('td');
   if(row.status==='Ready'){const input=document.createElement('input');input.type='checkbox';input.value=row.subjectId;input.setAttribute('aria-label',row.subject);input.onchange=()=>lock(false);select.append(input)}
   tr.append(select);
   for(const value of [row.subject,row.status,row.settings?row.source+' — '+row.settings.components.map(c=>c.name+' / '+c.fullMarks).join(' | '):row.source||'—']){const td=document.createElement('td');td.textContent=value;tr.append(td)}
   $('legacyClassRows').append(tr);
  }
}
$('previewLegacyClass').onclick=async()=>{
 if(busy||actor?.role!=='school_admin')return;
 const attempt=epoch;clearLegacyClass();lock(true);$('legacyClassStatus').textContent='कक्षाका Settings जाँच हुँदैछन्…';
 try{
  const rows=await readLegacyClassPreview();if(attempt!==epoch)return;
  renderLegacyClassRows(rows);
  $('legacyClassStatus').textContent=rows.filter(x=>x.status==='Ready').length+' विषय समीक्षा र सिर्जनाका लागि उपलब्ध छन्। स्वतः कुनै Settings सुरक्षित हुँदैन।';
 }catch(e){if(attempt===epoch)$('legacyClassStatus').textContent='कक्षाका Settings उपलब्ध भएनन्: '+neError(e)}
 finally{if(attempt===epoch)lock(false)}
};
$('createLegacyClass').onclick=async()=>{
 if(busy||actor?.role!=='school_admin')return;
 const rows=selectedLegacyRows();if(rows.length<1||rows.length>5)return;
 const attempt=epoch,member=actor;
 const description=rows.map(r=>r.subject+' — '+r.settings.components.map(c=>c.name+' / '+c.fullMarks).join(' | ')).join('\n');
 if(!confirmSaveReview('विद्यालय '+schoolId+' / कक्षा '+$('schoolClass').value+' / Term '+$('term').value+' का छानिएका विषय सिर्जना गर्ने?\n'+description+'\nपुरानो Settings परिवर्तन हुँदैन।'))return;
 lock(true);
 try{
  const fresh=await readLegacyClassPreview();
  if(attempt!==epoch||actor!==member)throw Error('Session changed');
  for(const row of rows){const now=fresh.find(r=>r.subjectId===row.subjectId);if(!now||now.status!=='Ready'||JSON.stringify(now.sourceIds??[now.sourceId])!==JSON.stringify(row.sourceIds??[row.sourceId])||now.source!==row.source||JSON.stringify(now.settings)!==JSON.stringify(row.settings))throw Error('Settings or source changed; review again')}
  const result=await createNewSubjectExamSettings({db,api,actor:member,settings:rows[0].settings,additionalSubjects:rows.slice(1).map(r=>r.settings)});
  if(attempt===epoch&&actor===member){
   const created=new Set(rows.map(r=>r.subjectId));
   // Retain the immediately preceding server review, with only the successfully
   // committed targets marked protected. A later Create always re-reads it.
   const remaining=fresh.map(row=>created.has(row.subjectId)?{...row,status:'Existing — protected',settings:null,source:'Settings created'}:row);
   clearSettingsAudit();invalidateClassMarks();clearLegacySettingsEditor();
   renderLegacyClassRows(remaining);
   $('legacyClassStatus').textContent=result.createdCount+' विषयका Settings सिर्जना भए। '+remaining.filter(r=>r.status==='Ready').length+' विषय समीक्षा र सिर्जनाका लागि बाँकी छन्। अर्को Save अघि पुनः जाँच हुनेछ।';window.alert('Saved successfully.');
  }
 }catch(e){if(attempt===epoch){clearLegacyClass();$('legacyClassStatus').textContent='सेटिङ सिर्जना भएन। पुनः समीक्षा गर्नुहोस्: '+neError(e)}}
 finally{if(attempt===epoch)lock(false)}
};


function invalidateClassMarks(){$('prefillAdminLegacy').disabled=true;$('adminLegacyStatus').textContent='';$('serverReviewMarks').disabled=true;$('serverPublicationStatus').textContent='';$('privateClassReview').disabled=true;$('privateClassReviewStatus').textContent='';$('saveClassDraft').disabled=true;$('classDraftStatus').textContent='';classDraftRevision=null;setRevisionAction($('saveClassDraft'),classDraftRevision,'complete subject for review');$('importClassExcelFile').value='';$('importClassExcelFile').disabled=true;$('importClassExcel').disabled=true;$('downloadClassTemplateExcel').disabled=true;$('reviewFile').value='';$('reviewFile').disabled=true;$('verifyClassReview').disabled=true;$('reviewVerifyResult').textContent='';reviewPackage=null;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;rosterRequest++;classMarkRoster=[];classMarkContext=null;classMarkSettings=null;$('classMarkRows').replaceChildren();$('classMarkHeader').replaceChildren();$('classMarkCount').textContent='';$('draftCheckResult').textContent='';$('inspectClassMarks').disabled=true;$('saveClassMarks').disabled=true}
$('term').onchange=()=>{clearSettingsAudit();invalidateClassMarks();$('primaryAchievementCount').value='';if(!setupSubjectMode){optionRequest++;subjectsLoaded=false;loadedSubjectClass=null;$('subjectId').replaceChildren();$('subjectScopeNotice').textContent='नयाँ Term का configured subjects लोड गर्नुहोस्।';}clearSubjectSettingsEditor();lock(false)};
$('subjectId').onchange=()=>{optionRequest++;invalidateClassMarks();clearSubjectSettingsEditor();lock(false)};
$('loadClassMarks').onclick=async()=>{
 if(!$('term').value){status(ASK_EXAM_FIRST);return}
 if(busy||actor?.role!=='school_admin'||!subjectsLoaded||loadedSubjectClass!==$('schoolClass').value||!$('subjectId').value){status('पहिले सक्रिय कक्षाका विषय लोड गर्नुहोस्।');return}
 if(!auth?.currentUser?.uid||auth.currentUser.uid!==actor.uid){status('प्रमाणीकरण परिवर्तन भयो। फेरि लगइन गर्नुहोस्।');return}
 if(connection&&!canDiscardLocalMarks())return;
 const attempt=epoch,classId=$('schoolClass').value,term=$('term').value,subjectId=$('subjectId').value,uid=actor.uid,selectedSchoolId=schoolId;
 invalidateClassMarks();const request=rosterRequest;lock(true);
 try{
  const checkSelection=async()=>{if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='school_admin'||schoolId!==selectedSchoolId||classId!==$('schoolClass').value||term!==$('term').value||subjectId!==$('subjectId').value)throw Error('School session or selection changed');};
  await checkSelection();
  const initialSession=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(initialSession.role!=='school_admin')throw Error('School Admin required');
  const settings=await discoverVerifiedSubjectExamSettings({db,api:{...api,getDocs:api.getDocsFromServer},schoolId:selectedSchoolId,classId,subjectId,examId:term,revalidate:checkSelection});
  let roster=await loadDisplayClassRoster({db,api,actor,schoolId:selectedSchoolId,classId});
  if(roster.students.some(student=>!isActiveEnrolledStudent(student)))throw new Error('Class roster includes inactive student; correct enrollment before marks entry');
  const elective=await readElectiveSubjectRoster({db,api,actor,schoolId:selectedSchoolId,classId,subjectId,expectedStudentIds:roster.studentIds,assertCurrent:checkSelection});
  if(elective&&(!elective.complete||!elective.count||roster.mode!=='ready')){
   const verified=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});
   await checkSelection();if(verified.role!=='school_admin')throw Error('School Admin required');
   const th=document.createElement('th');th.textContent='Student (Read-only elective roster)';$('classMarkHeader').append(th);
   const fragment=document.createDocumentFragment();
   for(const student of [...elective.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id))){
    const row=document.createElement('tr'),cell=document.createElement('td');cell.textContent=studentDisplayName(student);row.append(cell);fragment.append(row);
   }
   $('classMarkRows').append(fragment);$('classMarkCount').textContent=electiveReviewNotice(elective);
   status(electiveReviewNotice(elective));return;
  }
  roster=selectSubjectDraftRoster(roster,elective);
  const draftDocId=completeClassDraftId({classId,subjectId,examId:term});
  // The shared Main Mark Ledger is opt-in. Its Firestore Rules intentionally
  // deny even a get() of a missing ledger document while the school has not
  // enabled the reviewed-ledger feature. Read the school control first and
  // only request that path for an enabled school; otherwise preserve the
  // existing Admin Draft-only workflow without triggering permission-denied.
  const schoolSnapshot=await api.getDocFromServer(api.doc(db,'schools',selectedSchoolId));await checkSelection();
  const ledgerReadable=schoolSnapshot.exists()&&schoolSnapshot.data()?.sparkReviewedClassSavesEnabled===true;
  const [draftSnap,ledgerSnap]=await Promise.all([
   api.getDocFromServer(api.doc(db,'schools',selectedSchoolId,'class_mark_drafts',draftDocId)),
   ledgerReadable?api.getDocFromServer(api.doc(db,'schools',selectedSchoolId,'spark_reviewed_class_saves',draftDocId)):Promise.resolve(null)
  ]);
  const priorDraft=draftSnap.exists()?draftSnap.data():null;
  // Teacher Save is the shared Main Mark Ledger. If Admin has no newer
  // editable draft yet, prefill the Admin grid from that exact verified
  // ledger snapshot. Keep the Admin Draft revision independent (0 on first
  // Admin correction) so the subsequent reviewed Save can CAS-update the
  // same ledger instead of pretending the teacher record is an Admin Draft.
  const restoredDraft=priorDraft?verifyStoredCompleteClassDraftFor({
   schoolId:selectedSchoolId,classId,subjectId,examId:term,settings,
   expectedStudentIds:roster.studentIds,stored:priorDraft
  }):ledgerSnap?.exists()?verifyReviewedClassSnapshot({
   schoolId:selectedSchoolId,classId,subjectId,examId:term,
   manifest:{schoolId:selectedSchoolId,classId,version:roster.version,ids:roster.studentIds},
   settings:{...settings,id:draftDocId},saved:ledgerSnap.data()
  }):null;
  const finalSession=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(finalSession.role!=='school_admin')throw new Error('School Admin session revoked during roster load');
  if(request!==rosterRequest||attempt!==epoch||classId!==$('schoolClass').value||term!==$('term').value||subjectId!==$('subjectId').value)return;
  if(auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId||actor?.schoolId!==selectedSchoolId)throw new Error('Authentication or school changed during roster load');
  // Display alphabetically without changing the authoritative roster IDs used for completeness checks.
  classDraftRevision=priorDraft?(restoredDraft?.revision??0):0;setRevisionAction($('saveClassDraft'),classDraftRevision,'complete subject for review');
  $('classDraftStatus').textContent=priorDraft?'Previously saved full-class Draft Revision '+classDraftRevision+' restored. Check all marks before updating.':restoredDraft?'Teacher Main Mark Ledger values loaded for Admin correction. Inspect before saving.':'No prior Draft or Main Ledger record. Inspect all marks before saving.';
  classMarkSettings=settings;
  const header=$('classMarkHeader');header.replaceChildren();for(const label of ['Student','Absent',...settings.components.map(entryComponentLabel)]){const th=document.createElement('th');th.textContent=label;header.append(th)}
  classMarkRoster=[...roster.students].sort((a,b)=>studentDisplayName(a).localeCompare(studentDisplayName(b),'en',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
  const restoredById=new Map(restoredDraft?.entries.map(entry=>[entry.studentId,entry])??[]);
  const loadedContext=subjectDraftLoadedContext(roster,settings);
  const internalSaveEnabled=schoolSnapshot.exists()&&canFinalizeAdminSubject({school:schoolSnapshot.data(),actor,classId,examId:term,loadedContext});
  classMarkContext={classId,term,subjectId,loadedContext,internalSaveEnabled,restoredFromMainLedger:!priorDraft&&!!restoredDraft&&!!ledgerSnap?.exists()};
  if(internalSaveEnabled)setRevisionAction($('saveClassDraft'),classDraftRevision,'complete subject (school internal)');
  const body=$('classMarkRows'),fragment=document.createDocumentFragment();
  for(const student of classMarkRoster){
   const row=document.createElement('tr');row.dataset.studentId=student.id;
   const name=document.createElement('td');name.textContent=studentDisplayName(student);row.append(name);
   const saved=restoredById.get(student.id);
   const absenceCell=document.createElement('td'),absence=document.createElement('input');absence.type='checkbox';absence.dataset.absent='true';absence.checked=saved?.isAbsent===true;absence.setAttribute('aria-label','Absent '+student.id);absenceCell.append(absence);row.append(absenceCell);
   for(const component of settings.components){
    const td=document.createElement('td'),input=document.createElement('input');
    input.type='number';input.min='0';input.max=String(component.fullMarks);input.step='any';input.dataset.field=component.key;
    if(saved){input.value=saved.isAbsent?'':String(saved.values[component.key]);input.disabled=saved.isAbsent}
    input.setAttribute('aria-label',component.name+' marks for '+student.id);td.append(input);row.append(td);
   }fragment.append(row);
  }
  body.append(fragment);
  savedFormSnapshot=marksInputSnapshot(body);
  $('downloadClassTemplateExcel').disabled=false;$('importClassExcelFile').disabled=false;
  $('classMarkCount').textContent=roster.count+(roster.elective?' enrolled elective students. ':' students in full roster. ')+(restoredDraft?'Saved marks loaded. ':'')+(internalSaveEnabled?'Save available after inspection.':'Marks can be saved for review; Ledger Save unavailable.');
  status(internalSaveEnabled?'कक्षाका विद्यार्थी लोड भए। पूरा विषयको अङ्क जाँच गरी Save गर्नुहोस्।':'कक्षाका विद्यार्थी लोड भए। निजी Draft मात्र सुरक्षित गर्न मिल्छ।');
 }catch(e){if(request===rosterRequest&&attempt===epoch){invalidateClassMarks();lock(false);$('message').dataset.rosterErrorCode=e?.code??'';$('message').dataset.rosterActorRole=actor?.role??'';$('message').dataset.rosterActorActive=String(actor?.active??'');$('message').dataset.rosterActorSchoolMatches=String(actor?.schoolId===selectedSchoolId);$('message').dataset.rosterUidMatches=String(auth?.currentUser?.uid===actor?.uid);status('सम्पूर्ण कक्षाको विद्यार्थी सूची लोड भएन: '+neError(e))}}
 finally{if(request===rosterRequest&&attempt===epoch)lock(false)}
};
// Reuse the exact V46 prefill validator. Only a new, blank local Admin form
// can receive original marks; a saved Draft or existing edits are protected.
$('prefillAdminLegacy').onclick=async()=>{
 if(busy||$('prefillAdminLegacy').disabled||actor?.role!=='school_admin'||classDraftRevision!==0||classMarkContext?.restoredFromMainLedger)return;
 const context=classMarkContext,settings=classMarkSettings,selected=actor,id=schoolId,attempt=epoch,request=rosterRequest;
 const {classId,subjectId,term}=context;
 const check=()=>{if(epoch!==attempt||rosterRequest!==request||actor!==selected||auth?.currentUser?.uid!==selected.uid||schoolId!==id||classMarkContext!==context||classDraftRevision!==0||$('schoolClass').value!==classId||$('subjectId').value!==subjectId||$('term').value!==term)throw Error('School session changed')};
 const blank=()=>[...$('classMarkRows').querySelectorAll('input')].every(input=>input.matches('[data-absent]')?!input.checked:input.value==='');
 if(!blank()){$('adminLegacyStatus').textContent='फाराममा पहिले नै अङ्क छन्। पुराना अङ्कले बदलिएको छैन। आवश्यक भए कक्षा पुनः लोड गर्नुहोस्।';return;}
 lock(true);
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();
  const history=await loadAdminLegacyMarks({db,api,actor:selected,schoolId:id,classId,subjectId,term,assertCurrent:check});
  const serverApi={...api,getDoc:api.getDocFromServer,getDocs:api.getDocsFromServer};
  const fresh=await discoverVerifiedSubjectExamSettings({db,api:serverApi,schoolId:id,classId,subjectId,examId:term,revalidate:async()=>{check();const v=await verifySchoolSession({schoolId:id,uid:selected.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));check();return snap.exists()?snap.data():null}});if(v.role!=='school_admin')throw Error('School Admin required');}});
  const roster=await refreshSubjectDraftRoster({db,api:serverApi,actor:selected,schoolId:id,classId,subjectId,assertCurrent:check,roster:await loadDraftRoster({db,api:serverApi,actor:selected,schoolId:id,classId})});
  const target=await api.getDocFromServer(api.doc(db,'schools',id,'class_mark_drafts',completeClassDraftId({classId,subjectId,examId:term})));check();
  if(target.exists()||!sameMarkJson(settings.components,fresh.components)||!sameMarkJson([...roster.studentIds].sort(),classMarkRoster.map(x=>x.id).sort())||roster.students.some(x=>!isActiveEnrolledStudent(x))||!blank())throw Error('Draft, settings or roster changed');
  const result=prepareLegacyDraftPrefill({history,settings:fresh,studentIds:roster.studentIds});
  const byId=new Map(result.entries.map(x=>[x.studentId,x])),rendered=[...$('classMarkRows').children];
  if(rendered.length!==classMarkRoster.length||new Set(rendered.map(r=>r.dataset.studentId)).size!==rendered.length)throw Error('Student grid changed');
  const targets=rendered.map((row,i)=>{
   if(row.dataset.studentId!==classMarkRoster[i].id)throw Error('Student grid changed');
   const absent=row.querySelector('input[data-absent]'),inputs=[...row.querySelectorAll('input[data-field]')];
   if(!absent||inputs.length!==fresh.components.length||inputs.some((input,i)=>input.dataset.field!==fresh.components[i].key))throw Error('Component grid changed');
   return {entry:byId.get(row.dataset.studentId),absent,inputs};
  });
  check();
  for(const {entry,absent,inputs} of targets){if(!entry)continue;absent.checked=entry.isAbsent;for(const input of inputs)input.value=entry.isAbsent?'':String(entry.values[input.dataset.field]);}
  reviewPackage=null;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;$('reviewFile').value='';$('reviewVerifyResult').textContent='';
  $('draftCheckResult').textContent='पुराना अङ्क पुनः Validate गर्नुहोस्।';
  $('adminLegacyStatus').textContent=legacyDraftPrefillStatus(result,roster.studentIds.length);
 }catch(e){if(epoch===attempt&&rosterRequest===request)$('adminLegacyStatus').textContent='पुराना अङ्क ल्याउन सकिएन। कुनै नयाँ अङ्क सुरक्षित भएको छैन। '+neError(e)}
 finally{if(epoch===attempt&&rosterRequest===request)lock(false)}
};
// Any edit invalidates the previously displayed draft inspection.
$('classMarkRows').addEventListener('input',event=>{
 if(!event.target?.matches?.('input[data-field],input[data-absent]'))return;
 if(event.target.matches('input[data-absent]')){const row=event.target.closest('tr');for(const input of row.querySelectorAll('input[data-field]')){input.value='';input.disabled=event.target.checked}}
 reviewPackage=null;$('saveClassDraft').disabled=true;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;$('reviewFile').value='';$('reviewFile').disabled=true;$('verifyClassReview').disabled=true;
 $('reviewVerifyResult').textContent='';
 $('draftCheckResult').textContent='Marks changed. Inspect again before saving.';
});
// Spreadsheet-style Ctrl+V: one or more rows and columns of numeric cells.
// Never trusts imported student IDs or clipboard headers. Read-only roles
// cannot edit; validation is all-or-nothing before touching the local draft.
$('classMarkRows').addEventListener('paste',event=>{
 const start=event.target;
 if(!start?.matches?.('input[data-field]')||!classMarkContext||!classMarkSettings||
    busy||actor?.role!=='school_admin'||actor?.active!==true||
    actor?.schoolId!==schoolId||auth?.currentUser?.uid!==actor.uid)return;
 const value=event.clipboardData?.getData('text/plain');
 if(typeof value!=='string'||!(value.includes('\t')||/\r|\n/.test(value)))return;
 event.preventDefault();
 try{
  const context=classMarkContext;
  if(context.classId!==$('schoolClass').value||context.term!==$('term').value||
     context.subjectId!==$('subjectId').value)
   throw Error('Class, subject or term changed; reload');
  const rendered=[...$('classMarkRows').children];
  if(rendered.length!==classMarkRoster.length)throw Error('Class roster changed; reload');
  const rows=rendered.map((tr,i)=>{
   if(tr.dataset.studentId!==classMarkRoster[i]?.id)
    throw Error('Student row changed; reload class');
   const absent=tr.querySelectorAll('input[data-absent]'),fields=tr.querySelectorAll('input[data-field]');
   if(absent.length!==1||fields.length!==classMarkSettings.components.length)
    throw Error('Marks grid changed; reload class');
   for(let k=0;k<fields.length;k++){
    if(fields[k].dataset.field!==classMarkSettings.components[k].key||
       fields[k].disabled!==absent[0].checked)
     throw Error('Configured mark field changed; reload class');
   }
   return {id:tr.dataset.studentId,absent:absent[0].checked};
  });
  const startTr=start.closest('tr'),startRowIndex=rendered.indexOf(startTr);
  const inputNodes=[...startTr.querySelectorAll('input[data-field]')];
  const startComponentIndex=inputNodes.indexOf(start);
  const planned=planClassMarksGridPaste({text:value,studentRows:rows,
   components:classMarkSettings.components,startRowIndex,startComponentIndex});
  // All cells pass settings and bounds checks; now update local form only.
  for(const cell of planned.updates){
   const input=rendered[cell.rowIndex].querySelectorAll('input[data-field]')[cell.componentIndex];
   input.value=cell.value;
  }
  start.dispatchEvent(new Event('input',{bubbles:true}));
  $('draftCheckResult').textContent=planned.cells+' mark cells pasted for '+planned.rows+
   ' student rows. Review all marks before Save. Nothing published.';
  status('Excel बाट '+planned.cells+' अंक Paste भयो। सबै अङ्क पूरा भएपछि Save गर्न मिल्छ।');
 }catch(error){
  $('draftCheckResult').textContent='टाँस्ने प्रक्रिया अस्वीकृत भयो। कुनै कोष परिवर्तन भएको छैन: '+neError(error);
  status('Paste असफल: '+neError(error));
 }
});

function collectClassMarkEntries(){
 if(!classMarkContext||!classMarkSettings)throw new Error('Load verified settings and full roster first');
 const rendered=[...$('classMarkRows').children],expected=new Set(classMarkRoster.map(s=>s.id)),seen=new Map();
 if(rendered.length!==expected.size)throw new Error('Class roster changed; reload');
 for(const row of rendered){const id=row.dataset.studentId;if(!expected.has(id)||seen.has(id))throw new Error('Unexpected or duplicate student');seen.set(id,row)}
 return classMarkRoster.map(student=>{
  const row=seen.get(student.id),values={};
  for(const component of classMarkSettings.components){const inputs=[...row.querySelectorAll('input[data-field]')].filter(input=>input.dataset.field===component.key);if(inputs.length!==1)throw new Error('Component fields changed; reload');values[component.key]=inputs[0].value}
  if(row.querySelectorAll('input[data-field]').length!==classMarkSettings.components.length)throw new Error('Unexpected mark component field');
  const absentInputs=row.querySelectorAll('input[data-absent]');if(absentInputs.length!==1)throw new Error('Absence field changed; reload');
  return {studentId:student.id,isAbsent:absentInputs[0].checked,values:absentInputs[0].checked?{}:values};
 });
}
$('inspectClassMarks').onclick=async()=>{
 if(busy||!classMarkContext)return;
 const attempt=epoch,request=rosterRequest,uid=actor?.uid,selectedSchoolId=schoolId;
 lock(true);
 try{
  if(!uid||auth?.currentUser?.uid!==uid)throw new Error('School session changed');
  const verified=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(verified.role!=='school_admin'||attempt!==epoch||request!==rosterRequest||actor?.uid!==uid||schoolId!==selectedSchoolId||auth?.currentUser?.uid!==uid)throw new Error('School session changed during inspection');
  const currentSettings=await discoverVerifiedSubjectExamSettings({db,api:{...api,getDocs:api.getDocsFromServer},schoolId:selectedSchoolId,classId:classMarkContext.classId,subjectId:classMarkContext.subjectId,examId:classMarkContext.term,revalidate:async()=>{if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='school_admin'||schoolId!==selectedSchoolId)throw Error('School session changed');}});
  if(!classMarkSettings||currentSettings.settingsId!==classMarkSettings.settingsId||JSON.stringify(currentSettings.components)!==JSON.stringify(classMarkSettings.components))throw new Error('Subject examination settings changed; reload class marks');
  const latestRoster=await refreshSubjectDraftRoster({db,api,actor,schoolId:selectedSchoolId,classId:classMarkContext.classId,subjectId:classMarkContext.subjectId,assertCurrent:()=>{if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid)throw Error('School session changed')},roster:await loadDraftRoster({db,api,actor,schoolId:selectedSchoolId,classId:classMarkContext.classId})});
  const loadedStudentIds=new Set(classMarkRoster.map(student=>student.id));
  if(latestRoster.students.some(student=>!isActiveEnrolledStudent(student))||latestRoster.count!==loadedStudentIds.size||latestRoster.studentIds.some(id=>!loadedStudentIds.has(id)))throw new Error('Class roster changed or contains inactive student; reload marks entry');
  const finalSession=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(finalSession.role!=='school_admin')throw new Error('School Admin session revoked during roster refresh');
 }catch(error){if(attempt===epoch&&request===rosterRequest){invalidateClassMarks();status('विद्यालयको अधिकार, विद्यार्थी सूची वा विषयको सेटिङ परिवर्तन भएको हुन सक्छ। कक्षा पुनः लोड गर्नुहोस्।')}return}
 finally{if(attempt===epoch)lock(false)}
 if(busy||!classMarkContext||attempt!==epoch||request!==rosterRequest||actor?.uid!==uid||schoolId!==selectedSchoolId||auth?.currentUser?.uid!==uid)return;
 const {classId,term,subjectId}=classMarkContext;
 if(!actor||auth?.currentUser?.uid!==actor.uid||actor.schoolId!==schoolId){invalidateClassMarks();status('विद्यालयको लगइन परिवर्तन भयो। पुनः लगइन गर्नुहोस्।');return}
 if(classId!==$('schoolClass').value||term!==$('term').value||subjectId!==$('subjectId').value){invalidateClassMarks();status('छनोट परिवर्तन भयो। विद्यार्थी सूची पुनः लोड गर्नुहोस्।');return}
 try{
  reviewPackage=null;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;
 const expectedStudentIds=classMarkRoster.map(student=>student.id),drafts=collectClassMarkEntries();
  const result=inspectConfiguredClassMarks({schoolId,classId,examId:term,subjectId,settings:classMarkSettings,expectedStudentIds,drafts});
  $('draftCheckResult').textContent=(result.complete?'All student marks valid.':'Class marks incomplete.')+(result.missing.length?' Missing: '+result.missing.slice(0,8).join(', '):'')+(result.invalid.length?' Invalid: '+result.invalid.slice(0,4).map(x=>x.studentId+': '+x.message).join('; '):'');
  if(result.complete){
   if(classMarkRoster.length>MAX_CLASS_STUDENTS)$('classDraftStatus').textContent='कक्षा समीक्षा सफल भयो। एउटा कक्षामा अधिकतम १०० विद्यार्थी मात्र Draft Save गर्न मिल्छ; Excel/review मात्र उपलब्ध छ, कुनै अङ्क सुरक्षित गरिएको छैन।';
   const proposal=prepareConfiguredClassPublication({actor,schoolId,classId,subjectId,examId:term,settings:classMarkSettings,expectedStudentIds,drafts});
   $('draftCheckResult').textContent+=' Read-only publication review: '+proposal.rosterCount+' students; '+proposal.reviewBatches.length+' review groups. No data saved.';
   reviewPackage=buildClassMarksReviewPackage({actor,schoolId,classId,subjectId,examId:term,settings:classMarkSettings,expectedStudentIds,drafts});
   $('downloadClassReview').disabled=false;$('downloadClassReviewExcel').disabled=false;
   $('reviewFile').disabled=false;$('verifyClassReview').disabled=false;
   $('saveClassDraft').disabled=classDraftRevision===null||classMarkRoster.length>MAX_CLASS_STUDENTS;
   $('classDraftStatus').textContent=(classMarkRoster.length>MAX_CLASS_STUDENTS?'१०० भन्दा बढी विद्यार्थीको कक्षा जाँच सफल भयो। हाल Excel/review मात्र उपलब्ध छ; Draft Save बन्द छ।':'Complete roster validated. Save the marks. Official publication is unavailable.');
  }
  status(result.complete?'Draft checked. This does not save or publish marks.':'Draft incomplete. No marks saved.');
 }catch(e){$('draftCheckResult').textContent=neError(e);status('अंक जाँच असफल भयो। कुनै अंक Save गरिएको छैन।')}
};
$('downloadClassReview').onclick=()=>{
 if(!reviewPackage||busy||!actor||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||auth?.currentUser?.uid!==actor.uid||!classMarkContext){status('डाउनलोड गर्नुअघि कक्षाका अङ्क पुनः जाँच्नुहोस्।');return}
 const {classId,subjectId,term}=classMarkContext;
 if(classId!==$('schoolClass').value||subjectId!==$('subjectId').value||term!==$('term').value){reviewPackage=null;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;status('छनोट परिवर्तन भयो। अङ्क पुनः लोड गरी जाँच्नुहोस्।');return}
 const url=URL.createObjectURL(new Blob([reviewPackage.json],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download=reviewPackage.filename;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
 status('हेर्न मात्र मिल्ने JSON समीक्षा डाउनलोड भयो। कुनै अङ्क सुरक्षित वा प्रकाशित भएको छैन।');
};
$('importClassExcelFile').onchange=()=>lock(false);
$('importClassExcel').onclick=async()=>{
 if(busy||!classMarkContext||!classMarkSettings||actor?.role!=='school_admin'||auth?.currentUser?.uid!==actor.uid||!$('importClassExcelFile').files?.[0])return;
 const attempt=epoch,request=rosterRequest,uid=actor.uid,selectedSchoolId=schoolId;
 const context={...classMarkContext},file=$('importClassExcelFile').files[0];
 lock(true);
 try{
  const verified=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(verified.role!=='school_admin')throw new Error('School Admin permission changed');
  const currentSettings=await discoverVerifiedSubjectExamSettings({db,api,schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,examId:context.term,revalidate:async()=>{if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid)throw new Error('Session changed')}});
  const roster=await refreshSubjectDraftRoster({db,api,actor,schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,assertCurrent:()=>{if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid)throw Error('Session changed')},roster:await loadDisplayClassRoster({db,api,actor,schoolId:selectedSchoolId,classId:context.classId})});
  if(roster.students.some(s=>!isActiveEnrolledStudent(s))||roster.count!==classMarkRoster.length||
   roster.studentIds.some(id=>!classMarkRoster.some(s=>s.id===id))||
   currentSettings.settingsId!==classMarkSettings.settingsId||
   JSON.stringify(currentSettings.components)!==JSON.stringify(classMarkSettings.components))throw new Error('Roster or settings changed; reload');
  const drafts=await readSmssMarksExcel(file,{schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,examId:context.term,settings:currentSettings,students:roster.students});
  const result=inspectConfiguredClassMarks({schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,examId:context.term,settings:currentSettings,expectedStudentIds:roster.studentIds,drafts});
  if(!result.complete)throw new Error('Excel marks incomplete or invalid: '+result.invalid.slice(0,3).map(x=>x.studentId+': '+x.message).join('; '));
  if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId||
   context.classId!==$('schoolClass').value||context.subjectId!==$('subjectId').value||context.term!==$('term').value)throw new Error('Session or selection changed');
  const byId=new Map(drafts.map(d=>[d.studentId,d]));
  for(const row of $('classMarkRows').children){
   const draft=byId.get(row.dataset.studentId),absent=row.querySelector('input[data-absent]');
   absent.checked=draft.isAbsent;
   for(const input of row.querySelectorAll('input[data-field]')){input.value=draft.isAbsent?'':String(draft.values[input.dataset.field]);input.disabled=draft.isAbsent}
  }
  reviewPackage=null;$('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;
  $('reviewFile').value='';$('reviewVerifyResult').textContent='';
  $('draftCheckResult').textContent='Excel imported into local draft for '+drafts.length+' students. Inspect again. Nothing saved.';
  status('Excel बाट '+drafts.length+' विद्यार्थीको अंक Draft मा भरियो। Save गरिएको छैन।');
 }catch(e){if(attempt===epoch&&request===rosterRequest)status('Excel Import असफल: '+neError(e))}
 finally{if(attempt===epoch){lock(false)}}
};
$('downloadClassTemplateExcel').onclick=()=>{
 if(busy||actor?.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||auth?.currentUser?.uid!==actor.uid||!classMarkContext||!classMarkSettings||!classMarkRoster.length){status('कक्षाको विद्यार्थी र Examination Settings पुनः लोड गर्नुहोस्।');return}
 const {classId,subjectId,term}=classMarkContext;
 if(classId!==$('schoolClass').value||subjectId!==$('subjectId').value||term!==$('term').value){invalidateClassMarks();status('छनोट परिवर्तन भयो। कक्षा पुनः लोड गर्नुहोस्।');return}
 try{
  const workbook=buildClassMarksExcelSample({schoolId,classId,subjectId,examId:term,settings:classMarkSettings,students:classMarkRoster});
  const url=URL.createObjectURL(workbook),link=document.createElement('a');
  link.href=url;link.download=['smss-v47-marks-sample',schoolId,classId,subjectId,term].join('-')+'.xlsx';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  status('कक्षाको Excel Sample डाउनलोड भयो। कुनै अंक Save गरिएको छैन।');
 }catch(e){status('Excel Sample बनाउन सकिएन: '+neError(e))}
};
$('downloadClassReviewExcel').onclick=()=>{
 if(!reviewPackage||busy||actor?.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId||auth?.currentUser?.uid!==actor.uid||!classMarkContext){status('Excel निर्यात गर्नुअघि कक्षाका अङ्क पुनः जाँच्नुहोस्।');return}
 const {classId,subjectId,term}=classMarkContext;
 if(classId!==$('schoolClass').value||subjectId!==$('subjectId').value||term!==$('term').value){invalidateClassMarks();status('छनोट परिवर्तन भयो। कक्षाको अङ्क समीक्षा पुनः लोड गर्नुहोस्।');return}
 try{
  const studentNames=Object.fromEntries(classMarkRoster.map(s=>[s.id,studentDisplayName(s)]));
  const workbook=buildClassReviewExcel({json:reviewPackage.json,studentNames});
  const url=URL.createObjectURL(workbook);
  const link=document.createElement('a');link.href=url;link.download=reviewPackage.filename.replace(/\.json$/,'.xlsx');link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status('हेर्न मात्र मिल्ने कक्षाको Excel निर्यात भयो। कुनै अङ्क सुरक्षित वा प्रकाशित भएको छैन।');
 }catch(e){status('Excel निर्यात असफल: '+neError(e))}
};
$('verifyClassReview').onclick=async()=>{
 if(busy||!classMarkContext||!classMarkSettings||!$('reviewFile').files?.[0]){status('कक्षाका अङ्क जाँच गरेपछि JSON समीक्षा फाइल छान्नुहोस्।');return}
 const file=$('reviewFile').files[0],attempt=epoch,request=rosterRequest,uid=actor?.uid,selectedSchoolId=schoolId;
 if(file.size>900000){$('reviewVerifyResult').textContent='Review file exceeds 900 KB';return}
 const context={...classMarkContext};
 lock(true);$('verifyClassReview').disabled=true;
 try{
  if(!uid||auth?.currentUser?.uid!==uid||actor?.role!=='school_admin')throw new Error('School Admin session required');
  const json=await file.text();
  if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId)throw new Error('Session changed while reading review file');
  const verified=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(verified.role!=='school_admin')throw new Error('School Admin permission revoked');
  const settings=await discoverVerifiedSubjectExamSettings({db,api,schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,examId:context.term,revalidate:async()=>{const session=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});if(session.role!=='school_admin')throw new Error('School Admin required')}});
  const roster=await refreshSubjectDraftRoster({db,api,actor,schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,assertCurrent:()=>{if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid)throw Error('Session changed')},roster:await loadDraftRoster({db,api,actor,schoolId:selectedSchoolId,classId:context.classId})});
  const finalSession=await verifySchoolSession({schoolId:selectedSchoolId,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(finalSession.role!=='school_admin'||attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId||context.classId!==$('schoolClass').value||context.term!==$('term').value||context.subjectId!==$('subjectId').value)throw new Error('School session or selection changed');
  if(!classMarkSettings||JSON.stringify(settings.components)!==JSON.stringify(classMarkSettings.components)||settings.settingsId!==classMarkSettings.settingsId)throw new Error('Settings changed since marks entry was loaded');
  const loadedIds=new Set(classMarkRoster.map(student=>student.id));
  if(roster.students.some(student=>!isActiveEnrolledStudent(student))||loadedIds.size!==roster.count||roster.studentIds.some(id=>!loadedIds.has(id)))throw new Error('Roster changed or contains inactive student since marks entry was loaded');
  const result=verifyClassMarksReviewPackage({json,actor,schoolId:selectedSchoolId,classId:context.classId,subjectId:context.subjectId,examId:context.term,settings,expectedStudentIds:roster.studentIds});
  if(attempt!==epoch||request!==rosterRequest||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId)throw new Error('School session changed after review validation');
  $('reviewVerifyResult').textContent='Verified '+result.rosterCount+' students against current school records. Review only; nothing saved or published.';
 }catch(error){if(attempt===epoch&&request===rosterRequest)$('reviewVerifyResult').textContent='प्रमाणीकरण असफल: '+neError(error)}
 finally{if(attempt===epoch){lock(false);$('verifyClassReview').disabled=!classMarkContext||!$('reviewFile').files?.length}}
};
$('saveClassDraft').onclick=async()=>{
 if(busy||!reviewPackage||classDraftRevision===null||actor?.role!=='school_admin'||
    actor.active!==true||auth?.currentUser?.uid!==actor.uid||!classMarkContext)return;
 if(classMarkRoster.length>MAX_CLASS_STUDENTS){status('एउटा कक्षामा अधिकतम १०० विद्यार्थी मात्र Draft Save गर्न मिल्छ। ठूलो कक्षा समीक्षा/Excel का लागि मात्र उपलब्ध छ।');return;}
 const attempt=epoch,request=rosterRequest,selectedActor=actor,selectedSchoolId=schoolId,
       selectedClass=classMarkContext.classId,selectedSubject=classMarkContext.subjectId,
       selectedTerm=classMarkContext.term,expectedRevision=classDraftRevision;
 if($('schoolClass').value!==selectedClass||$('subjectId').value!==selectedSubject||
    $('term').value!==selectedTerm)return;
 
 let entries;
 try{entries=collectClassMarkEntries()}catch(e){$('classDraftStatus').textContent='Save रोकियो: '+neError(e);return}
 const finalize=classMarkContext.internalSaveEnabled===true,loadedContext=classMarkContext.loadedContext,settings=classMarkSettings,studentIds=classMarkRoster.map(student=>student.id);
 const scope={schoolId:selectedSchoolId,classId:selectedClass,subjectId:selectedSubject,examId:selectedTerm};
 const check=()=>{if(!active()||attempt!==epoch||request!==rosterRequest||actor!==selectedActor||schoolId!==selectedSchoolId||auth?.currentUser?.uid!==selectedActor.uid||$('schoolClass').value!==selectedClass||$('subjectId').value!==selectedSubject||$('term').value!==selectedTerm)throw Error('School session or selection changed')};
 if(!confirmSaveReview('Class: '+selectedClass+' | Term: '+selectedTerm+' | Subject: '+($('subjectId').selectedOptions[0]?.textContent??selectedSubject)+'\nStudents: '+entries.length+'\n'+(finalize?'Save verified marks for school-internal ledgers. No public result publication.':'Marks will be saved for review. Ledger Save is unavailable for this subject.'),expectedRevision>0?'Update':'Save'))return;
 let verifiedSavedDraft=null;
 lock(true);$('classDraftStatus').textContent='अङ्क सुरक्षित गर्न पुनः जाँच भइरहेको छ…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login निष्क्रियताका कारण समाप्त भयो');
  if(attempt!==epoch||request!==rosterRequest||actor!==selectedActor||schoolId!==selectedSchoolId||
     auth?.currentUser?.uid!==selectedActor.uid)throw Error('School session or selection changed');
  check();
  if(finalize)await verifyAdminInternalSaveEnabled({db,api,actor:selectedActor,context:scope,loadedContext,check});
  const saved=await saveVerifiedCompleteClassDraft({
   db,api,auth,actor:selectedActor,schoolId:selectedSchoolId,classId:selectedClass,
   subjectId:selectedSubject,examId:selectedTerm,drafts:entries,expectedRevision,loadedContext,assertCurrent:check
  });
  if(attempt!==epoch||request!==rosterRequest||actor!==selectedActor||schoolId!==selectedSchoolId||
     auth?.currentUser?.uid!==selectedActor.uid)return;
  if(saved.rosterReverified!==true)throw Error('Saved Draft requires final verification');
  verifiedSavedDraft=saved;
  classDraftRevision=saved.revision;setRevisionAction($('saveClassDraft'),classDraftRevision,finalize?'complete subject (school internal)':'complete subject for review');
  savedFormSnapshot=marksInputSnapshot($('classMarkRows'));
  if(finalize)await finalizeVerifiedAdminSubject({db,api,auth,actor:selectedActor,context:scope,settings,studentIds,drafts:entries,revision:saved.revision,check});
  check();
  classDraftRevision=saved.revision;setRevisionAction($('saveClassDraft'),classDraftRevision,finalize?'complete subject (school internal)':'complete subject for review');savedFormSnapshot=marksInputSnapshot($('classMarkRows'));reviewPackage=null;$('privateClassReviewStatus').textContent='नयाँ Revision सुरक्षित भएको छ। आवश्यक भए नयाँ समीक्षा गर्नुहोस्।';
  $('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;
  $('saveClassDraft').disabled=true;
  $('classDraftStatus').textContent=saved.rosterCount+' विद्यार्थी · Save सफल। '+(finalize?'Ledger मा हेर्न मिल्छ।':'समीक्षाका लागि सुरक्षित; Ledger मा राखिएको छैन।');window.alert(finalize?(saved.revision>1?'Updated successfully.':'Saved successfully.'):'Saved for review. Ledger Save is unavailable for this subject.');
  if(!finalize&&classMarkContext?.loadedContext?.electiveStudentIds)$('privateClassReviewStatus').textContent='ऐच्छिक विषयका अङ्क समीक्षाका लागि सुरक्षित छन्। आधिकारिक प्रकाशन बन्द छ।';
  status('');
 }catch(error){
  if(attempt===epoch&&request===rosterRequest&&actor===selectedActor){
   if(verifiedSavedDraft?.savedDraft===true&&verifiedSavedDraft.rosterReverified===true){
    classDraftRevision=verifiedSavedDraft.revision;
    setRevisionAction($('saveClassDraft'),classDraftRevision,finalize?'complete subject (school internal)':'complete subject for review');
    savedFormSnapshot=marksInputSnapshot($('classMarkRows'));reviewPackage=null;$('saveClassDraft').disabled=true;
    $('downloadClassReview').disabled=true;$('downloadClassReviewExcel').disabled=true;
    $('classDraftStatus').textContent='Draft Revision '+verifiedSavedDraft.revision+' सुरक्षित र पुनःप्रमाणित भयो। तर पछिल्लो '+(finalize?'Private Review/Internal Ledger':'अर्को जाँच')+' चरण पूर्ण रूपमा पुष्टि भएन। Reload गरेर Draft र Ledger स्थिति जाँच्नुहोस्; जाँच नगरी पुनः Save नगर्नुहोस्। कारण: '+neError(error);
    status('Draft सुरक्षित भयो। पछिल्लो समीक्षा वा Ledger चरण पुष्टि भएन; Reload गरेर स्थिति जाँच्नुहोस्।');
    return;
   }
   reviewPackage=null;$('saveClassDraft').disabled=true;
   classDraftRevision=null;setRevisionAction($('saveClassDraft'),classDraftRevision,'complete subject for review');
   $('classDraftStatus').textContent=error.name==='ClassDraftPostSaveReviewError'
     ? 'Saved Revision '+error.revision+' को Commit पुष्टि भएको छ, तर अन्तिम विद्यार्थी सूची/Revision जाँच असफल भयो। फेरि Save नगरी पहिले कक्षा Reload गरेर सुरक्षित अङ्क र Revision जाँच्नुहोस्। कारण: '+(error.cause?.message??error.message)
     : 'Save को स्थिति पुष्टि भएन: '+neError(error)+'। Network समस्या भए Save भइसकेको हुन सक्छ। फेरि Save गर्नु अघि कक्षा Reload गरी Revision जाँच्नुहोस्।';
   status(finalize?'Ledger Save पुष्टि भएको छैन। अङ्क सुरक्षित भएको हुन सक्छ। Reload गरेर जाँच्नुहोस्; तुरुन्त पुनः Save नगर्नुहोस्।':'आधिकारिक Marks/Grade मा परिवर्तन भएको छैन। Save को अवस्था जाँच्नुपर्छ; तुरुन्त दोहोर्‍याएर Save नगर्नुहोस्।');
  }
 }finally{if(attempt===epoch)lock(false)}
};
// Classes 9/10: rebuild every optional-subject roster from student choices (V46 parity).
$('refreshElectiveRosters').onclick=async()=>{
 const classId=$('schoolClass').value;
 if(busy||actor?.role!=='school_admin'||!['9','10'].includes(classId))return;
 const selectedActor=actor,selectedSchool=schoolId,attempt=epoch;
 const check=()=>{if(attempt!==epoch||actor!==selectedActor||auth?.currentUser?.uid!==selectedActor.uid||schoolId!==selectedSchool||$('schoolClass').value!==classId)throw Error('School or class selection changed')};
 if(!window.confirm('कक्षा '+classId+' का विद्यार्थीले रोजेको ऐच्छिक विषय अनुसार हरेक ऐच्छिक विषयको विद्यार्थी सूची अद्यावधिक गर्ने?'))return;
 lock(true);const show=t=>{$('electiveRosterStatus').textContent=t};show('विद्यार्थीको ऐच्छिक विषय छनोट जाँच हुँदैछ…');
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();
  const result=await refreshElectiveRosterManifests({db,api,auth,actor:selectedActor,schoolId:selectedSchool,classId,check});check();
  show(result.subjects.length?result.subjects.map(s=>s.name+': '+s.count+' विद्यार्थी'+(s.empty?' (कसैले रोजेको छैन)':s.written?' — अद्यावधिक भयो':' — पहिले नै मिलेको')).join(' · '):'यस कक्षामा ऐच्छिक विषय छैन।');
 }catch(e){if(attempt===epoch)show('ऐच्छिक सूची अद्यावधिक भएन। '+(e?.code==='smss/elective-selection-incomplete'?e.message:neError(e)))}
 finally{if(attempt===epoch)lock(false)}
};
$('privateClassReview').onclick=async()=>{
 if(busy||actor?.role!=='school_admin'||!classMarkContext||!Number.isSafeInteger(classDraftRevision)||classDraftRevision<1)return;
 const selectedActor=actor,selectedSchool=schoolId,attempt=epoch,request=rosterRequest,expectedRevision=classDraftRevision;
 const scope={schoolId:selectedSchool,classId:classMarkContext.classId,subjectId:classMarkContext.subjectId,examId:classMarkContext.term};
 const check=()=>{if(attempt!==epoch||request!==rosterRequest||actor!==selectedActor||auth?.currentUser?.uid!==selectedActor.uid||
 schoolId!==selectedSchool||classDraftRevision!==expectedRevision||$('schoolClass').value!==scope.classId||$('subjectId').value!==scope.subjectId||$('term').value!==scope.examId)throw Error('School or class selection changed')};
 if(!window.confirm('सुरक्षित Draft Revision '+expectedRevision+' को निजी समीक्षा सुरक्षित गर्ने? सुरक्षित नभएका स्क्रिनका अङ्क समावेश हुँदैनन्। आधिकारिक नतिजा प्रकाशन हुँदैन।'))return;
 lock(true);const show=s=>{$('privateClassReviewStatus').textContent=s};
 show('सुरक्षित अभिलेख र विद्यार्थी सूची जाँच भइरहेको छ…');
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();const args={db,api,auth,actor:selectedActor,...scope,expectedRevision,assertCurrent:check};
  const saved=await savePrivateClassReview({...args,confirmed:true});check();
  if(saved.reviewReverified!==true)throw Error('Saved review requires reload and verification');
  const verified=await loadCurrentPrivateClassReview(args);check();
  show('Revision '+verified.revision+' — '+verified.rosterCount+' विद्यार्थीको निजी समीक्षा पुष्टि भयो। आधिकारिक नतिजा होइन।');
 }catch(e){if(attempt===epoch&&request===rosterRequest&&actor===selectedActor)show('निजी समीक्षा पुष्टि भएन। सुरक्षित Draft पुनः लोड गरी जाँच गर्नुहोस्। '+neError(e))}
 finally{if(attempt===epoch&&request===rosterRequest)lock(false)}
};
$('serverReviewMarks').onclick=async()=>{
 if(classMarkContext?.loadedContext?.electiveStudentIds)return;
 if(busy||actor?.role!=='school_admin'||!classMarkContext||classDraftRevision===null||classDraftRevision<1)return status('पहिले सम्पूर्ण कक्षाको मस्यौदा लोड गरी सुरक्षित गर्नुहोस्।');
 const selectedActor=actor,selectedSchool=schoolId,attempt=epoch,request=rosterRequest;
 const scope={schoolId:selectedSchool,classId:classMarkContext.classId,subjectId:classMarkContext.subjectId,examId:classMarkContext.term};
 const check=()=>{if(attempt!==epoch||request!==rosterRequest||actor!==selectedActor||auth?.currentUser?.uid!==selectedActor.uid||
  schoolId!==selectedSchool||$('schoolClass').value!==scope.classId||$('subjectId').value!==scope.subjectId||$('term').value!==scope.examId)
  throw Error('School or class selection changed')};
 const show=s=>{$('serverPublicationStatus').textContent=s};
 lock(true);$('serverReviewMarks').disabled=true;
 let committing=false;
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');
  check();
  const {runSavedClassPublication}=await import('./saved-class-publication-client.mjs');
  const result=await runSavedClassPublication({scope,getIdToken:()=>auth.currentUser.getIdToken(),fetchImpl:(...args)=>fetch(...args),assertCurrent:check,
   confirmStage:review=>active()&&window.confirm('Review completed for saved Draft: '+review.rosterCount+' students. Stage this saved revision? Unsaved screen changes are not included.'),
   confirmCommit:({review,publicationId,previousPublicationId})=>active()&&window.confirm('Commit '+review.rosterCount+' saved student marks? '+(previousPublicationId?'Replace the previously committed subject result.':'First publication.')+' This does not approve CDC Grade Sheets.'),
   onStage:stage=>show('Staged '+stage.rosterCount+' students. Not published.'),
   onCommit:()=>{committing=true}
  });
  check();
  show(result.committed?'Marks committed. CDC Grade Sheet approval is separate.':result.reviewOnly?'सुरक्षित मस्यौदाका '+result.rosterCount+' विद्यार्थीको समीक्षा भयो। सर्भरमा आधिकारिक प्रकाशन बन्द छ। कुनै अङ्क प्रकाशन भएको छैन।':'प्रकाशन रद्द भयो। यस कार्यबाट अन्तिम अङ्क प्रकाशन भएको छैन।');
 }catch(e){if(attempt===epoch&&request===rosterRequest)show((committing?'Final publication outcome not confirmed; reload official report before retrying. ':'Server review/stage blocked. ')+neError(e))}
 finally{if(attempt===epoch)lock(false)}
};
$('saveClassMarks').onclick=()=>status('अङ्क सुरक्षित गर्ने वा प्रकाशन गर्ने आधिकारिक सुविधा बन्द छ। कुनै अङ्क सुरक्षित भएको छैन।');

// Read-only V46 IEMIS component reference; no mark writes.
$('inspectIemisSchema').onclick=()=>{
 const tbody=$('iemisSchemaRows');tbody.replaceChildren();
 if(!actor||!auth?.currentUser||auth.currentUser.uid!==actor.uid||actor.schoolId!==schoolId){$('iemisSchemaStatus').textContent='Sign in to the verified school first.';return;}
 try{
  const classNo=Number($('schoolClass').value);
  const schema=iemisEntrySchema(classNo,$('iemisTerm').value,$('iemisSubject').value.trim());
  for(const component of schema){const tr=document.createElement('tr');for(const value of [component.label,component.readonly?'Calculated':component.max??'Based on count']){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}tbody.append(tr)}
  $('iemisSchemaStatus').textContent='IEMIS component reference only; Save/Publish disabled.';
 }catch(error){$('iemisSchemaStatus').textContent=neError(error)}
};


if(requestedSchool)queueMicrotask(()=>{if(active())$('connect').click()});

async function runEntrySettingsAudit(exportExcel=false){
 if(busy||actor?.role!=='school_admin')return;
 if(!$('term').value){$('auditEntrySettingsStatus').textContent=ASK_EXAM_FIRST;return}
 const member=actor,attempt=epoch,classId=$('schoolClass').value,examId=$('term').value;
 const check=()=>{if(attempt!==epoch||actor!==member||auth.currentUser?.uid!==member.uid||$('schoolClass').value!==classId||$('term').value!==examId)throw Error('Settings audit scope changed')};
 clearSettingsAudit();lock(true);$('auditEntrySettingsStatus').textContent='कक्षाका परीक्षा सेटिङ जाँच हुँदैछन्…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const result=await readEntrySettingsCoverage({db,api,auth,actor:member,schoolId:member.schoolId,classId,examId,assertCurrent:check});check();
  for(const r of result.rows){const tr=document.createElement('tr');for(const v of [r.subject,r.status,r.expected,r.configured]){const td=document.createElement('td');td.textContent=v||'—';tr.append(td)}$('auditEntrySettingsRows').append(tr)}
  if(exportExcel){const file=entrySettingsAuditWorkbook(result);check();const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
  $('auditEntrySettingsStatus').textContent=result.matched+' वैध सेटिङ; '+result.customValid+' विद्यालयले तोकेका फरक सेटिङ; '+result.reviewRequired+' समीक्षा आवश्यक। IEMIS सन्दर्भ मात्र हो। कुनै परिवर्तन गरिएको छैन।';
 }catch(e){try{check();$('auditEntrySettingsStatus').textContent='सेटिङ जाँच उपलब्ध भएन: '+neError(e)}catch{}}
 finally{if(attempt===epoch&&actor===member)lock(false)}
}
$('auditEntrySettings').onclick=()=>void runEntrySettingsAudit(false);
$('exportEntrySettingsAudit').onclick=()=>void runEntrySettingsAudit(true);

$('exportAllTermSettingsAudit').onclick=async()=>{
 if(busy||actor?.role!=='school_admin')return;
 const member=actor,attempt=epoch,classId=$('schoolClass').value,examId=$('term').value;
 const check=()=>{if(attempt!==epoch||actor!==member||auth.currentUser?.uid!==member.uid||$('schoolClass').value!==classId||$('term').value!==examId)throw Error('Settings audit scope changed')};
 clearSettingsAudit();lock(true);$('auditEntrySettingsStatus').textContent='चारवटै Term का सेटिङ जाँच हुँदैछन्…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const result=await readAllTermSettingsCoverage({db,api,auth,actor:member,schoolId:member.schoolId,classId,assertCurrent:check});check();
  const file=allTermSettingsAuditWorkbook(result),url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;
  try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  $('auditEntrySettingsStatus').textContent=result.matched+' वैध सेटिङ; '+result.customValid+' विद्यालयले तोकेका फरक सेटिङ; '+result.reviewRequired+' समीक्षा आवश्यक। चारवटै Term को Excel तयार भयो। वास्तविक IEMIS प्रमाणीकरण होइन।';
 }catch(e){try{check();$('auditEntrySettingsStatus').textContent='सेटिङ जाँच उपलब्ध भएन: '+neError(e)}catch{}}
 finally{if(attempt===epoch&&actor===member)lock(false)}
};

const dispose=()=>{if(disposed)return;disposed=true;disposeStandaloneGrid?.();disposeStandaloneGrid=null;epoch++;optionRequest++;rosterRequest++;actor=null;schoolId=null;classMarkRoster=[];classMarkContext=null;classMarkSettings=null;reviewPackage=null;legacyClassPreview=null;unsubscribe?.();};
dispose.hasPendingChanges=hasLocalMarkEdits;
dispose.hasPendingOperation=()=>!!classMarkContext&&busy;
return dispose;
}
if(location.pathname.endsWith('/marks-entry.html')&&!redirectBareAcademicPage())mountMarksEntry();
