import {isLedgerClass,isUpperClass} from './class-scope.mjs';
import {WALL_LANGUAGES} from './wall-statement.mjs';
import {v46LedgerHeadingHtml,V46_LEDGER_HEADING_CSS,simplifyLedgerTable} from './v46-ledger-layout.mjs';
import {reportSubjectNames} from './registered-subject-picker.mjs?build=b40b7096fb1c5d27e1d84d801f28a94f0eac4357';
import {installReportScreenStyle} from './report-screen-presentation.mjs?v=2';
import {ledgerPrintHtml,singleSheetA4,classSheetsHtml,withSchoolLogo,wallResultRows,wallResultHtml} from './report-print.mjs';
import {openPrintable} from './print-preview.mjs';
import {brandingMain} from './school-branding.mjs';
import {redirectBareAcademicPage} from './academic-workspace-route.mjs';
import {assertSameIemisTransferSnapshot,savedReportDirectIemisGrid} from './iemis-transfer-workbook.mjs';
import {combineTerminalGradeSheets,renderGradeSheetLayoutSample} from './iemis-grade-sheet-print-preview.mjs';
import {gradeSheetJpegSupported,renderGradeSheetJpeg} from './grade-sheet-jpeg.mjs?v=2';
import {neError} from './nepali-feedback.mjs';
import {renderNebBlankGrade11Design} from './neb-grade-sheet-review.mjs';
import {NEB_REGISTRATION_HEADER,NEB_CREDIT_HEADER} from './neb-credit-registration-review.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {listScopedReportExams} from './scoped-legacy-report-exam.mjs';
import {loadVerifiedLegacyGradeReport} from './verified-legacy-grade-report.mjs';
import {loadSparkCommittedReport} from './spark-committed-report.mjs?build=b40b7096fb1c5d27e1d84d801f28a94f0eac4357';
import {loadSparkDraftReport} from './spark-draft-report.mjs?build=b40b7096fb1c5d27e1d84d801f28a94f0eac4357';
import {loadSparkReviewedSaveReport} from './spark-reviewed-save-report.mjs?build=b40b7096fb1c5d27e1d84d801f28a94f0eac4357';
import {finalSheet,finalStudents} from './published-grade-sheet.mjs?v=2';
import {reviewedSaveReportAvailable} from './spark-reviewed-save-source.mjs?build=b40b7096fb1c5d27e1d84d801f28a94f0eac4357';
import {loadCommittedReportPreview} from './committed-report-client.mjs';
import {legacyGradePreviewExcel} from './legacy-grade-report-preview.mjs';
export function mountGradeReport({root=document,connection=null,requestedSchool=new URL(location.href).searchParams.get('schoolId'),expectedRole=null,mode=document.documentElement.dataset.report,isCurrent=()=>true,initialFilters=null,wall=location.hash==='#wall'}={}){
let disposed=false,unsubscribe=null,connecting=false;
const removeReportScreenStyle=installReportScreenStyle(root);
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id),compact=!!$('reportAdvanced'),status=s=>{if(active())$('message').textContent=compact&&s==='विद्यालय प्रमाणित भयो।'?'':s};
const reportMode=['number','entry'].includes(mode)?mode:'grade';
const simpleSheet=compact&&mode==='sheet'&&!!$('reportCurrentSource');
const SCHOOL_SELECTION_KEY='smss-v47-dashboard-school';
// A same-tab school hint only; it never grants permission without fresh verification.
function dashboardSchoolHint(){try{const id=sessionStorage.getItem(SCHOOL_SELECTION_KEY);return id?validateSchoolId(id):null}catch{return null}}
const initialSchool=requestedSchool??dashboardSchoolHint();
let automaticSource=true,reviewedSchool=null;
let auth,authSdk,api,db,actor=null,schoolId=null,sessionSeq=0,reviewSeq=0,sheetSeq=0,loading=false,busy=false,report=null,configuredTable=null,configuredPage=0;
const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null};
const pairSelect=$('terminalSecondStudent');
const jpegButton=mode==='sheet'?$('printSheet').ownerDocument.createElement('button'):null;
if(jpegButton){jpegButton.id='saveSheetJpeg';jpegButton.type='button';jpegButton.textContent='Save JPG (HD)';jpegButton.disabled=true;$('printSheet').after(jpegButton);}
if(simpleSheet){$('previewSheet').textContent='View Grade Sheet';const pairLabel=pairSelect?.closest('label');if(pairLabel?.firstChild?.nodeType===3)pairLabel.firstChild.textContent='Print Layout — second student (optional)';}
for(const klass of ['11','12'])if(!Array.from($('schoolClass').options).some(o=>o.value===klass))$('schoolClass').append(new Option('Class '+klass,klass));
// A report-tab filter is only a display preference; never inherit a source, result or authorization.
if(/^(?:[1-9]|1[012])$/.test(initialFilters?.classId??'')&&Array.from($('schoolClass').options).some(o=>o.value===initialFilters.classId))$('schoolClass').value=initialFilters.classId;
if(['1st','2nd','3rd','final'].includes(initialFilters?.term)&&Array.from($('term').options).some(o=>o.value===initialFilters.term))$('term').value=initialFilters.term;
 const reviewedOption=new Option(simpleSheet?'Saved Marks':'Saved Marks — Free Plan (Internal Preview)','sparkReviewedSave');reviewedOption.disabled=true;reviewedOption.hidden=true;$('reportSource').append(reviewedOption);
 const reviewedAvailable=()=>reviewedSaveReportAvailable({school:reviewedSchool,actor,classId:$('schoolClass').value,term:$('term').value});
// Classes 11/12 use the same saved marks and the same ledgers as the other classes.
const isUpperSecondary=()=>false;
function refreshNebSource(){const select=$('reportSource'),o=select.querySelector('option[value="nebPrivateDraft"]');if(o)o.disabled=actor?.role!=='school_admin'||!isUpperSecondary()||!['1st','2nd','3rd','final'].includes($('term').value);
 if(o){for(const option of select.options)option.hidden=isUpperSecondary()?option!==o:option===o;$('historicalReference').hidden=isUpperSecondary();}
  reviewedOption.disabled=!reviewedAvailable();reviewedOption.hidden=reviewedOption.disabled;
}
function nebSourceAllowed(source){return isUpperSecondary()?source==='nebPrivateDraft'&&actor?.role==='school_admin'&&['1st','2nd','3rd','final'].includes($('term').value):source!=='nebPrivateDraft';}
// Separate public blank-design frame; never attach real results or print actions.
if($('sampleFrame')){
 const frame=$('sampleFrame'),close=$('sampleClose');
 const showSample=term=>{frame.srcdoc=renderGradeSheetLayoutSample(term).html;frame.hidden=false;close.hidden=false;};
 $('sampleTerminal').onclick=()=>showSample('1st');
 $('sampleFinal').onclick=()=>showSample('final');
 const nebSample=document.createElement('button');nebSample.type='button';nebSample.id='sampleNebGrade11';nebSample.textContent='NEB Grade XI (Blank Reference)';$('sampleFinal').after(nebSample);nebSample.onclick=()=>{frame.srcdoc=renderNebBlankGrade11Design().html;frame.hidden=false;close.hidden=false;};
 close.onclick=()=>{frame.hidden=true;frame.removeAttribute('srcdoc');close.hidden=true;};
}
function resetPair(){if(pairSelect){pairSelect.replaceChildren(new Option('Single Grade Sheet',''));pairSelect.disabled=true;$('terminalPairArea').hidden=true}}
function selectedPair(){return pairSelect?.value||''}
function sheetKey(){return JSON.stringify([$('student').value,selectedPair()])}
// Once the Admin has published this class and term, the school's own print is the final sheet too.
let finalPrint=new Set();
function selectedSheet(){
 const ids=selectedPair()?[$('student').value,selectedPair()]:[$('student').value];
 const draft=()=>ids.length>1?combineTerminalGradeSheets(id=>report.printFor(id),ids,$('term').value):report.printFor(ids[0]);
 const sheet=ids.every(id=>finalPrint.has(id))?finalSheet(report,ids,draft):draft();
 // Private NEB reviews keep their own layout; every other sheet carries the school logo and prints on A4.
 return sheet.ready&&!report.nebPrivateGradePreview?{...sheet,html:singleSheetA4(document,withSchoolLogo(sheet.html,schoolLogo))}:sheet;
}
// The logo saved in School Profile, read once per login. Without one the sheets print as before.
let schoolLogo='',logoSchool=null;
async function loadSchoolLogo(member,check){
 if(logoSchool===member.schoolId)return;
 const logo=await readDocument('schools/'+member.schoolId+'/login_branding/main').then(d=>brandingMain(member.schoolId,d)?.logo??'').catch(()=>'');
 check();schoolLogo=logo;logoSchool=member.schoolId;
}
const extraButton=(id,label,after,run)=>{const b=after.ownerDocument.createElement('button');b.type='button';b.id=id;b.textContent=label;b.disabled=true;b.onclick=run;after.after(b);return b};
// The whole class in one print: every student, one or two on each A4 page.
let sheetLayout=null,classPrint=null;
if(mode==='sheet'){
 classPrint=extraButton('printClassSheets','पूरै कक्षा Print',jpegButton,()=>printClassSheets());
 const label=classPrint.ownerDocument.createElement('label');label.textContent='कक्षा Print गर्दा';
 sheetLayout=label.ownerDocument.createElement('select');sheetLayout.id='sheetLayout';label.append(sheetLayout);classPrint.before(label);
}
function refreshSheetLayout(){
 if(!sheetLayout)return;
 const chosen=sheetLayout.value,terminal=$('term').value!=='final';
 sheetLayout.replaceChildren(new Option('एउटा A4 मा १ जना','1'),...(terminal?[new Option('एउटा A4 मा २ जना','2')]:[]));
 if(terminal&&chosen==='2')sheetLayout.value='2';
}
async function printClassSheets(){
 if(!report||classPrint.disabled||report.nebPrivateGradePreview===true||report.individualOnly&&!simpleSheet)return;
 const snapshot=report,seq=sessionSeq,review=reviewSeq,member=actor,klass=$('schoolClass').value,term=$('term').value,perPage=Number(sheetLayout.value)||1;
 classPrint.disabled=true;$('sheetStatus').textContent='पूरै कक्षाको Grade Sheet तयार हुँदैछ…';
 try{
  await verifyAgain(member,seq,review,klass,term);if(report!==snapshot)throw Error('Report changed');
  const ready=[],left=[];
  for(const st of snapshot.students){
   const draft=()=>snapshot.printFor(st.id),sheet=finalPrint.has(st.id)?finalSheet(snapshot,[st.id],draft):draft();
   if(sheet.ready)ready.push(withSchoolLogo(sheet.html,schoolLogo));else left.push(String(st.nameEnglish??st.name??st.id));
  }
  if(!ready.length)throw Error('No Grade Sheet is ready for this class');
  openPrintable(classSheetsHtml(document,ready,{perPage}),'Grade Sheet — कक्षा '+klass);
  $('sheetStatus').textContent=ready.length+' जनाको Grade Sheet Print का लागि तयार छ।'+(left.length?' तयार नभएका: '+left.join(', '):'');
 }catch(e){if(active()&&report===snapshot)$('sheetStatus').textContent='पूरै कक्षा Print रोकियो: '+neError(e)}
 finally{if(active()&&report===snapshot)classPrint.disabled=$('printSheet').disabled}
}
// Print of the ledger on the screen, fitted to A4.
const ledgerPrint=mode==='sheet'?null:extraButton('printLedger','Print / PDF (A4)',$('exportExcel'),async()=>{
 if(!report||ledgerPrint.disabled)return;
 const snapshot=report,seq=sessionSeq,review=reviewSeq,member=actor,klass=$('schoolClass').value,term=$('term').value;
 ledgerPrint.disabled=true;
 try{
  await verifyAgain(member,seq,review,klass,term);if(report!==snapshot)throw Error('Report changed');
  const table=configuredTable?configuredTableElement(0,configuredTable.rows.length):$('gradeOutput').querySelector('table');
  const heading=v46LedgerHeadingHtml({school:{...snapshot.school,logoDataUrl:schoolLogo||snapshot.school?.logoDataUrl},classNo:snapshot.classNo??klass,term:snapshot.term??term,mode:reportMode});
  openPrintable(ledgerPrintHtml(document,{table,heading,headingCss:V46_LEDGER_HEADING_CSS,schoolCode:member.schoolId,title:({grade:'Grade Ledger',number:'Mark Ledger',entry:'Mark Entry Ledger'})[reportMode]+' — Class '+klass}),'Ledger — कक्षा '+klass);
 }catch(e){if(active()&&report===snapshot)status('Ledger Print रोकियो: '+neError(e))}
 finally{if(active()&&report===snapshot)ledgerPrint.disabled=false}
});
// Result with names and GPA for the wall: the class on the screen's Class box, or every class of the term.
let wallBox=null;
if(wall&&compact&&mode!=='sheet'&&reportMode==='grade'){
 const doc=$('ledgerArea').ownerDocument;wallBox=doc.createElement('section');wallBox.id='wallResult';
 const title=doc.createElement('h2'),note=doc.createElement('p');title.textContent='Wall Result — भित्तामा टाँस्ने नतिजा';
 note.id='wallStatus';note.setAttribute('role','status');note.textContent='विद्यार्थीको नाम र GPA, A4 पानामा। माथि Class र Term छान्नुहोस्।';
 wallBox.append(title,note);$('ledgerArea').before(wallBox);
 const all=extraButton('wallAll','सबै कक्षा Print',note,()=>printWallResult(true)),one=extraButton('wallClass','यो कक्षा Print',note,()=>printWallResult(false));all.disabled=one.disabled=false;
 const row=doc.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:8px';row.append(one,all);
 const language=doc.createElement('select'),label=doc.createElement('label');language.id='wallLanguage';label.textContent='व्यहोराको भाषा ';label.append(language);
 for(const [value,text] of WALL_LANGUAGES)language.append(new Option(text,value));
 try{const kept=localStorage.getItem('smssWallLanguage');if(WALL_LANGUAGES.some(([v])=>v===kept))language.value=kept}catch{}
 language.addEventListener('change',()=>{try{localStorage.setItem('smssWallLanguage',language.value)}catch{}});
 note.after(label,row);
}
async function printWallResult(everyClass){
 if(!actor||busy||loading||!wallBox)return;
 const say=t=>{$('wallStatus').textContent=t},member=actor,seq=sessionSeq,term=$('term').value,start=$('schoolClass').value,buttons=[$('wallClass'),$('wallAll')];
 if(!everyClass&&!isLedgerClass(start)){say('यो नतिजा कक्षा १ देखि १२ सम्मको बन्छ।');return}
 const wanted=everyClass?Array.from({length:12},(_,i)=>String(i+1)):[start],classes=[],left=new Map();
 // Classes left out, together with their reason.
 const skipped=()=>[...left].map(([why,list])=>'कक्षा '+list.join(', ')+' — '+why).join('; ');
 const same=()=>active()&&seq===sessionSeq&&actor===member&&$('term').value===term;
 for(const b of buttons)b.disabled=true;
 try{
  for(const klass of wanted){
   say('कक्षा '+klass+' को नतिजा तयार हुँदैछ…');
   if(report?.classNo!==klass||report?.term!==term||$('schoolClass').value!==klass){
    if(everyClass){$('schoolClass').value=klass;$('schoolClass').onchange()}
    // The same verified load as "View Ledger": same source, same checks, same refusals.
    await $('load').onclick();
   }
   if(!same()||$('schoolClass').value!==klass)throw Error('School Login, class or term changed during review');
   const rows=report?.summary?.rows?wallResultRows(report):[];
   if(!rows.length&&everyClass&&isUpperClass(klass))continue;// a school without Class 11/12
   if(!rows.some(r=>r.complete)){const why=rows.length?'अङ्क अपूरो':($('progress').textContent.replace(/^रिपोर्ट खुलेन: /,'').replace(/।\s*$/,'')||'नतिजा खुलेन').slice(0,120);left.set(why,[...(left.get(why)??[]),klass]);continue}
   classes.push({school:report.school,classNo:klass,term,rows});
  }
  if(!classes.length){say('Print गर्न मिल्ने नतिजा भेटिएन: '+skipped()+'।');return}
  const waiting=classes.map(c=>[c.classNo,c.rows.filter(r=>r.gpa==='Pending').length]).filter(([,n])=>n);
  openPrintable(wallResultHtml(document,classes,{logo:schoolLogo,language:$('wallLanguage').value}),'नतिजा');
  say(classes.length+' कक्षाको नतिजा तयार छ।'+(left.size?' समावेश नभएका: '+skipped()+'।':'')+(waiting.length?' अङ्क अपूरो (Pending) देखिएका: '+waiting.map(([c,n])=>'कक्षा '+c+' मा '+n+' जना').join(', ')+'।':''));
 }catch(e){if(active())say('नतिजा Print रोकियो: '+neError(e))}
 finally{
  if(active()){for(const b of buttons)b.disabled=false;
   if(everyClass&&same()&&$('schoolClass').value!==start){$('schoolClass').value=start;$('schoolClass').onchange()}}
 }
}
function clearReview(){
 finalPrint=new Set();if($('sheetPublished'))$('sheetPublished').textContent='';
 $('nebCreditReview')?.remove();$('nebPrivatePrint')?.remove();
 if($('partialHistoryArea')){$('partialHistoryArea').hidden=true;$('partialHistoryTable').replaceChildren()}
 if($('exportIemisTransfer')){$('exportIemisTransfer').disabled=true;$('exportIemisTransfer').hidden=true;$('iemisTransferHint').hidden=true}
 resetPair();configuredTable=null;configuredPage=0;if($('configuredPaging'))$('configuredPaging').hidden=true;
 reviewSeq++;sheetSeq++;report=null;$('cancel').disabled=true;$('ledgerArea').hidden=true;$('sheetArea').hidden=true;
 $('student').replaceChildren();$('student').disabled=true;$('gradeOutput').replaceChildren();$('v46LedgerHeading')?.remove();
 $('previewSheet').disabled=true;$('printSheet').disabled=true;$('exportExcel').disabled=true;if(jpegButton)jpegButton.disabled=true;if(ledgerPrint)ledgerPrint.disabled=true;if(classPrint)classPrint.disabled=true;
 $('sheetFrame').onload=null;delete $('sheetFrame').dataset.loadedStudent;delete $('sheetFrame').dataset.loadedSelection;$('sheetFrame').removeAttribute('srcdoc');$('sheetStatus').textContent='';
 $('progress').textContent=compact?'':'सम्पूर्ण कक्षाको पूर्वावलोकन लोड भएको छैन।';
 if(compact){$('message').textContent='';$('reportErrorDetail').textContent='';$('reportErrorDetail').hidden=true;}
}
// Default to school-configured V47 records, never silently fall back to
// historical V46 component maxima. Primary grades retain count × 4 mapping.
function settingsReportSource(){
  if(reviewedAvailable())return 'sparkReviewedSave';
 const admin=actor?.role==='school_admin',configuredClass=isLedgerClass($('schoolClass').value);
 return reportMode==='grade'?(configuredClass?(admin?'configuredGradeDraft':'configuredGradeCommitted'):(admin?'draft':'sparkCommitted')):(admin?'configuredDraft':'configuredCommitted');
}
function selectSettingsReportSource(){
 const source=settingsReportSource();
 refreshNebSource();
 const select=$('reportSource'),neb=select.querySelector('option[value="nebPrivateDraft"]'),option=select.querySelector('option[value="'+source+'"]');
 if(isUpperSecondary()){select.value=neb&&!neb.disabled?'nebPrivateDraft':'';}
 else{if(!option||option.disabled)throw Error('Settings-based report source unavailable');select.value=source;}
 if($('individualReview')){$('individualReview').checked=false;$('individualReview').disabled=true}

}
function resetExamSelection(){ $('legacyExam').replaceChildren(new Option('Automatic (Term only)','')); $('legacyExam').disabled=true; $('legacyExamArea').hidden=$('reportSource').value!=='legacy'; }
function clearSession(){automaticSource=true;reviewedSchool=null;sessionSeq++;clearReview();$('reportSource').value='legacy';resetExamSelection();$('reportSource').querySelector('option[value="draft"]').disabled=true;$('reportSource').querySelector('option[value="reviewedDraft"]').disabled=true;if($('reportSource').querySelector('option[value="configuredDraft"]'))$('reportSource').querySelector('option[value="configuredDraft"]').disabled=true;if($('reportSource').querySelector('option[value="configuredGradeDraft"]'))$('reportSource').querySelector('option[value="configuredGradeDraft"]').disabled=true;actor=null;schoolId=null;refreshNebSource();$('reportArea').hidden=true;$('logout').disabled=true}
function assertCurrent(seq,review,member,klass,term){
 if(!active()||seq!==sessionSeq||review!==reviewSeq||actor!==member||schoolId!==member.schoolId||
  auth?.currentUser?.uid!==member.uid||$('schoolClass').value!==klass||$('term').value!==term)
  throw Error('School Login, class or term changed during review');
}
async function verifyAgain(member,seq,review,klass,term){
 assertCurrent(seq,review,member,klass,term);
 if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired after inactivity');
 const session=await verifySchoolSession({schoolId:member.schoolId,uid:member.uid,readDocument});
 assertCurrent(seq,review,member,klass,term);
 if(session.role!==member.role)throw Error('School membership changed');
}
$('connect').onclick=async()=>{
 if(!active()||auth||connecting)return;connecting=true;
 try{
  const connected=connection??await connectSchoolFirebase();if(!active())return;
  ({auth,authSdk,db,api}=connected);
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clearSession();status('Login परिवर्तन भयो। पुनः प्रमाणित गर्नुहोस्।')}});
  $('connect').disabled=true;$('login').disabled=false;
  if(initialSchool)try{$('schoolId').value=validateSchoolId(initialSchool)}catch(e){status('विद्यालय छनोट अमान्य: '+neError(e));return}
  // Restore only the dashboard-selected school in the same authenticated tab.
  // Explicit links to another school require deliberate verification.
  if(auth.currentUser&&initialSchool&&(connection?initialSchool===requestedSchool:initialSchool===dashboardSchoolHint())){
   await verifyReportLogin({restore:true});return;
  }
  status('जडान भयो। School Login प्रमाणित गर्नुहोस्।');
 }catch(e){status('जडान असफल: '+neError(e))}finally{connecting=false}
};
async function verifyReportLogin({restore=false}={}){
 if(!active()||busy||loading||!auth)return;
 clearSession();const seq=sessionSeq;busy=true;$('login').disabled=true;
 try{
  const sid=validateSchoolId($('schoolId').value.trim());
  const fresh=!auth.currentUser;
  if(connection&&(fresh||sid!==requestedSchool))throw Error('Dashboard school session changed');
  if(restore&&(fresh||sid!==(connection?requestedSchool:dashboardSchoolHint())))throw Error('School session changed');
  if(!fresh&&!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired after inactivity');
  const credential=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';const uid=credential.user.uid;
  const session=await verifySchoolSession({schoolId:sid,uid,readDocument});
  const school=await readDocument('schools/'+sid);
  if(!active()||seq!==sessionSeq||auth.currentUser?.uid!==uid||(expectedRole&&session.role!==expectedRole)||!school||school.id!==sid||school.active!==true)throw Error('School sign-in changed');
  actor={uid,schoolId:sid,role:session.role,active:true};schoolId=sid;reviewedSchool=school;
  $('reportSource').querySelector('option[value="draft"]').disabled=session.role!=='school_admin';$('reportSource').querySelector('option[value="reviewedDraft"]').disabled=session.role!=='school_admin';if($('reportSource').querySelector('option[value="configuredDraft"]'))$('reportSource').querySelector('option[value="configuredDraft"]').disabled=session.role!=='school_admin';
  if($('reportSource').querySelector('option[value="configuredGradeDraft"]'))$('reportSource').querySelector('option[value="configuredGradeDraft"]').disabled=session.role!=='school_admin';
  selectSettingsReportSource();resetExamSelection();if($('partialHistorical')){$('partialHistorical').checked=false;$('partialHistorical').disabled=true}
  if(fresh)startVerifiedSchoolActivity();{const activityMember=actor;bindVerifiedModuleActivity(activityMember,()=>active()&&actor===activityMember&&auth?.currentUser?.uid===activityMember.uid);}
  $('verifiedLabel').textContent=String(school.name??sid)+' · '+sid+' · '+session.role;
  $('reportArea').hidden=false;$('logout').disabled=false;reportSelectionHelp();status('विद्यालय प्रमाणित भयो।');
 }catch(e){if(seq===sessionSeq){clearSession();if(!restore&&!connection)try{await authSdk.signOut(auth)}catch{}status('Login असफल: '+neError(e))}}
 finally{busy=false;$('login').disabled=!auth}
}
$('login').onclick=()=>verifyReportLogin();
$('logout').onclick=async()=>{if(!active()||connection)return;clearSession();try{if(auth)await authSdk.signOut(auth);status('Logout सफल भयो।')}catch(e){status('Logout असफल: '+neError(e))}};
function reportSelectionHelp(){
 const source=$('reportSource').value;
 if(simpleSheet){
  const previous=source==='legacy';
  $('reportCurrentSource').setAttribute('aria-pressed',String(!previous));$('historicalReference').setAttribute('aria-pressed',String(previous));
  $('sheetPreviousOptions').hidden=!previous||isUpperSecondary();
  if(!previous)$('sheetPreviousOptions').open=false;
  $('sheetSourceNotice').textContent=source==='legacy'?'पुराना सुरक्षित अङ्क':isUpperSecondary()?'NEB Term अभिलेख':'सम्बन्धित Class र Term का सुरक्षित अङ्क';
 }
 if(isUpperSecondary()&&!nebSourceAllowed(source)){$('progress').textContent='कक्षा ११/१२ का लागि NEB समीक्षा मात्र। हाल समर्थित Term र School Admin आवश्यक छन्; IEMIS वा V46 Historical स्रोत प्रयोग हुँदैन।';return;}
 if(compact){$('progress').textContent='';return;}
 const hint=source==='sparkReviewedSave'?'विद्यालयभित्र समीक्षा गरी सुरक्षित अङ्क मात्र। आधिकारिक प्रकाशन होइन।':source==='nebPrivateDraft'?'NEB निजी Term समीक्षा मात्र। दर्ता प्रमाणित वा GPA होइन।':source==='legacy'?'पहिले राखिएको अङ्क मात्र।':source==='draft'||source==='reviewedDraft'||source==='configuredDraft'||source==='configuredGradeDraft'?'Save गरेको अङ्क मात्र।':'प्रकाशित अङ्क मात्र।';
 $('progress').textContent=hint+' कक्षा '+$('schoolClass').value+' / '+$('term').value+' — Load Complete Class Preview थिच्नुहोस्।';
}
const resetReportFilters=()=>{clearReview();refreshNebSource();if(actor&&(isUpperSecondary()&&!nebSourceAllowed($('reportSource').value)||!isUpperSecondary()&&(['','nebPrivateDraft'].includes($('reportSource').value)||$('reportSource').value==='sparkReviewedSave'&&!reviewedAvailable())))selectSettingsReportSource();resetExamSelection();if(actor)reportSelectionHelp()};
if($('individualReview'))$('individualReview').onchange=clearReview;
if($('partialHistorical')){$('partialHistorical').onchange=clearReview;$('reportSource').addEventListener('change',()=>{$('partialHistorical').checked=false;$('partialHistorical').disabled=$('reportSource').value!=='legacy';});}
$('schoolClass').onchange=()=>{if(actor&&(compact&&automaticSource||$('reportSource').value!=='legacy'||isUpperSecondary()))selectSettingsReportSource();resetReportFilters()};$('term').onchange=()=>{refreshNebSource();if(actor&&(compact&&automaticSource||isUpperSecondary()))selectSettingsReportSource();resetReportFilters()};$('reportSource').onchange=()=>{automaticSource=false;resetReportFilters()};
if($('individualReview'))$('reportSource').addEventListener('change',()=>{$('individualReview').checked=false;$('individualReview').disabled=$('reportSource').value!=='legacy';});
$('legacyExam').onchange=clearReview;
if(simpleSheet)$('reportCurrentSource').onclick=()=>{
 if(!actor||busy||loading)return;
 automaticSource=true;if($('individualReview'))$('individualReview').checked=false;
 selectSettingsReportSource();resetReportFilters();void $('load').onclick();
};

$('historicalReference').onclick=()=>{
 if(!actor||busy||loading)return;
 if(isUpperSecondary()){status('कक्षा ११/१२ मा NEB स्रोत मात्र प्रयोग गर्नुहोस्।');return;}
 $('reportSource').value='legacy';
 $('reportSource').dispatchEvent(new Event('change'));
 // Grade Sheet historical action is an individual sheet, not a full-class
 // ledger. Enable the read-only per-student path so partial marks can render.
 if(simpleSheet&&$('individualReview'))$('individualReview').checked=true;
 status('छानिएको कक्षा र Term का पहिले राखिएको अङ्क खुल्दैछ…');
 void $('load').onclick();
};
$('loadLegacyExams').onclick=async()=>{
 if(!actor||busy||loading||isUpperSecondary()||$('reportSource').value!=='legacy')return;
 clearReview();resetExamSelection();const seq=sessionSeq,review=reviewSeq,member=actor,klass=$('schoolClass').value,term=$('term').value;
 const check=()=>{assertCurrent(seq,review,member,klass,term);if($('reportSource').value!=='legacy')throw Error('Report source changed')};
 $('loadLegacyExams').disabled=true;
 try{
  await verifyAgain(member,seq,review,klass,term);
  const rows=await listScopedReportExams({db,api,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check});check();
  for(const r of rows)$('legacyExam').append(new Option(r.label+' · '+r.id,r.id));
  $('legacyExam').append(new Option('Canonical term record',term));
  $('legacyExam').disabled=false;
  status(rows.length+' परीक्षा भेटिए। आवश्यक परे परीक्षा छान्नुहोस्।');
 }catch(e){if(seq===sessionSeq&&review===reviewSeq)status('परीक्षा सूची खोल्न सकिएन: '+neError(e))}
 finally{$('loadLegacyExams').disabled=false}
};
$('cancel').onclick=()=>{clearReview();status('हेर्न मात्र मिल्ने समीक्षा रद्द भयो। कुनै अङ्क परिवर्तन गरिएको छैन।')};
function showSheet(){
 const seq=++sheetSeq,frame=$('sheetFrame'),studentId=$('student').value,selection=sheetKey();
 if(simpleSheet){const scroll=$('gradeSheetPaperScroll');scroll.dataset.paper=selectedPair()?'pair':$('term').value==='final'?'final':'terminal';scroll.scrollLeft=0;frame.style.height='';}
 frame.onload=null;delete frame.dataset.loadedStudent;delete frame.dataset.loadedSelection;$('printSheet').disabled=true;if(jpegButton)jpegButton.disabled=true;if(classPrint)classPrint.disabled=true;if($('nebPrivatePrint'))$('nebPrivatePrint').disabled=true;
 if(!report){frame.removeAttribute('srcdoc');return}
 try{
  const doc=selectedSheet();
  if(!doc.ready){frame.removeAttribute('srcdoc');$('sheetStatus').textContent=doc.reason;return}
  $('sheetStatus').textContent='Grade Sheet खुल्दैछ…';
  frame.onload=()=>{
   if(sheetSeq!==seq||!report||sheetKey()!==selection)return;
   frame.dataset.loadedStudent=studentId;frame.dataset.loadedSelection=selection;
   if(simpleSheet)fitGradeSheetToScreen(frame);
   $('printSheet').disabled=(report.individualOnly===true&&!simpleSheet)||report.nebPrivateGradePreview===true;
   if(jpegButton)jpegButton.disabled=$('printSheet').disabled||!gradeSheetJpegSupported(frame.contentDocument,!!selectedPair());
   if(classPrint){classPrint.disabled=$('printSheet').disabled;refreshSheetLayout()}
   if($('nebPrivatePrint'))$('nebPrivatePrint').disabled=!(report.nebPrivateGradePreview===true&&doc.privatePrintAllowed===true&&!selectedPair());
   $('sheetStatus').textContent=simpleSheet?'':'पूर्वावलोकन मात्र — आधिकारिक प्रयोगका लागि मान्य छैन।';
  };
  frame.srcdoc=doc.html;
 }catch(e){frame.removeAttribute('srcdoc');$('sheetStatus').textContent=neError(e)}
}
// The heading V46 shows above its IEMIS ledgers (school, address, exam and year, ledger, grade).
function showV46LedgerHeading(data){
 const out=$('gradeOutput');if(!out||!data?.school)return;
 let h=$('v46LedgerHeading');if(!h){h=document.createElement('div');h.id='v46LedgerHeading';out.before(h)}
 h.innerHTML='<style>'+V46_LEDGER_HEADING_CSS+'</style>'+v46LedgerHeadingHtml({school:data.school,classNo:data.classNo??$('schoolClass').value,term:data.term??$('term').value,mode:reportMode});
}
function renderConfiguredPage(){
 if(!configuredTable||!report?.configuredMarksPreview)return;
 const size=200,total=configuredTable.rows.length,start=configuredPage*size;
 $('gradeOutput').replaceChildren(configuredTableElement(start,size));
 $('configuredPaging').hidden=false;$('configuredPageLabel').textContent=(start+1)+'–'+Math.min(start+size,total)+' / '+total;
 $('configuredPrevious').disabled=configuredPage===0;$('configuredNext').disabled=start+size>=total;
}
function configuredTableElement(start,size){
 const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody');
 const groupHeader=document.createElement('tr');
 if(configuredTable.groups[0].label===''){
  // V46 IEMIS ledger heading: identity columns and one-column subjects span both header rows.
  const sub=[];let column=configuredTable.groups[0].span;
  for(const group of configuredTable.groups.slice(1)){const labels=configuredTable.headers.slice(column,column+group.span).map(l=>l.slice(group.label.length+3));column+=group.span;sub.push(labels)}
  const two=sub.some(labels=>labels.some(Boolean));
  for(const label of configuredTable.headers.slice(0,configuredTable.groups[0].span)){const th=document.createElement('th');th.scope='col';th.textContent=label;if(two)th.rowSpan=2;groupHeader.append(th)}
  const header=document.createElement('tr');
  configuredTable.groups.slice(1).forEach((group,i)=>{const th=document.createElement('th');th.textContent=group.label;
   if(sub[i].some(Boolean)){th.colSpan=group.span;th.scope='colgroup';for(const label of sub[i]){const cell=document.createElement('th');cell.scope='col';cell.textContent=label;header.append(cell)}}
   else{th.scope='col';if(two)th.rowSpan=2}
   groupHeader.append(th)});
  head.append(groupHeader);if(two)head.append(header);
 }else{
 for(const group of configuredTable.groups){const th=document.createElement('th');th.colSpan=group.span;th.scope='colgroup';th.textContent=group.label;groupHeader.append(th)}
 head.append(groupHeader);
 const header=document.createElement('tr');let column=0;
 for(const group of configuredTable.groups)for(let i=0;i<group.span;i++){
  const th=document.createElement('th');th.scope='col';const label=configuredTable.headers[column++];
  th.textContent=column<=configuredTable.groups[0].span?label:label.slice(group.label.length+3);header.append(th);
 }
 head.append(header);
 }
 for(const row of configuredTable.rows.slice(start,start+size)){const tr=document.createElement('tr');for(const v of row){const td=document.createElement('td');td.textContent=String(v);tr.append(td)}body.append(tr)}
 table.append(head,body);return table;
}
if($('configuredPaging')){
 $('configuredPrevious').onclick=()=>{if(configuredPage>0){configuredPage--;renderConfiguredPage()}};
 $('configuredNext').onclick=()=>{if(configuredTable&&(configuredPage+1)*200<configuredTable.rows.length){configuredPage++;renderConfiguredPage()}};
}
// Native daily Admin reports select already-migrated records only when there is no saved current draft at all.
// Never fall back after a permission, integrity, partial-draft or grade-validation error.
async function hasSavedClassDraft({member,klass,term,check}){
 const q=api.query(api.collection(db,'schools',member.schoolId,'class_mark_drafts'),api.where('classId','==',klass),api.where('examId','==',term),api.limit(1));
 const snap=await api.getDocsFromServer(q);check();
 if(!Array.isArray(snap?.docs)||snap.docs.length>1)throw Error('Draft inventory could not be verified');
 for(const doc of snap.docs){const row=doc.data();if(row?.schoolId!==member.schoolId||row.classId!==klass||row.examId!==term)throw Error('Draft inventory scope mismatch');}
 return snap.docs.length>0;
}
$('load').onclick=async()=>{
 if(loading||busy||!actor)return;
 if(compact&&automaticSource&&!reviewedAvailable()&&actor.role==='school_admin'&&/^(?:[1-9]|10)$/.test($('schoolClass').value)&&['1st','2nd','3rd','final'].includes($('term').value)){
  clearReview();const member=actor,klass=$('schoolClass').value,term=$('term').value,seq=sessionSeq,review=reviewSeq;
  const check=()=>{assertCurrent(seq,review,member,klass,term);if(!automaticSource)throw Error('Report source changed')};
  loading=true;$('load').disabled=true;$('cancel').disabled=false;
  try{await verifyAgain(member,seq,review,klass,term);check();const saved=await hasSavedClassDraft({member,klass,term,check});await verifyAgain(member,seq,review,klass,term);check();selectSettingsReportSource();if(!saved){$('reportSource').value='legacy';resetExamSelection();if(simpleSheet)reportSelectionHelp();}}
  catch(e){if(seq===sessionSeq&&review===reviewSeq)status('रिपोर्ट खुलेन: '+neError(e));return;}
  finally{loading=false;$('load').disabled=!actor;$('cancel').disabled=true;}
 }
 if(!nebSourceAllowed($('reportSource').value)){clearReview();status('कक्षा र Term अनुसार उपलब्ध रिपोर्ट स्रोत छान्नुहोस्।');return;}
 clearReview();const seq=sessionSeq,review=reviewSeq,member=actor,klass=$('schoolClass').value,term=$('term').value;
 const source=$('reportSource').value,selectedExamId=source==='legacy'?$('legacyExam').value||null:null;
 const individualOnly=source==='legacy'&&(simpleSheet||$('individualReview')?.checked===true);
 const partialScope=source==='legacy'&&['number','entry'].includes(reportMode)&&!!$('partialHistorical');
 const partialMarksOnly=partialScope&&$('partialHistorical').checked===true;
 // Number and entry ledgers may show existing historical marks when a
 // complete report is impossible. Grade Ledger/Sheet remain fail-closed.
 const partialOnIncomplete=partialScope;
 const automaticPrevious=compact&&automaticSource&&source==='legacy'&&member.role==='school_admin';
 const check=()=>{assertCurrent(seq,review,member,klass,term);if($('reportSource').value!==source||source==='legacy'&&(($('legacyExam').value||null)!==selectedExamId||(simpleSheet||$('individualReview')?.checked===true)!==individualOnly||(partialScope&&$('partialHistorical').checked===true)!==partialMarksOnly))throw Error('Report source changed')};
 let retryPrevious=false;
 loading=true;$('load').disabled=true;$('cancel').disabled=false;
 $('progress').textContent=compact?'अङ्क जाँच हुँदैछ…':'कक्षा '+klass+' / '+term+' — छानिएको '+(source==='legacy'?'V46 Historical Reference':'V47 अभिलेख')+' जाँच हुँदैछ…';
 try{
  await verifyAgain(member,seq,review,klass,term);
  const configuredGrade=['configuredGradeDraft','configuredGradeCommitted'].includes(source)||source==='sparkReviewedSave'&&reportMode==='grade';
  if(configuredGrade&&(reportMode!=='grade'||!isLedgerClass(klass)||source==='configuredGradeDraft'&&member.role!=='school_admin'))throw Error('Configured grade review requires Classes 1–10 and authorized report source');
  const data=source==='sparkReviewedSave'?await loadSparkReviewedSaveReport({configuredMarks:reportMode!=='grade',configuredGrade,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check,onProgress:s=>{check();$('progress').textContent=s}}):source==='nebPrivateDraft'?await loadSparkDraftReport({nebPrivateGrade:true,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check,onProgress:s=>{check();$('progress').textContent=s}}):(source==='sparkCommitted'||source==='configuredCommitted'||source==='configuredGradeCommitted')?await loadSparkCommittedReport({configuredMarks:source==='configuredCommitted',configuredGrade,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check,onProgress:s=>{check();$('progress').textContent=s}}):(source==='draft'||source==='reviewedDraft'||source==='configuredDraft'||source==='configuredGradeDraft')?await loadSparkDraftReport({requireReviewed:source==='reviewedDraft',configuredMarks:source==='configuredDraft',configuredGrade,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check,onProgress:s=>{check();$('progress').textContent=s}}):source==='committed'
   ?await loadCommittedReportPreview({schoolId:member.schoolId,classNo:klass,term,
    getIdToken:()=>auth.currentUser.getIdToken(),fetchImpl:(...args)=>fetch(...args),assertCurrent:check})
   :source==='legacy'?await loadVerifiedLegacyGradeReport({db,api:{...api,getDocs:api.getDocsFromServer},auth,actor:member,schoolId:member.schoolId,
   classNo:klass,term,selectedExamId,individualOnly,partialMarksOnly,partialOnIncomplete,readDocument,assertCurrent:check,
   onProgress:s=>{check();$('progress').textContent=s}}):null;
  if(!data)throw Error('Unknown report source');
  if(configuredGrade&&data.configuredGradePreview!==true)throw Error('Configured grade preview unavailable');
  await verifyAgain(member,seq,review,klass,term);
  check();if(automaticPrevious&&await hasSavedClassDraft({member,klass,term,check}))throw Error('Saved marks changed during review; reload');check();report=data;
  if(data.nebPrivateGradePreview!==true)await loadSchoolLogo(member,check);
  if(simpleSheet&&$('sheetPublished')&&source==='sparkReviewedSave'&&data.configuredGradePreview===true){
   finalPrint=await finalStudents({db,api,schoolId:member.schoolId,classId:klass,term,studentIds:data.students.map(st=>st.id)}).catch(()=>new Set());check();
   $('sheetPublished').textContent=finalPrint.size?'✓ '+finalPrint.size+' / '+data.students.length+' विद्यार्थीको नतिजा प्रकाशित छ। प्रकाशित विद्यार्थीको Grade Sheet अन्तिम रूपमा छापिन्छ।':'नतिजा प्रकाशन भएको छैन। Manage Exam → Online Result Publish बाट प्रकाशन गरेपछि Grade Sheet अन्तिम रूपमा छापिन्छ।';
  }
  if(data.historicalMarksInventory===true){
   if(!partialScope||(!partialMarksOnly&&!partialOnIncomplete)||!$('partialHistoryArea'))throw Error('Invalid historical marks inventory scope');
   const table=document.createElement('table'),thead=document.createElement('thead'),tbody=document.createElement('tbody'),header=document.createElement('tr');
   for(const name of data.headers){const th=document.createElement('th');th.textContent=name;header.append(th)}thead.append(header);
   let page=0;
   const draw=()=>{
    if(report!==data)return;
    tbody.replaceChildren();
    const start=page*100;
    for(const row of data.rows.slice(start,start+100)){const tr=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}tbody.append(tr)}
    $('partialHistoryPage').textContent=(start+1)+'–'+Math.min(start+100,data.rows.length)+' / '+data.rows.length;
    $('partialHistoryPrevious').disabled=page===0;$('partialHistoryNext').disabled=start+100>=data.rows.length;
   };
   $('partialHistoryPrevious').onclick=()=>{if(page>0){page--;draw()}};
   $('partialHistoryNext').onclick=()=>{if((page+1)*100<data.rows.length){page++;draw()}};
   table.append(thead,tbody);$('partialHistoryTable').replaceChildren(table);$('partialHistoryArea').hidden=false;draw();
   $('progress').textContent=data.rosterCount+' विद्यार्थी / '+data.subjectCount+' विषय — उपलब्ध अभिलेख '+data.recordCount+'; देखाउन मिल्ने '+data.available+'; छुटेका '+data.missing+'; समीक्षा आवश्यक '+data.reviewRequired+'।';
   status('पुराना अङ्कको अपूर्ण अभिलेख समीक्षा मात्र। Missing लाई शून्य वा Abs मानिएको छैन। GPA, Excel र Grade Sheet उपलब्ध छैन।');return;
  }
  if(data.individualOnly===true){
   if(!individualOnly||!$('individualReview'))throw Error('Invalid individual preview scope');
   for(const st of data.students)$('student').append(new Option(String(st.nameEnglish??st.name??st.id),st.id));
   $('student').disabled=false;$('previewSheet').disabled=false;$('sheetArea').hidden=false;resetPair();showSheet();
   $('progress').textContent=data.rosterCount+' विद्यार्थीमध्ये '+data.completeRecordCount+' का सबै विषयका अभिलेख छन्।';
   status('विद्यार्थीगत पूर्वावलोकन मात्र। पूर्ण Ledger, Excel र Print उपलब्ध छैन।');return;
  }
  if(data.nebPrivateGradePreview===true){
   if(source!=='nebPrivateDraft'||member.role!=='school_admin'||!isUpperSecondary())throw Error('Invalid NEB review scope');
   const nebTable=data.tableFor(reportMode);
   const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody'),header=document.createElement('tr');
   for(const label of nebTable.headers){const th=document.createElement('th');th.textContent=label;header.append(th)}head.append(header);
   // Cap rendered rows per page; never enable official Excel, print or GPA.
   const paging=document.createElement('div'),previous=document.createElement('button'),next=document.createElement('button'),label=document.createElement('span');previous.type=next.type='button';previous.textContent='Previous';next.textContent='Next';paging.append(previous,label,next);let page=0;
   const draw=()=>{if(report!==data)return;body.replaceChildren();for(const row of nebTable.rows.slice(page*100,(page+1)*100)){const tr=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}body.append(tr)}previous.disabled=page===0;next.disabled=(page+1)*100>=nebTable.rows.length;label.textContent=' Page '+(page+1)+' / '+Math.ceil(nebTable.rows.length/100)+' ';};
   previous.onclick=()=>{if(page>0){page--;draw()}};next.onclick=()=>{if((page+1)*100<nebTable.rows.length){page++;draw()}};
   table.append(head,body);$('gradeOutput').replaceChildren(paging,table);$('ledgerArea').hidden=false;draw();
   $('progress').textContent=data.rosterCount+' students; '+data.recordedCount+' assigned subject mark reviews. PRIVATE NEB '+term.toUpperCase()+' REVIEW — registration not certified.';
   // A separate clearly marked private export; official Excel remains disabled.
   const privateExport=document.createElement('button');privateExport.type='button';privateExport.id='nebPrivateExcel';privateExport.textContent='Export NEB Private Review (Excel)';paging.append(privateExport);
   privateExport.onclick=async()=>{
    if(privateExport.disabled||report!==data||!nebSourceAllowed(source))return;
    privateExport.disabled=true;
    try{
     await verifyAgain(member,seq,review,klass,term);check();
     const fresh=await loadSparkDraftReport({nebPrivateGrade:true,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check});check();
     await verifyAgain(member,seq,review,klass,term);check();
     if(report!==data||!fresh.nebPrivateGradePreview||JSON.stringify([data.headers,data.rows])!==JSON.stringify([fresh.headers,fresh.rows]))throw Error('Private review changed; reload before Excel export');
     const blob=fresh.reviewExcel(reportMode);check();
     const url=URL.createObjectURL(blob),link=document.createElement('a');
     try{link.href=url;link.download='SMSS-NEB-PRIVATE-REVIEW-'+(reportMode==='grade'?'':reportMode==='number'?'MARK-LEDGER-':'MARK-ENTRY-LEDGER-')+member.schoolId+'-Class-'+klass+'-'+term+'.xlsx';document.body.append(link);link.click()}finally{link.remove();URL.revokeObjectURL(url)}
     status('NEB निजी समीक्षा Excel तयार भयो। आधिकारिक नतिजा वा प्रकाशन होइन।');
    }catch(e){if(report===data){clearReview();status('NEB Excel निर्यात रोकियो: '+neError(e))}}
    finally{privateExport.disabled=false}
   };
   if(mode==='sheet'){
    for(const st of data.students)$('student').append(new Option(st.nameEnglish,st.id));
    const privatePrint=document.createElement('button');privatePrint.type='button';privatePrint.id='nebPrivatePrint';privatePrint.textContent='Print / Save PDF (Private NEB Review)';privatePrint.disabled=true;$('printSheet').after(privatePrint);
    privatePrint.onclick=async()=>{
     if(privatePrint.disabled||report!==data||!nebSourceAllowed(source)||selectedPair())return;
     const studentId=$('student').value,selection=sheetKey(),frame=$('sheetFrame');
     privatePrint.disabled=true;
     try{
      await verifyAgain(member,seq,review,klass,term);check();
      const fresh=await loadSparkDraftReport({nebPrivateGrade:true,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check});check();
      await verifyAgain(member,seq,review,klass,term);check();
      if(report!==data||studentId!==$('student').value||selection!==sheetKey()||frame.dataset.loadedSelection!==selection||!fresh.nebPrivateGradePreview||JSON.stringify(data.rows)!==JSON.stringify(fresh.rows)||fresh.printFor(studentId).html!==data.printFor(studentId).html||!fresh.printFor(studentId).privatePrintAllowed||!frame.contentWindow)throw Error('Private sheet changed; reload before printing');
      frame.contentWindow.focus();frame.contentWindow.print();
     }catch(e){if(report===data&&selection===sheetKey()){clearReview();status('NEB निजी छपाइ रोकियो: '+neError(e))}}
     finally{if(report===data&&selection===sheetKey())privatePrint.disabled=false}
    };
    $('student').disabled=false;$('previewSheet').disabled=false;$('sheetArea').hidden=false;resetPair();showSheet();
   }
   if(reportMode==='grade'&&term==='final'&&typeof data.reviewCredits==='function'){
    const area=document.createElement('details');area.id='nebCreditReview';
    const summary=document.createElement('summary');summary.textContent='NEB registration & credit review (private)';area.append(summary);
    const help=document.createElement('p');help.textContent='Paste independent school registration and reviewed TH/IN credits from Excel. These stay in this tab; matching lists do not authenticate NEB registration. Extra credit students remain blocked.';area.append(help);
    const createPaste=(id,header)=>{const label=document.createElement('label');label.textContent=header.join(' / ');const input=document.createElement('textarea');input.id=id;input.rows=4;input.style.width='100%';input.placeholder=header.join('\\t');label.append(input);area.append(label);return input};
    const registration=createPaste('nebRegistrationPaste',NEB_REGISTRATION_HEADER),credits=createPaste('nebCreditPaste',NEB_CREDIT_HEADER);
    for(const [id,label,headers] of [['nebRegistrationTemplate','Registration',NEB_REGISTRATION_HEADER],['nebCreditTemplate','Credit Hours',NEB_CREDIT_HEADER]]){
     const template=document.createElement('button');template.type='button';template.id=id;template.textContent='Download '+label+' Excel Template';area.append(template);
     template.onclick=()=>{
      if(report!==data||!nebSourceAllowed(source))return;
      // Header-only template: never present observed assignments as independent registration.
      const blob=excelWorkbook(headers,[],{sheetName:label}),url=URL.createObjectURL(blob),link=document.createElement('a');
      try{link.href=url;link.download='SMSS-NEB-'+id+'-BLANK.xlsx';document.body.append(link);link.click()}finally{link.remove();URL.revokeObjectURL(url)}
     };
    }
    const button=document.createElement('button'),output=document.createElement('div');button.type='button';button.id='nebCompareCredits';button.textContent='Compare registration and review GPA';output.id='nebCreditOutput';area.append(button,output);
    const reset=()=>output.replaceChildren();registration.oninput=credits.oninput=reset;
    button.onclick=async()=>{reset();const reg=registration.value,cr=credits.value;button.disabled=true;try{
     await verifyAgain(member,seq,review,klass,term);check();if(report!==data||reg!==registration.value||cr!==credits.value)throw Error('Review input changed');
     const fresh=await loadSparkDraftReport({nebPrivateGrade:true,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check});check();
     await verifyAgain(member,seq,review,klass,term);check();
     if(report!==data||reg!==registration.value||cr!==credits.value||!fresh.nebPrivateGradePreview||JSON.stringify(data.rows)!==JSON.stringify(fresh.rows))throw Error('Private review changed; reload before GPA comparison');
     const result=fresh.reviewCredits(reg,cr);check();const message=document.createElement('p');message.textContent=result.status;output.append(message);
     const rows=result.students.slice(0,1500),table=document.createElement('table'),h=document.createElement('tr');for(const value of ['Student ID','Credit Hours','Candidate GPA (NOT OFFICIAL)','Review']){const th=document.createElement('th');th.textContent=value;h.append(th)}table.append(h);
     for(const r of rows){const tr=document.createElement('tr');for(const value of [r.studentId,r.creditHours??'—',r.candidateGpa===null?'—':r.candidateGpa.toFixed(4),r.reason]){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}table.append(tr)}if(rows.length)output.append(table);
     if(result.matches===true){
      const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Subject credit and grade point breakdown (private)';detail.append(summary);output.append(detail);
      const selected=document.createElement('select');selected.setAttribute('aria-label','Student GPA breakdown');detail.append(selected);
      for(const r of rows)selected.append(new Option(data.students.find(s=>s.id===r.studentId)?.nameEnglish??r.studentId,r.studentId));
      const breakdown=document.createElement('div');detail.append(breakdown);
      const draw=()=>{breakdown.replaceChildren();const selectedRows=result.detailRows.filter(r=>r[0]===selected.value);if(!selectedRows.length){breakdown.textContent='No complete component credit review for this student.';return;}const t=document.createElement('table');const h=document.createElement('tr');for(const x of result.detailHeaders){const th=document.createElement('th');th.textContent=x;h.append(th)}t.append(h);for(const r of selectedRows){const tr=document.createElement('tr');for(const x of r){const td=document.createElement('td');td.textContent=typeof x==='number'?String(x):x;tr.append(td)}t.append(tr)}breakdown.append(t);};
      selected.onchange=draw;draw();
      for(const [id,label,exporter] of [['nebGpaSummaryExcel','Export GPA Review Excel','reviewExcel'],['nebGpaDetailExcel','Export Component Credit Excel','detailExcel']]){
       const exportButton=document.createElement('button');exportButton.type='button';exportButton.id=id;exportButton.textContent=label;output.append(exportButton);
       exportButton.onclick=async()=>{
        if(exportButton.disabled||report!==data||!output.contains(exportButton))return;
        exportButton.disabled=true;
        try{
         await verifyAgain(member,seq,review,klass,term);check();
         const latest=await loadSparkDraftReport({nebPrivateGrade:true,db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,assertCurrent:check});check();
         await verifyAgain(member,seq,review,klass,term);check();
         if(report!==data||!output.contains(exportButton)||reg!==registration.value||cr!==credits.value||JSON.stringify(data.rows)!==JSON.stringify(latest.rows))throw Error('GPA inputs changed; compare again');
         const checked=latest.reviewCredits(reg,cr);check();
         if(!checked.matches||JSON.stringify([checked.students,checked.detailRows])!==JSON.stringify([result.students,result.detailRows]))throw Error('GPA evidence changed; compare again');
         const blob=checked[exporter](),url=URL.createObjectURL(blob),link=document.createElement('a');
         try{link.href=url;link.download='SMSS-NEB-PRIVATE-'+(exporter==='reviewExcel'?'GPA':'CREDIT-DETAIL')+'-'+member.schoolId+'-Class-'+klass+'.xlsx';document.body.append(link);link.click()}finally{link.remove();URL.revokeObjectURL(url)}
        }catch(e){if(report===data&&output.contains(exportButton)){reset();output.textContent='GPA export blocked: '+neError(e)}}finally{exportButton.disabled=false}
       };
      }
     }
    }catch(e){if(report===data)output.textContent='Review blocked: '+neError(e)}finally{button.disabled=false}};
    $('progress').after(area);
   }
   status((term==='final'?'TH/IN ग्रेड समीक्षा मात्र।':'विद्यालयको Term Settings अनुसार प्रतिशत र सन्दर्भ Grade मात्र।')+' NEB पूर्ण दर्ता, आधिकारिक GPA, Grade Sheet, आधिकारिक Excel, आधिकारिक छपाइ वा प्रकाशन प्रमाणित भएको छैन।');return;
  }
  if(data.configuredMarksPreview===true){
   if(!['configuredDraft','configuredCommitted','sparkReviewedSave'].includes(source)||(source==='configuredDraft'&&member.role!=='school_admin')||!['number','entry'].includes(reportMode)||!$('configuredPaging'))throw Error('Configured marks review is not a grade report');
   configuredTable=data.ledgerTableFor(reportMode);configuredPage=0;renderConfiguredPage();showV46LedgerHeading(data);
   $('ledgerArea').hidden=false;$('exportExcel').disabled=false;if(ledgerPrint)ledgerPrint.disabled=false;
   if($('exportIemisTransfer')&&member.role==='school_admin'&&reportMode==='entry'&&['configuredDraft','configuredCommitted'].includes(source)&&data.unconfiguredSubjectCount===0&&/^(?:[1-9]|10)$/.test(klass)&&['1st','2nd','3rd','final'].includes(term)&&typeof data.iemisTransferExcelFor==='function'){$('exportIemisTransfer').hidden=false;$('exportIemisTransfer').disabled=false;$('iemisTransferHint').hidden=false}
   $('progress').textContent=data.rosterCount+' विद्यार्थी / '+data.subjectCount+' विषय — विद्यालयको Assessment Settings अनुसार '+(data.unconfiguredSubjectCount?'('+data.unconfiguredSubjectCount+' दर्ता भएका विषयको Settings छैन; समावेश छैनन्) ':'')+(source==='sparkReviewedSave'?'विद्यालयभित्र समीक्षा गरी सुरक्षित अङ्क। आधिकारिक होइन।':source==='configuredCommitted'?'प्रमाणित प्रकाशन अभिलेख।':'सुरक्षित मस्यौदा।');
   $('progress').textContent+=reportSubjectNames(data.unconfiguredSubjectNames,data.unconfiguredSubjectCount);
   status(source==='sparkReviewedSave'?'अङ्क तयार छ।':source==='configuredCommitted'?'प्रमाणित प्रकाशन अभिलेखको अङ्क पूर्वावलोकन मात्र। GPA वा आधिकारिक Grade Sheet होइन।':'निजी Draft अङ्क समीक्षा मात्र। GPA वा आधिकारिक Grade Sheet होइन।');
   return;
  }
  $('progress').textContent=data.rosterCount+' विद्यार्थी / '+data.subjectCount+' विषय — '+(data.settingsSubjectScope?'Assessment Settings अनुसार। '+(data.unconfiguredSubjectCount?data.unconfiguredSubjectCount+' विषय यस Term मा छानिएका छैनन् ('+(data.unconfiguredSubjectNames??[]).join(', ')+')।':''):'मिल्ने सबै अङ्क अभिलेख जाँचिए।');
  // iemisLedger HTML cells are escaped by the original V46 rendering module.
  const table=document.createElement('table'),thead=document.createElement('thead'),tbody=document.createElement('tbody');
  const selectedLedger=data.ledgers?.[reportMode];
  if(!selectedLedger)throw Error('Verified V46 ledger mode missing');
  thead.innerHTML=selectedLedger.head;tbody.innerHTML=selectedLedger.body;table.append(thead,tbody);simplifyLedgerTable(table,data.students);
  $('gradeOutput').replaceChildren(table);showV46LedgerHeading(data);$('ledgerArea').hidden=simpleSheet;$('exportExcel').disabled=simpleSheet||data.summary?.complete===false;if(ledgerPrint)ledgerPrint.disabled=false;
  for(const st of data.students){const option=document.createElement('option');option.value=st.id;option.textContent=String(st.nameEnglish??st.name??st.id);$('student').append(option)}
  $('student').disabled=false;$('previewSheet').disabled=false;$('sheetArea').hidden=false;refreshPairOptions();showSheet();
  if(data.summary?.complete===false)$('progress').textContent+=' — अपूर्ण विषयका Marks, Grade र GPA खाली राखिएका छन्।';
  status(simpleSheet?'':compact?(source==='legacy'?'पहिले राखिएको अङ्क तयार छ।':'अङ्क तयार छ।'):(configuredGrade?'विद्यालयको Assessment Settings अनुसार V47 अङ्क':source==='sparkCommitted'?'V47 को प्रमाणित प्रकाशन अभिलेख':source==='reviewedDraft'?'V47 का पुनः प्रमाणित निजी समीक्षा अभिलेख':source==='draft'?'V47 का निजी सुरक्षित मस्यौदा':source==='committed'?'V47 का प्रकाशित अङ्क':'V46 IEMIS का शीर्षकगत अङ्क')+' बाट read-only पूर्वावलोकन तयार भयो। यो आधिकारिक नतिजा होइन।');
 }catch(e){
  // Only an Admin's explicit daily Grade Sheet load may choose Previous Marks
  // when ALL configured current reviewed Saves are verified absent, and no
  // current draft exists. Never combine sources or recover from permission,
  // quota, stale, partial or invalid records. Label the historical source.
  if(simpleSheet&&automaticSource&&source==='sparkReviewedSave'&&member.role==='school_admin'&&e?.code==='smss/report-reviewed-save-missing'&&e.allReviewedSavesMissing===true){
   try{check();await verifyAgain(member,seq,review,klass,term);check();const hasDraft=await hasSavedClassDraft({member,klass,term,check});await verifyAgain(member,seq,review,klass,term);check();retryPrevious=!hasDraft;}
   catch(probeError){e=probeError;}
  }
  if(seq===sessionSeq&&review===reviewSeq){clearReview();const detail=neError(e)+(e?.code==='smss/report-settings-missing'?reportSubjectNames(e.missingSubjectNames,e.missingSubjectCount):'');
   if(retryPrevious){automaticSource=true;$('reportSource').value='legacy';resetExamSelection();if($('individualReview'))$('individualReview').checked=false;reportSelectionHelp();}
   else if(compact){const subject=detail.match(/पहिलो भेटिएको अपूर्ण विषय:\s*([^।\n]+)/)?.[1]?.trim(),incomplete=e?.code==='smss/incomplete-legacy-grid';$('reportErrorDetail').textContent=detail;$('reportErrorDetail').hidden=!(subject||incomplete);$('progress').textContent=subject?'अपूर्ण विषय: '+subject+'। सबै विषयका अङ्क उपलब्ध भएपछि मात्र पूर्ण रिपोर्ट खुल्छ।':incomplete?'पूर्ण Grade Sheet रोकिएको छ।':'रिपोर्ट खुलेन: '+detail;status('');}
   else{$('progress').textContent='पूर्वावलोकन रोकियो: '+detail;status('')}
  }else retryPrevious=false;
 }
 finally{loading=false;$('load').disabled=!actor;$('cancel').disabled=true}
 if(retryPrevious&&active()&&actor===member&&$('schoolClass').value===klass&&$('term').value===term&&$('reportSource').value==='legacy')return $('load').onclick();
};
if(jpegButton)jpegButton.onclick=async()=>{
 if(!active()||jpegButton.disabled||!report||(report.individualOnly&&!simpleSheet)||report.nebPrivateGradePreview===true)return;
 const snapshot=report,member=actor,seq=sessionSeq,review=reviewSeq,renderSeq=sheetSeq,klass=$('schoolClass').value,term=$('term').value,selection=sheetKey(),paired=!!selectedPair(),frame=$('sheetFrame');
 const check=()=>{assertCurrent(seq,review,member,klass,term);if(report!==snapshot||renderSeq!==sheetSeq||selection!==sheetKey()||frame.dataset.loadedSelection!==selection||$('printSheet').disabled)throw Error('Grade Sheet selection changed');};
 jpegButton.disabled=true;
 try{
  check();await verifyAgain(member,seq,review,klass,term);check();
  if(!selectedSheet().ready)throw Error('Grade Sheet unavailable');
  const blob=await renderGradeSheetJpeg(frame.contentDocument,term,paired);check();
  const url=URL.createObjectURL(blob),link=jpegButton.ownerDocument.createElement('a');
  try{link.href=url;link.download='SMSS-Grade-Sheet-Class-'+klass+'-'+term+(paired?'-Two-Students':'')+'-HD.jpg';link.ownerDocument.body.append(link);link.click();}
  finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  $('sheetStatus').textContent='Grade Sheet JPG saved for download.';
 }catch(e){if(active()&&report===snapshot&&renderSeq===sheetSeq)$('sheetStatus').textContent='JPG export रोकियो: '+neError(e)}
 finally{if(active()&&report===snapshot&&renderSeq===sheetSeq)jpegButton.disabled=$('printSheet').disabled||!gradeSheetJpegSupported(frame.contentDocument,paired)}
};
// Phone screens: show the whole A4 Grade Sheet scaled to the screen width (no sideways scrolling).
// Screen only: printing, PDF and the JPG keep the real A4 size.
let sheetFitObserver=null;
function fitGradeSheetToScreen(frame){
 const d=frame.contentDocument,paper=d?.querySelector('.terminal-pair,.sheet'),box=frame.parentElement;
 if(!paper||!box)return;
 d.getElementById('smssFitToScreen')?.remove();frame.style.width='';
 const natural=Math.ceil(d.documentElement.scrollWidth),height=Math.ceil(paper.getBoundingClientRect().height)+16;
 // Readable on phones: scale down to fit, but not below 75% (a little sideways scroll is fine).
 const avail=Math.floor(box.clientWidth)-2,zoom=avail>0&&natural>avail?Math.max(avail<300?.6:.75,avail/natural):1;
 if(zoom<1){const style=d.createElement('style');style.id='smssFitToScreen';/* Safari drops 1px table lines under zoom: keep them one screen pixel. */style.textContent='@media screen{html{zoom:'+zoom.toFixed(4)+'}td,th{border-width:'+(1/zoom).toFixed(3)+'px!important}}';d.head.append(style);frame.style.width=Math.max(avail,Math.ceil(natural*zoom)+2)+'px';}
 frame.style.height=Math.max(300,Math.min(2200,Math.ceil(height*zoom)))+'px';
 frame.dataset.fitZoom=zoom.toFixed(4);
 if(!sheetFitObserver&&typeof ResizeObserver==='function'){let last=box.clientWidth;sheetFitObserver=new ResizeObserver(()=>{if(box.clientWidth!==last&&frame.dataset.loadedStudent){last=box.clientWidth;fitGradeSheetToScreen(frame)}});sheetFitObserver.observe(box);}
}
function refreshPairOptions(){
 if(!pairSelect)return;
 const second=selectedPair(),first=$('student').value;
 const eligible=report&&!report.individualOnly&&!report.nebPrivateGradePreview&&['1st','2nd','3rd'].includes($('term').value)&&report.students.length>1;
 pairSelect.replaceChildren(new Option('Single Grade Sheet',''));
 if(eligible)for(const st of report.students){if(st.id!==first)pairSelect.append(new Option(String(st.nameEnglish??st.name??st.id),st.id))}
 if([...pairSelect.options].some(o=>o.value===second))pairSelect.value=second;
 pairSelect.disabled=!eligible;$('terminalPairArea').hidden=!eligible;
}
$('student').onchange=()=>{refreshPairOptions();showSheet()};$('previewSheet').onclick=showSheet;
if(pairSelect)pairSelect.onchange=showSheet;
$('printSheet').onclick=async()=>{
 if(!report||(report.individualOnly&&!simpleSheet)||report.nebPrivateGradePreview===true||$('printSheet').disabled)return;
 const seq=sessionSeq,review=reviewSeq,member=actor,klass=$('schoolClass').value,term=$('term').value;
 try{
  await verifyAgain(member,seq,review,klass,term);
  const frame=$('sheetFrame'),studentId=$('student').value;
  if($('printSheet').disabled||frame.dataset.loadedStudent!==studentId||frame.dataset.loadedSelection!==sheetKey())
   throw Error('Grade Sheet preview is not loaded for this student');
  const print=selectedSheet();
  if(!print.ready)throw Error(print.reason);
  if(!frame.contentWindow)throw Error('Print frame unavailable');
  if(selectedPair()){
   const cards=frame.contentDocument?.querySelectorAll('.terminal-pair>.sheet');
   if(cards?.length!==2||[...cards].some(card=>card.getBoundingClientRect().height>198*96/25.4+1))throw Error('दुईवटा Grade Sheet एउटै पृष्ठमा अटेनन्। छुट्टाछुट्टै छाप्नुहोस्।');
  }
  frame.contentWindow.focus();frame.contentWindow.print();
 }catch(e){clearReview();status('छपाइ रोकियो: '+neError(e))}
};
$('exportExcel').onclick=async()=>{
 if(!report||report.historicalMarksInventory===true||$('exportExcel').disabled||report.nebPrivateGradePreview===true)return;
 const seq=sessionSeq,review=reviewSeq,member=actor,klass=$('schoolClass').value,term=$('term').value;
 $('exportExcel').disabled=true;
 try{
  await verifyAgain(member,seq,review,klass,term);
  const blob=report.configuredMarksPreview===true?report.ledgerExcelFor(reportMode):legacyGradePreviewExcel(report,reportMode);
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  try{
   link.href=url;link.download=(report.configuredMarksPreview===true?(report.committedViewPreview===true?'smss-v47-CONFIGURED-COMMITTED-PREVIEW-':'smss-v47-CONFIGURED-DRAFT-'):'smss-v47-UNAPPROVED-')+({grade:'grade-ledger',number:'mark-ledger',entry:'mark-entry-ledger'}[reportMode])+'-'+member.schoolId+'-'+klass+'-'+term+(report.examId&&report.examId!==term?'-'+report.examId:'')+'.xlsx';
   document.body.append(link);link.click();
  }finally{link.remove();URL.revokeObjectURL(url)}
  status('Excel पूर्वावलोकन निकालियो। यो आधिकारिक Ledger होइन।');
 }catch(e){if(seq===sessionSeq&&review===reviewSeq){clearReview();status('Excel निर्यात रोकियो: '+neError(e))}}
 finally{if(seq===sessionSeq)$('exportExcel').disabled=!report}
};
if($('exportIemisTransfer'))$('exportIemisTransfer').onclick=async()=>{
 const snapshot=report,member=actor,seq=sessionSeq,review=reviewSeq,klass=$('schoolClass').value,term=$('term').value,source=$('reportSource').value,button=$('exportIemisTransfer');
 if(button.disabled||button.hidden||!/^(?:[1-9]|10)$/.test(klass)||reportMode!=='entry'||member?.role!=='school_admin'||!snapshot?.configuredMarksPreview||snapshot.unconfiguredSubjectCount!==0||!['configuredDraft','configuredCommitted'].includes(source))return;
 if(!confirm('IEMIS मा Preview गरी वास्तविक विषय, विद्यार्थी र अङ्क जाँच्नुहोस्। यो Excel ले कुनै अङ्क स्वतः Save वा प्रकाशन गर्दैन। Export गर्ने?'))return;
 button.disabled=true;
 try{
  await verifyAgain(member,seq,review,klass,term);
  if(report!==snapshot||$('reportSource').value!==source)throw Error('Report source changed');
  // Refresh the verified saved report before download; reject a changed snapshot.
  const loader=source==='configuredDraft'?loadSparkDraftReport:loadSparkCommittedReport;
  const check=()=>{assertCurrent(seq,review,member,klass,term);if(report!==snapshot||$('reportSource').value!==source)throw Error('Report source changed')};
  const fresh=await loader({db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,configuredMarks:true,assertCurrent:check});
  check();assertSameIemisTransferSnapshot(snapshot,fresh); // Saved marks or Settings changed: refuse stale transfer.
  check();
  const blob=fresh.iemisTransferExcelFor();check();
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  try{link.href=url;link.download='SMSS-IEMIS-'+member.schoolId+'-2083-Class-'+klass+'-'+term+'.xlsx';document.body.append(link);link.click()}finally{link.remove();URL.revokeObjectURL(url)}
  status('IEMIS Importer Excel तयार भयो। IEMIS मा Preview गर्नुहोस्; स्वतः Save गरिएको छैन।');
 }catch(e){if(seq===sessionSeq&&review===reviewSeq){clearReview();status('IEMIS Excel निर्यात रोकियो: '+neError(e))}}
 finally{if(seq===sessionSeq&&review===reviewSeq&&report===snapshot)button.disabled=false}
};
// Direct fetch is available only on the explicitly loaded, verified Mark
// Entry Ledger report, including the native dashboard workspace. No automatic
// source fallback or publication; require Admin consent and re-read the source.
const directKey='__SMSS_IEMIS_READ_SAVED_V1__';
const directReader=async request=>{
 const snapshot=report,member=actor,seq=sessionSeq,review=reviewSeq,klass=$('schoolClass').value,term=$('term').value,source=$('reportSource').value;
 if(!active()||!/^(?:[1-9]|10)$/.test(klass)||reportMode!=='entry'||member?.role!=='school_admin'||!snapshot?.configuredMarksPreview||
    snapshot.unconfiguredSubjectCount!==0||!['configuredDraft','configuredCommitted'].includes(source)||
    typeof snapshot.iemisTransferGridFor!=='function')throw Error('Mark Entry Ledger मा School Admin बाट सुरक्षित अङ्कको पूर्ण रिपोर्ट लोड गर्नुहोस्।');
 // Validate the requested IEMIS context before additional database reads.
 savedReportDirectIemisGrid(request,snapshot.iemisTransferGridFor());
 const check=()=>{assertCurrent(seq,review,member,klass,term);if(report!==snapshot||$('reportSource').value!==source)throw Error('Report source changed')};
 await verifyAgain(member,seq,review,klass,term);check();
 if(!confirm('छानिएको सुरक्षित रिपोर्ट IEMIS Importer मा समीक्षा गर्न पठाउने? IEMIS मा स्वतः Save हुँदैन।'))throw Error('Direct Sync cancelled');
 check();
 const loader=source==='configuredDraft'?loadSparkDraftReport:loadSparkCommittedReport;
 const fresh=await loader({db,api,auth,actor:member,schoolId:member.schoolId,classNo:klass,term,configuredMarks:true,assertCurrent:check});
 check();await verifyAgain(member,seq,review,klass,term);check();
 assertSameIemisTransferSnapshot(snapshot,fresh);
 const response=savedReportDirectIemisGrid(request,fresh.iemisTransferGridFor());check();return response;
};
if(reportMode==='entry'&&!Object.hasOwn(globalThis,directKey))
 Object.defineProperty(globalThis,directKey,{value:directReader,configurable:true,writable:false,enumerable:false});
if(initialSchool)queueMicrotask(()=>{if(active())$('connect').click()});
return ()=>{if(disposed)return;disposed=true;sheetFitObserver?.disconnect();sheetFitObserver=null;removeReportScreenStyle();if(globalThis[directKey]===directReader)delete globalThis[directKey];sessionSeq++;reviewSeq++;sheetSeq++;actor=null;schoolId=null;report=null;configuredTable=null;unsubscribe?.();const frame=$('sheetFrame');if(frame){frame.onload=null;frame.removeAttribute('srcdoc')}};
}
if(/\/(mark-ledger|mark-entry-ledger|grade-ledger|grade-sheet)\.html$/.test(location.pathname)&&!redirectBareAcademicPage()){
 const params=new URL(location.href).searchParams;
 const classId=params.get('classId'),term=params.get('term');
 mountGradeReport({initialFilters:['11','12'].includes(classId)&&['1st','2nd','3rd','final'].includes(term)?{classId,term}:null});
}
