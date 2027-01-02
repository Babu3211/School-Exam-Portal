import {installResult} from './online-result.mjs';
import {mountNativeSchoolProfile} from './native-school-profile.mjs';
let publicResult;
import {readAcademicWorkspaceHint} from './academic-workspace-route.mjs';
import {nepalGregorianDate} from './nepal-date.mjs';
import {loadPrimaryAssessmentCounts,loadPrimaryAssessmentClassCounts,assessmentClassChart} from './dashboard-assessment-counts.mjs';
import {neError} from './nepali-feedback.mjs';
import {retrySchoolRead,isRecoverableSchoolSessionReadError} from './school-read-retry.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle,touchSchoolActivity,verifiedSchoolActivity,trustedSchoolHint,useTrustedSchoolDevice,clearTrustedSchoolSession} from './school-firebase-client.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {signedInName,cleanName,realName,knownNames,firstLetter,OWN_NAMES} from './signed-in-name.mjs';
import {nepaliDay} from './nepali-day.mjs';
import {mountThemeChoice} from './theme-choice.mjs';
import {mountNoticeBell,teacherNotices,loadSchoolNotices} from './home-notices.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {planStopReason,showPlanNotice} from './school-plan-notice.mjs';
import {createVerifiedReads} from './verified-click-reads.mjs';
import {schoolDashboardAccess,assignedSalaryRoute as salaryAssignmentAllows} from './dashboard-access.mjs';
import {readTeacherDashboardDuties,teacherRouteAllowed} from './teacher-dashboard-duties.mjs';
import {schoolProfileView,schoolBannerPhoto} from './school-settings-profile.mjs';
import {schoolSatelliteMapLinks} from './dashboard-school-map.mjs';
import {createActivityGate,recordDashboardActivity,readRecentDashboardActivity} from './dashboard-activity.mjs';
import {loadVerifiedSchoolStats,loadDashboardClassCounts,loadViewerDashboardClassCounts,dashboardStatsText,createForegroundStatsGate} from './dashboard-stats.mjs';

import {installIemisConnect} from './iemis-connect.mjs';
import {installNativeAcademicPresentation} from './native-academic-presentation.mjs';
import {desktopLayoutStyle} from './desktop-layout-style.mjs';
import {installSchoolBranding} from './school-branding.mjs';
import {renderLevelPie} from './dashboard-pie.mjs';
// Read-only archive and diagnostic views are not needed to sign in or open Home.
function deferredNativeMount(load){
 return options=>{
  const {host,isCurrent,authorization=Promise.resolve(true),destination}=options;
  const pending=host.ownerDocument.createElement('p');
  pending.setAttribute('role','status');pending.textContent='Loading…';
  host.replaceChildren(pending);pending.animate?.([{opacity:0},{opacity:0}],{duration:250});
  let disposed=false,closeView=null,closePresentation=null;
  const active=()=>!disposed&&isCurrent()&&host.contains(pending);
  void Promise.all([authorization,load()]).then(([allowed,mount])=>{
   if(allowed!==true||!active())return;
   closeView=mount(options);
   closePresentation=installNativeAcademicPresentation({host,pathname:destination.pathname});
  }).catch(()=>{
   if(!disposed&&isCurrent()){closePresentation?.();closeView?.();closePresentation=null;closeView=null;pending.textContent='कार्य क्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';host.replaceChildren(pending);}
  });
  const close=()=>{disposed=true;closePresentation?.();closeView?.();pending.remove();};
  close.mayLeave=()=>closeView?.mayLeave?.()!==false;
  close.openHash=hash=>closeView?.openHash?.(hash)===true;
  return close;
 };
}
const mountNativeReportView=lazyNativeMount(()=>import('./native-report-view.mjs').then(m=>m.mountNativeReportView));
const mountNativeStudents=lazyNativeMount(()=>import('./native-students-view.mjs').then(m=>m.mountNativeStudents));
const mountNativeMarksEntry=lazyNativeMount(()=>import('./native-marks-entry-view.mjs').then(m=>m.mountNativeMarksEntry));
const mountNativeTeacherAssignedClass=lazyNativeMount(()=>import('./native-teacher-assigned-class-view.mjs').then(m=>m.mountNativeTeacherAssignedClass));
const mountNativeExams=lazyNativeMount(()=>import('./native-exams-view.mjs').then(m=>m.mountNativeExams));
const mountNativeAttendance=lazyNativeMount(()=>import('./native-attendance-view.mjs').then(m=>m.mountNativeAttendance));
const mountNativeGradeReport=lazyNativeMount(()=>import('./native-grade-report-view.mjs').then(m=>m.mountNativeGradeReport));
const mountNativeSubjectWorkspace=lazyNativeMount(()=>import('./native-subject-workspace.mjs').then(m=>m.mountNativeSubjectWorkspace));
const mountNativeStaff=lazyNativeMount(()=>import('./native-staff-view.mjs').then(m=>m.mountNativeStaff));
const mountNativeReviewWorkspace=lazyNativeMount(()=>import('./native-review-workspace.mjs').then(m=>m.mountNativeReviewWorkspace));
const mountNativePrimaryAssessment=lazyNativeMount(()=>import('./native-primary-assessment-view.mjs').then(m=>m.mountNativePrimaryAssessment));
const mountNativePage=lazyNativeMount(()=>import('./native-page-view.mjs').then(m=>m.mountNativePage));
const mountNativeSchoolAdmin=lazyNativeMount(()=>import('./native-school-admin-view.mjs').then(m=>m.mountNativeSchoolAdmin));
// Login and Home download little; each workspace module loads in the background
// right after sign-in. Once loaded it mounts synchronously exactly as before;
// a click before that shows the normal "opening" notice until it arrives.
function lazyNativeMount(load){
 let mount=null,pending=null;
 const warm=()=>pending??=load().then(m=>{mount=m;return m});
 const deferred=deferredNativeMount(warm);
 const fn=options=>mount?mount(options):deferred(options);
 fn.warm=warm;return fn;
}
let nativeViewsWarmed=false;
// While the user types credentials. The login screen itself comes first: it is ready sooner when it does not share
// a slow connection with these files (see dashboardConnect; the timer is for a connection that does not answer).
setTimeout(()=>warmNativeViews(),6000);
function warmNativeViews(){
 if(nativeViewsWarmed)return;nativeViewsWarmed=true;
 // Daily work first (Mark Entry, Teacher entry, reports); readiness is observable for acceptance tests.
 globalThis.__v47NativeViewsReady=Promise.allSettled([mountNativeMarksEntry,mountNativeTeacherAssignedClass,mountNativeGradeReport,mountNativeAttendance,mountNativePrimaryAssessment,mountNativeStudents,mountNativeReportView,mountNativeExams,mountNativeSubjectWorkspace,mountNativeStaff,mountNativeReviewWorkspace,mountNativeSchoolAdmin].map(mount=>mount.warm()));
}
// After sign-in: the files behind those views too, so that a first click does not wait for them.
let dailyModulesAsked=false;
function warmDailyWork(){
 warmNativeViews();
 if(verified?.role==='school_admin')void import('./native-page-view.mjs').then(m=>Promise.allSettled(['subject-manager.html','salary.html','accounts.html','certificate-make.html'].map(name=>m.preparePage(name)))).catch(()=>{});
 if(dailyModulesAsked)return;dailyModulesAsked=true;
 void globalThis.__v47NativeViewsReady.then(()=>{
  let urls=[];try{urls=JSON.parse($('dailyModules')?.textContent??'[]')}catch{}
  for(const href of urls){const link=document.createElement('link');link.rel='modulepreload';link.href=href;document.head.append(link)}
 });
}
const mountNativeRawDiagnostics=deferredNativeMount(()=>import('./native-raw-diagnostics-view.mjs').then(m=>m.mountNativeRawDiagnostics));
const mountNativeSchoolArchive=deferredNativeMount(()=>import('./native-school-archive-view.mjs').then(m=>m.mountNativeSchoolArchive));
const mountNativeOnlineResult=deferredNativeMount(()=>import('./native-online-result-view.mjs?v=6').then(m=>m.mountNativeOnlineResult));
const mountNativeIdCards=deferredNativeMount(()=>import('./native-id-cards-view.mjs').then(m=>m.mountNativeIdCards));
const mountNativeSchoolReport=deferredNativeMount(()=>import('./native-school-report-view.mjs').then(m=>m.mountNativeSchoolReport));
const mountNativeIemisImporter=deferredNativeMount(()=>import('./native-iemis-importer-view.mjs').then(m=>m.mountNativeIemisImporter));
const mountNativeSchoolBell=deferredNativeMount(()=>import('./school-bell-view.mjs').then(m=>m.mountNativeSchoolBell));
const NATIVE_ROUTES=new Map([['./school-bell.html',mountNativeSchoolBell],['./iemis-importer.html',mountNativeIemisImporter],['./iemis-mobile.html',mountNativeIemisImporter],['./id-cards.html',mountNativeIdCards],['./school-report.html',mountNativeSchoolReport],['./online-result-publish.html',mountNativeOnlineResult],['./school-admin.html',mountNativeSchoolAdmin],['./school-archive.html',mountNativeSchoolArchive],['./marks-preview.html',mountNativeRawDiagnostics],['./ledger-exceptions.html',mountNativeRawDiagnostics],['./computer-marks.html',mountNativeRawDiagnostics],['./primary-assessment.html',mountNativePrimaryAssessment],['./records.html',mountNativeReviewWorkspace],['./question-paper.html',mountNativeReviewWorkspace],['./teacher-draft-review.html',mountNativeReviewWorkspace],['./staff.html',mountNativeStaff],['./subjects.html',mountNativeSubjectWorkspace],['./assignments.html',mountNativeSubjectWorkspace],['./mark-ledger.html',mountNativeGradeReport],['./mark-entry-ledger.html',mountNativeGradeReport],['./grade-ledger.html',mountNativeGradeReport],['./grade-sheet.html',mountNativeGradeReport],['./attendance.html',mountNativeAttendance],['./exams.html',mountNativeExams],['./report-preview.html',mountNativeReportView],['./school-settings.html',mountNativeSchoolProfile],['./students.html',mountNativeStudents],['./marks-entry.html',mountNativeMarksEntry],['./teacher-assigned-class.html',mountNativeTeacherAssignedClass]].map(([path,mount])=>[new URL(path,location.href).pathname,mount]));
// Salary, Accounts and Subject Settings: their own page files, on this page's login.
const PAGE_FILES=new Set(['./salary.html','./accounts.html','./subject-manager.html','./certificate-make.html','./letters.html'].map(page=>new URL(page,location.href).pathname));
for(const path of PAGE_FILES)NATIVE_ROUTES.set(path,mountNativePage);
const $=id=>document.getElementById(id);
if(location.hash==='#diagnostics')document.body.classList.add('show-diagnostics');
function setMobileMenu(open){
 const sidebar=$('verifiedSidebar'),toggle=$('mobileMenuToggle'),workspaceToggle=$('moduleWorkspaceMenu'),expanded=String(open),label=open?'× Close':'☰ Menu';
 if(sidebar.classList.contains('mobile-menu-open')!==open)sidebar.classList.toggle('mobile-menu-open',open);
 if(toggle.getAttribute('aria-expanded')!==expanded)toggle.setAttribute('aria-expanded',expanded);
 if(workspaceToggle.getAttribute('aria-expanded')!==expanded)workspaceToggle.setAttribute('aria-expanded',expanded);
 if(toggle.textContent!==label)toggle.textContent=label;
}
$('mobileMenuToggle').onclick=()=>setMobileMenu($('mobileMenuToggle').getAttribute('aria-expanded')!=='true');
// Do not carry an open phone overlay through desktop/tablet rotation.
matchMedia('(max-width:700px)').addEventListener('change',event=>{if(!event.matches)setMobileMenu(false)});
$('verifiedSidebar').addEventListener('keydown',event=>{
 if(event.key==='Escape'&&$('mobileMenuToggle').getAttribute('aria-expanded')==='true'){
  setMobileMenu(false);$('mobileMenuToggle').focus();
 }
});
// Both menu toggles are inside the logical disclosure. Do not close on
// pointerdown before the workspace toggle's click gets a chance to close it.
document.addEventListener('pointerdown',event=>{if($('verifiedSidebar').classList.contains('mobile-menu-open')&&!$('verifiedSidebar').contains(event.target)&&!$('moduleWorkspaceMenu').contains(event.target))setMobileMenu(false)});
$('moduleWorkspaceMenu').addEventListener('keydown',event=>{if(event.key==='Escape'&&$('mobileMenuToggle').getAttribute('aria-expanded')==='true')setMobileMenu(false)});
let auth,authSdk,db,api,verified=null,busy=false,navigationRequest=0,lastActivity=Date.now(),pendingSessionRecovery=null;
const foregroundStatsGate=createForegroundStatsGate();
let systemTestRequest=0,systemTestReport=null,systemTestRunning=false;
let roleTestEpoch=0,roleTestReport=null;
// Presentation only; full JSON report remains unchanged.
function appendDiagnosticRow(container,row,role){
 const li=document.createElement('li');li.className='diagnostic-row';
 const header=document.createElement('div');header.className='diagnostic-row-head';
 const label=document.createElement('strong');label.textContent=({'teacher-assigned-class menu permission':role==='viewer'?'Teacher Draft Entry — Restricted':'Marks Entry','attendance menu permission':'Attendance','primary-assessment menu permission':'Assessment (Class 1–5)','question-paper menu permission':'Question Paper Resources','students menu permission':'Student Records','school-admin menu permission':'School Admin','marks-entry#settingsCreateArea menu permission':'Examination Settings','marks-entry menu permission':role==='viewer'?'Marks Entry — Read-only':'Marks Entry','staff menu permission':'Staff','subjects menu permission':'Subjects','mark-ledger menu permission':'Mark Ledger','grade-ledger menu permission':'Grade Ledger','grade-sheet menu permission':'Grade Sheet'})[row.label]??row.label;
 const status=document.createElement('span');status.className='diagnostic-status';status.dataset.status=row.status;status.textContent=row.status;
 const detail=document.createElement('p');detail.textContent=row.detail;header.append(label,status);li.append(header,detail);container.append(li);
}
function resetRoleTest(){roleTestEpoch++;roleTestReport=null;$('roleAcceptanceRun').disabled=false;$('roleAcceptanceDownload').disabled=true;$('roleAcceptanceResult').replaceChildren();$('roleAcceptanceStatus').textContent='';}
function resetSystemTest(){resetRoleTest();systemTestRequest++;systemTestReport=null;systemTestRunning=false;$('systemTestRun').disabled=false;$('systemTestDownload').disabled=true;$('systemTestResult').replaceChildren();$('systemTestStatus').textContent='';}

/* Same-origin trusted school modules inside the persistent dashboard shell.
   Child modules keep their own Firebase session, authorization, and write gates.
   No new browser storage, role, credential, or publication permission is introduced. */
let workspaceFrame=null,workspaceDestination=null,workspaceMember=null,workspaceTimer=null,workspaceResizeCleanup=null,workspaceNativeDispose=null;
// One-use display hint for the authorized Subject Settings route only.
let missingMarks=null,missingMarksOf=null;
const marksNavigationHints=new WeakMap(); // a teacher's class, subject and term, from the notice of missing marks
const classNavigationHints=new WeakMap(),classPageOnly=new WeakSet();
// Non-authoritative, one-click filter hints between the four native report tabs.
const reportNavigationHints=new WeakMap();
const reportRoute=path=>/\/(?:mark-entry-ledger|mark-ledger|grade-ledger|grade-sheet)\.html$/.test(path);
const workspace=$('moduleWorkspace');
function closeWorkspace({scroll=false}={}){
 const leaving=!workspace.hidden;
 navigationRequest++;
 workspaceNativeDispose?.();workspaceNativeDispose=null;
 clearTimeout(workspaceTimer);workspaceTimer=null;
 workspaceResizeCleanup?.();workspaceResizeCleanup=null;
 workspaceFrame?.remove();workspaceFrame=null;workspaceDestination=null;workspaceMember=null;
 workspace.hidden=true;document.body.classList.remove('module-workspace-open');setMobileMenu(false);
 if(leaving){missingMarks?.home();countNotices()}
 for(const link of document.querySelectorAll('[data-school-module][aria-current]'))link.removeAttribute('aria-current');
 if(scroll){window.scrollTo(0,0);if(verified)loadWorkWhenNear(verified);}
}
function workspaceLinkForURL(url,member){
 if(url.origin!==location.origin||url.searchParams.get('schoolId')!==member.schoolId)return null;
 const links=[...document.querySelectorAll('[data-school-module]')].filter(link=>{
  if(link.hasAttribute('data-post-release')||!modulePermitted(member,link))return false;
  const dest=new URL(link.getAttribute('href'),location.href);
  if(member.role==='teacher'&&dest.pathname.endsWith('/marks-entry.html')&&!dest.hash)dest.pathname=dest.pathname.replace(/marks-entry\.html$/,'teacher-assigned-class.html');
  if(dest.pathname!==url.pathname)return false;
  if(assignedSalaryRoute(member,link))return url.hash==='#staff';
  // A role-restricted hash must not be opened using a less-restricted root route.
  if(url.hash==='#settingsCreateArea'||url.hash==='#portfolioArea')return dest.hash===url.hash;
  return true;
 });
 return links.find(link=>new URL(link.getAttribute('href'),location.href).hash===url.hash)||links[0]||null;
}
function workspaceRouteAllowed(url,member){return !!workspaceLinkForURL(url,member);}
// Consume navigation hints only after verified login. The existing link handler
// rechecks membership, teacher duties, idle timeout and route permissions.
function openRequestedAcademicWorkspace(){
 const hint=readAcademicWorkspaceHint(location.href);
 if(!hint||!verified||auth?.currentUser?.uid!==verified.uid)return;
 const clean=new URL(location.href);
 for(const k of ['workspace','classId','term'])clean.searchParams.delete(k);
 history.replaceState(history.state,'',clean.href);
 const url=new URL('./'+hint.workspace,location.href);
 if(verified.role==='teacher'&&url.pathname.endsWith('/marks-entry.html')&&!url.hash)url.pathname=url.pathname.replace(/marks-entry\.html$/,'teacher-assigned-class.html');
 url.searchParams.set('schoolId',verified.schoolId);
 const link=workspaceLinkForURL(url,verified);
 if(!link){message('यो कार्यक्षेत्र खोल्ने अनुमति छैन।');return;}
 if(verified.role==='school_admin'&&url.hash==='#settingsCreateArea'&&hint.classId)classNavigationHints.set(link,hint.classId);
 if(reportRoute(url.pathname)&&hint.classId&&hint.term&&/^(?:[1-9]|1[012])$/.test(hint.classId))reportNavigationHints.set(link,{classId:hint.classId,term:hint.term});
 try{link.click();}finally{classNavigationHints.delete(link);reportNavigationHints.delete(link);}
}

// Never paint a standalone module's login form inside the authenticated shell.
// The iframe is revealed only after the child itself opens its verified work area.
// No authentication, Firestore permissions or standalone login logic is changed.
function waitForWorkspace(frame){
 clearTimeout(workspaceTimer);
 frame.style.visibility='hidden';frame.inert=true;frame.setAttribute('aria-hidden','true');
 $('moduleWorkspaceStatus').textContent='Loading…';
 workspaceTimer=setTimeout(()=>{
  if(workspaceFrame!==frame)return;
  frame.remove();workspaceFrame=null;workspaceDestination=null;workspaceMember=null;
  $('moduleWorkspaceStatus').textContent='कार्यक्षेत्र खुल्न सकेन। इन्टरनेट वा Login Session जाँच गरी मेनु फेरि थिच्नुहोस्।';
 },30000);
}
function revealWorkspace(frame){
 if(workspaceFrame!==frame)return;
 clearTimeout(workspaceTimer);workspaceTimer=null;
 frame.style.visibility='visible';frame.inert=false;frame.removeAttribute('aria-hidden');
 $('moduleWorkspaceStatus').textContent='';
}
// Keep the independently authorized module in the dashboard's single scroll surface.
function fitWorkspaceContent(child,frame){
 workspaceResizeCleanup?.();
 const win=frame.contentWindow;
 let raf=0,stopped=false,last=0;
 const measure=()=>{
  raf=0;if(stopped||workspaceFrame!==frame||frame.contentDocument!==child)return;
  const body=child.body;if(!body)return;
  const rect=body.getBoundingClientRect();
  let bottom=rect.height;
  for(const el of body.children){
   const css=win.getComputedStyle(el);
   if(css.display==='none'||css.position==='fixed'||css.position==='absolute')continue;
   bottom=Math.max(bottom,el.getBoundingClientRect().bottom-rect.top+(parseFloat(css.marginBottom)||0));
  }
  const height=Math.max(340,Math.ceil(bottom)+2);
  if(height!==last){last=height;frame.style.height=height+'px';}
 };
 const schedule=()=>{if(!stopped&&!raf)raf=window.requestAnimationFrame(measure);};
 const observer=new ResizeObserver(schedule);observer.observe(child.body);
 const main=child.querySelector('main');if(main)observer.observe(main);
 const mutation=new MutationObserver(schedule);mutation.observe(child.body,{subtree:true,childList:true,attributes:true,characterData:true});
 child.addEventListener('load',schedule,true);win.addEventListener('resize',schedule);
 child.fonts?.ready.then(schedule).catch(()=>{});
 const dispose=()=>{if(stopped)return;stopped=true;observer.disconnect();mutation.disconnect();child.removeEventListener('load',schedule,true);win.removeEventListener('resize',schedule);if(raf)window.cancelAnimationFrame(raf);};
 workspaceResizeCleanup=dispose;win.addEventListener('pagehide',dispose,{once:true});schedule();
}
function refineEmbeddedModule(child,url,frame,member){
 const style=child.createElement('style');
 style.textContent='@media screen{html,body{height:auto!important;min-height:0!important;overflow:visible!important}main{max-width:none!important;width:auto!important;min-height:0!important;box-sizing:border-box;padding:12px!important}body{margin:0!important;background:transparent!important}main>h1,main>header>h1{font-size:18px}section[data-shell-auth-verified]{display:none!important}.accounting-sidebar,#salaryNavToggle,#salarySubmenu{display:none!important}.accounting-shell{display:block!important}#accountingWorkspace:not([hidden]){display:block!important}#accountingWorkspace>*{min-width:0}body>header>a[href="../index.html"]{display:none}}';
 child.head.append(style);
 // The persistent dashboard supplies the page title and Home navigation.
 // Keep each module's identity/status, warnings, form headings, print layout and
 // independently authorized controls; hide only duplicate standalone chrome.
 const chrome=child.createElement('style');
 chrome.textContent='@media screen{body{padding:0!important;max-width:none!important;width:auto!important}main{padding:4px 0 12px!important;margin:0!important}main>h1,main>header>h1{display:none!important}main>header{margin:0 0 8px!important;padding:6px 8px!important;background:transparent!important;color:inherit!important;border:0!important;box-shadow:none!important}main>header:has(>h1):not(:has(>p,>div,>button,>section)){display:none!important}main>p[data-shell-home-only],main>header>a[data-shell-home-only]{display:none!important}}';
 child.head.append(chrome);
 const desktop=child.createElement('style');desktop.textContent=desktopLayoutStyle;child.head.append(desktop);
 for(const link of child.querySelectorAll('main>header>a[href],main>p>a[href]')){
  const destination=new URL(link.href);
  if(destination.origin!==location.origin||!(destination.pathname===new URL('./index.html',location.href).pathname||destination.pathname===new URL('./',location.href).pathname))continue;
  if(link.parentElement.tagName==='HEADER')link.setAttribute('data-shell-home-only','');
  else if(link.parentElement.children.length===1&&link.parentElement.textContent.trim()===link.textContent.trim())link.parentElement.setAttribute('data-shell-home-only','');
 }
 const password=child.getElementById('password'),panel=password?.closest('section');
 const file=url.pathname.split('/').at(-1);
 const readiness={
  'students.html':'recordsArea','staff.html':'records','attendance.html':'work',
  'school-settings.html':'settings','exams.html':'work','marks-entry.html':'work',
  'teacher-assigned-class.html':'work','subjects.html':'catalogWork','records.html':'recordsArea',
  'assignments.html':'work','report-preview.html':'report','teacher-draft-review.html':'reviewArea',
  'subject-manager.html':'app','computer-marks.html':'work','marks-preview.html':'work','ledger-exceptions.html':'work',
  'mark-ledger.html':'reportArea','mark-entry-ledger.html':'reportArea','grade-ledger.html':'reportArea',
  'grade-sheet.html':'reportArea','school-admin.html':'schoolArea',
  'primary-assessment.html':'referenceArea','school-archive.html':'certificates','question-paper.html':'resourceArea',
  'dashboard-preview.html':'accountingWorkspace','salary-setup-preview.html':'accountingWorkspace','salary.html':'salaryWork','accounts.html':'accountsWork'
 };
 const ready=child.getElementById(readiness[file]??'');
 if(!ready){$('moduleWorkspaceStatus').textContent='यो कार्यक्षेत्रको प्रमाणीकरण स्थिति उपलब्ध छैन। Home बाट फर्कनुहोस्।';return;}
 const sync=()=>{
  if(workspaceFrame!==frame)return;
  if(verified!==member||auth?.currentUser?.uid!==member.uid){closeWorkspace();return;}
  const authorized=!ready.hidden&&!ready.inert;
  // Do not infer verification from login-button state, a remembered ID or parent role.
  if(panel)panel.toggleAttribute('data-shell-auth-verified',authorized);
  if(authorized&&frame.style.visibility!=='visible')fitWorkspaceContent(child,frame);
  if(authorized)revealWorkspace(frame);
  else if(frame.style.visibility!=='hidden')waitForWorkspace(frame);
 };
 const observer=new MutationObserver(sync);observer.observe(ready,{attributes:true,attributeFilter:['hidden','inert']});sync();
 frame.contentWindow.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
}
function workspaceActiveLink(link){
 for(const item of document.querySelectorAll('[data-school-module][aria-current]'))item.removeAttribute('aria-current');
 link.setAttribute('aria-current','page');
 const sidebarLink=[...$('schoolModuleNavigation').querySelectorAll('[data-school-module]')].find(a=>a.getAttribute('href')===link.getAttribute('href'));
 if(sidebarLink){
  sidebarLink.setAttribute('aria-current','page');
  // Match the V46 accordion: the selected topic stays expanded.
  const nav=$('schoolModuleNavigation');
  for(const group of nav.querySelectorAll(':scope > details'))group.open=group.contains(sidebarLink);
  for(let el=sidebarLink.parentElement;el&&el!==nav;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
 }
 const label=sidebarLink||link;
 // Join the English and Nepali parts of a menu label with a space ("Cash & Bank Book बैंक नगदी किताब").
 const labelText=node=>[...node.childNodes].map(n=>n.nodeType===3?n.textContent:labelText(n)).join(' ');
 $('moduleWorkspaceTitle').toggleAttribute('data-keep-nepali',!!label.closest('#salaryMenu,#accountingMenu,#lettersMenu')); // these are worked in Nepali
 $('moduleWorkspaceTitle').textContent=labelText(label.querySelector('strong')||label).trim().replace(/\s+/g,' ').slice(0,120);
}
function showWorkspace(destination,link,member,{authorization}={}){
 if(verified!==member||!workspaceRouteAllowed(destination,member))throw Error('Invalid school workspace route');
 workspaceActiveLink(link);stopWorkObserver();missingMarks?.close();bell.close();workspace.hidden=false;document.body.classList.add('module-workspace-open');setMobileMenu(false);
 $('moduleWorkspaceStatus').textContent='Loading…';
 const previous=workspaceDestination;workspaceDestination=destination;workspaceMember=member;
 // V46-style native render: this reviewed route swaps the main work area
 // synchronously and reuses the established Firebase connection. No iframe.
 // Another menu entry of the page already open keeps that page, its data and anything typed.
 if(previous?.pathname===destination.pathname&&previous.search===destination.search&&workspaceNativeDispose?.openHash?.(destination.hash)===true){
  workspaceDestination=previous;$('moduleWorkspaceStatus').textContent='';window.scrollTo(0,0);return;
 }
 workspaceNativeDispose?.();workspaceNativeDispose=null;pageReads??=createVerifiedReads({api,onWrite:()=>{verifiedAt=0}});pageReads.clear();
 const nativeMount=NATIVE_ROUTES.get(destination.pathname);
 if(nativeMount){
  clearTimeout(workspaceTimer);workspaceTimer=null;
  workspaceResizeCleanup?.();workspaceResizeCleanup=null;
  workspaceFrame?.remove();workspaceFrame=null;
  const host=$('moduleWorkspaceFrameHost');
  const isCurrent=()=>verified===member&&auth?.currentUser?.uid===member.uid&&workspaceDestination===destination&&!workspace.hidden;
  workspaceNativeDispose=nativeMount({host,connection:{auth,authSdk,db,api:pageReads.api},member,isCurrent,authorization,destination,navigate:next=>{
   if(!isCurrent())return;
   const selected=workspaceLinkForURL(next,member);
   if(!selected){$('moduleWorkspaceStatus').textContent='यो कार्यक्षेत्र खोल्ने अनुमति छैन।';return;}
   const klass=next.searchParams.get('classId');
   if(member.role==='school_admin'&&destination.pathname.endsWith('/subjects.html')&&next.pathname.endsWith('/marks-entry.html')&&next.hash==='#settingsCreateArea'&&/^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test(klass??'')){
    classNavigationHints.set(selected,klass);
   }
   // Students > Optional Subjects opens the table of that class.
   if(member.role==='school_admin'&&destination.pathname.endsWith('/students.html')&&next.pathname.endsWith('/subject-manager.html')&&/^(?:9|1[012])$/.test(klass??''))classNavigationHints.set(selected,klass);
   // Subject Management > Choose by Stream opens Assessment Settings on that class.
   if(member.role==='school_admin'&&destination.pathname.endsWith('/subjects.html')&&next.pathname.endsWith('/subject-manager.html')&&/^(?:9|1[012])$/.test(klass??'')){classNavigationHints.set(selected,klass);classPageOnly.add(selected)}
   const fromNebReport=member.role==='school_admin'&&destination.pathname.endsWith('/report-preview.html')&&next.pathname.endsWith('/grade-ledger.html')&&['11','12'].includes(klass);
   if((reportRoute(destination.pathname)||fromNebReport)&&reportRoute(next.pathname)){
    const term=next.searchParams.get('term');
    if(/^(?:[1-9]|1[012])$/.test(klass??'')&&['1st','2nd','3rd','final'].includes(term))reportNavigationHints.set(selected,{classId:klass,term});
   }
   try{selected.click();}finally{classNavigationHints.delete(selected);classPageOnly.delete(selected);reportNavigationHints.delete(selected);}
  }});
  const disposeNative=workspaceNativeDispose,disposePresentation=installNativeAcademicPresentation({host,pathname:destination.pathname});
  const close=()=>{disposePresentation();disposeNative?.()};
  close.mayLeave=()=>disposeNative?.mayLeave?.()!==false;close.openHash=disposeNative?.openHash;workspaceNativeDispose=close;
  $('moduleWorkspaceStatus').textContent='';
  window.scrollTo(0,0);return;
 }
 // Finance and assessment submenu anchors retain a single loaded module and its form state.
 if(workspaceFrame&&previous?.pathname===destination.pathname&&previous.search===destination.search){
  try{if(workspaceFrame.contentWindow.location.pathname===destination.pathname){workspaceFrame.contentWindow.location.hash=destination.hash;if(workspaceFrame.style.visibility==='visible')$('moduleWorkspaceStatus').textContent='';return;}}catch{}
 }
 workspaceResizeCleanup?.();workspaceResizeCleanup=null;
 workspaceFrame?.remove();
 const frame=document.createElement('iframe');workspaceFrame=frame;frame.id='moduleWorkspaceFrame';
 frame.title='Verified school module';frame.setAttribute('sandbox','allow-same-origin allow-scripts allow-forms allow-downloads allow-modals allow-popups');
 frame.referrerPolicy='same-origin';waitForWorkspace(frame);
 frame.addEventListener('load',()=>{
  if(workspaceFrame!==frame)return;
  if(verified!==member||auth?.currentUser?.uid!==member.uid)return closeWorkspace();
  try{
   const url=new URL(frame.contentWindow.location.href);
   if(url.href==='about:blank')return;
   if(url.origin===location.origin&&(url.pathname===new URL('./index.html',location.href).pathname||url.pathname===new URL('./',location.href).pathname)){closeWorkspace({scroll:true});return;}
   if(!workspaceRouteAllowed(url,member)){closeWorkspace({scroll:true});message('यो कार्यक्षेत्र खोल्ने अनुमति छैन।');return;}
   workspaceDestination=url;
   const child=frame.contentDocument;
   refineEmbeddedModule(child,url,frame,member);
   // Keep existing standalone module links functional without losing the shell.
   child.addEventListener('click',async event=>{
    const target=event.target?.closest?.('a[href],button');
    if(!target)return;
    if(target.id==='logout'||target.id==='dashboardLogout'||target.id==='sidebarLogout'){
     if(target.disabled)return;
     event.preventDefault();event.stopImmediatePropagation();$('dashboardLogout').click();return;
    }
    if(target.tagName!=='A'||target.hasAttribute('download'))return;
    const next=new URL(target.href);
    if(next.origin!==location.origin||next.protocol!==location.protocol)return;
    if(next.pathname===new URL('./index.html',location.href).pathname||next.pathname===new URL('./',location.href).pathname){event.preventDefault();closeWorkspace({scroll:true});return;}
    if(!next.searchParams.has('schoolId'))next.searchParams.set('schoolId',member.schoolId);
    // Same-origin school topics may never create a second tab or change
    // school scope, even if a standalone link has target=_blank.
    event.preventDefault();
    if(!workspaceRouteAllowed(next,member)){$('moduleWorkspaceStatus').textContent='यो कार्यक्षेत्र खोल्ने अनुमति छैन।';return;}
    try{
     if(await expireIdle()||workspaceFrame!==frame||verified!==member)return;
     const session=await verifySchoolSession({schoolId:member.schoolId,uid:member.uid,readDocument});
     if(workspaceFrame!==frame||verified!==member||auth?.currentUser?.uid!==member.uid)return;
     if(session.role!==member.role)throw Error('School membership changed');
     if(member.role==='teacher')member.duties=await currentTeacherDuties(member);
     if(workspaceFrame!==frame||verified!==member||auth?.currentUser?.uid!==member.uid)return;
     const selected=workspaceLinkForURL(next,member);
     if(!selected)throw Error('Module assignment changed');
     if(next.pathname===url.pathname&&next.search===url.search){
      // Preserve the form on an authorized in-module anchor. A hash-only
      // control is not a new page and must not destroy unsaved input.
      frame.contentWindow.location.hash=next.hash;
      if(next.hash)frame.contentDocument.getElementById(next.hash.slice(1))?.scrollIntoView({block:'start'});
      workspaceDestination=next;
      if(new URL(selected.getAttribute('href'),location.href).hash===next.hash)workspaceActiveLink(selected);
      return;
     }
     showWorkspace(next,selected,member);
    }catch{if(workspaceFrame===frame){closeWorkspace({scroll:true});message('विद्यालयको अनुमति पुनः प्रमाणित गर्नुहोस्।');}}
   },true);
   const activity=()=>{if(verified===member&&touchSchoolActivity()){lastActivity=Date.now();}else void expireIdle();};
   child.addEventListener('pointerdown',activity,{capture:true,passive:true});
   child.addEventListener('keydown',activity,{capture:true,passive:true});
  }catch{closeWorkspace({scroll:true});message('कार्य क्षेत्र खोल्न मिलेन। फेरि प्रयास गर्नुहोस्।');}
 });
 frame.src=destination.href;$('moduleWorkspaceFrameHost').replaceChildren(frame);
 window.scrollTo(0,0);
}
const mayLeaveWorkspace=()=>workspaceNativeDispose?.mayLeave?.()!==false;
$('moduleWorkspaceHome').onclick=()=>{if(mayLeaveWorkspace())closeWorkspace({scroll:true})};
$('moduleWorkspaceMenu').onclick=()=>{if(matchMedia('(max-width:700px)').matches)setMobileMenu(!$('verifiedSidebar').classList.contains('mobile-menu-open'));else $('verifiedSidebar').scrollIntoView({block:'start'});};
document.querySelector('.portal-home').addEventListener('click',event=>{event.preventDefault();if(mayLeaveWorkspace())closeWorkspace({scroll:true});});
$('verifiedSidebar').querySelector('a[href="#dashboardHelp"]').addEventListener('click',event=>{if(workspace.hidden)return;event.preventDefault();if(!mayLeaveWorkspace())return;closeWorkspace();const help=$('dashboardHelp');help.open=true;help.scrollIntoView({block:'start'});});

const activityGate=createActivityGate();
// Teacher only: marks still to be entered, on Home and in a box that comes back until they are done.
function followMissingMarks(){
 const member=verified?.role==='teacher'?verified:null;
 if(missingMarksOf===member)return;
 missingMarks?.stop();missingMarks=null;missingMarksOf=member;
 if(!member)return;
 const isCurrent=()=>verified===member&&missingMarksOf===member&&auth?.currentUser?.uid===member.uid;
 void import('./teacher-missing-marks.mjs').then(({loadMissingMarks,mountMissingMarks})=>{
  if(!isCurrent())return;
  missingMarks=mountMissingMarks({doc:document,after:document.querySelector('.dashboard-welcome'),isCurrent,
   load:()=>loadMissingMarks({schoolId:member.schoolId,duties:member.duties,readDocument,assertSession:()=>{if(!isCurrent())throw Error('School session changed')}}),
   // Never over Marks Entry, where the work is being done, nor while something is being typed.
   mayShow:()=>{
    if(Date.now()-lastActivity>=MAX_IDLE_MS||!workspace.hidden&&workspaceDestination?.pathname.endsWith('/teacher-assigned-class.html'))return false;
    let field=document.activeElement;while(field?.shadowRoot?.activeElement)field=field.shadowRoot.activeElement;
    return !field?.matches?.('input,select,textarea,iframe,[contenteditable]');
   },
   changed:terms=>{noticesOf=member;bell.set(teacherNotices(terms))},open:openMissingMarks});
 }).catch(()=>{if(missingMarksOf===member)missingMarksOf=null});
}
let autoWork=false,homeRosters=null;
let activityRequest=0,workRequest=0,workSession=null,sessionStartedAt=null,workObserver=null;
function stopWorkObserver(){workObserver?.disconnect();workObserver=null;}
function loadWorkWhenNear(selected){
 if(selected.role!=='school_admin'||workSession===selected||workObserver)return;
 const start=()=>{if(verified!==selected||auth?.currentUser?.uid!==selected.uid||workSession===selected)return;stopWorkObserver();autoWork=true;try{$('progressLoad').click()}finally{autoWork=false}};
 if(typeof IntersectionObserver!=='function'){start();return;}
 // Prefetch as the detailed work section approaches the viewport; skip expensive reads if the user opens a module first.
 workObserver=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))start();},{rootMargin:'250px'});
 workObserver.observe($('schoolWorkProgress'));
}
async function noteDashboardActivity(){
 const selected=verified;
 if(!selected||!activityGate.claim({schoolId:selected.schoolId,uid:selected.uid,now:Date.now(),visible:!document.hidden}))return;
 const check=()=>{if(verified!==selected||auth?.currentUser?.uid!==selected.uid)throw Error('School session changed')};
 try{await recordDashboardActivity({db,api,actor:{...selected,active:true},assertSession:check})}catch{/* telemetry must never block academic modules; rate-limit denies duplicate tabs */}
}
async function showRecentActivity(){
 const selected=verified,request=++activityRequest,section=$('recentActivityCard');
 section.hidden=selected?.role!=='school_admin';$('recentActivityCount').textContent='—';
 if(section.hidden)return;
 const check=()=>{if(request!==activityRequest||verified!==selected||auth?.currentUser?.uid!==selected.uid)throw Error('Session changed')};
 try{const count=await readRecentDashboardActivity({db,api,actor:{...selected,active:true},assertSession:check});check();$('recentActivityCount').textContent=String(count)}catch{/* no fabricated zero */}
}
const MAX_IDLE_MS=60*60*1000;
const SCHOOL_SELECTION_KEY='smss-v47-dashboard-school';
// A device preference only. Never store a password, UID, role or authority here.
const REMEMBERED_SCHOOL_KEY='smss-v47-remembered-school-id';
function readRememberedSchool(){
 try{const value=localStorage.getItem(REMEMBERED_SCHOOL_KEY);return value?validateSchoolId(value):null}catch{return null}
}
// Cached school name/address only, never a credential or authorization source.
const LOGIN_SCHOOL_LABEL_KEY='smss-v47-last-verified-school-label';
const loginProfileFields={loginSchoolName:'nameEnglish',loginSchoolNameNe:'nameNepali',loginSchoolAddress:'addressEnglish',loginSchoolAddressNe:'addressNepali'};
function displayRememberedSchoolLabel(sid){
 let data=null;
 try{const saved=JSON.parse(localStorage.getItem(LOGIN_SCHOOL_LABEL_KEY)||'null');if(sid&&saved?.schoolId===sid)data=saved}catch{}
 for(const [id,key] of Object.entries(loginProfileFields))$(id).textContent=typeof data?.[key]==='string'?data[key].slice(0,200):'';
 $('loginSchoolIdentity').hidden=!data||!Object.values(loginProfileFields).some(key=>typeof data[key]==='string'&&data[key].trim());
}
const schoolBranding=installSchoolBranding(document,{isSignedIn:()=>!!verified});
function showRememberedSchool(sid){
 publicResult?.reset();
 schoolBranding.select(sid);
 displayRememberedSchoolLabel(sid);
 $('dashboardSchool').value=sid??'';
 $('dashboardSchoolField').hidden=!!sid;
 $('rememberedSchool').hidden=!sid;
 $('rememberedSchoolId').textContent=sid??'';
}
function rememberVerifiedSchool(sid){
 validateSchoolId(sid);
 try{
  localStorage.setItem(REMEMBERED_SCHOOL_KEY,sid);
  if(verified?.schoolId===sid&&verified.profile){
   const label={schoolId:sid};
   for(const key of Object.values(loginProfileFields))label[key]=String(verified.profile[key]??'').slice(0,200);
   localStorage.setItem(LOGIN_SCHOOL_LABEL_KEY,JSON.stringify(label));
  }
 }catch{/* optional display preference; login must still work */}
 showRememberedSchool(sid);
}
$('changeSchool').onclick=()=>{
 if(busy||verified)return;
 pendingSessionRecovery=null;$('dashboardRetrySession').hidden=true;sessionStorage.removeItem(SCHOOL_SELECTION_KEY);
 try{localStorage.removeItem(REMEMBERED_SCHOOL_KEY);localStorage.removeItem(LOGIN_SCHOOL_LABEL_KEY)}catch{}
 showRememberedSchool(null);
 $('dashboardEmail').value='';$('dashboardPassword').value='';
 $('dashboardSchool').focus();message('अर्को विद्यालयको IEMIS ID राख्नुहोस्।');
};
// Preserve a school ID typed while the initial module graph was still loading.
const earlySchool=$('dashboardSchool').value.trim();
if(earlySchool){showRememberedSchool(null);$('dashboardSchool').value=earlySchool;}else showRememberedSchool(readRememberedSchool());
const moduleAccess=link=>link.dataset.requiredRole==='school_admin'?'school-admin':link.dataset.requiredRole==='teacher'?'teacher':link.dataset.requiredRole===undefined?'module':'unsupported';
// The newest server answer for the school and member records; a menu click hands them on to the page it opens.
const lastReads=new Map();
let pageReads=null;
// When the School Admin's own membership was last confirmed by the server. A menu click soon after that
// opens the page at once and confirms again at the same time: a refusal closes the page, and Firestore
// Rules decide every read and write in between. Any write ends it.
const RECENT_CHECK_MS=5*60*1000;
let verifiedAt=0;
const readDocument=async path=>{
 const uid=auth?.currentUser?.uid;
 const isCurrent=()=>!!uid&&auth?.currentUser?.uid===uid;
 const snap=await retrySchoolRead(()=>api.getDocFromServer(api.doc(db,...path.split('/'))),{isCurrent});
 if(!isCurrent())throw Error('School session changed');
 if(/^schools\/[^/]+(?:\/members\/[^/]+)?$/.test(path))lastReads.set(path,snap);
 return snap.exists()?snap.data():null;
};
// After sign-in: school, membership and School Profile are asked for together, each once.
async function openVerifiedSchool(schoolId,uid){
 const settings=readDocument('schools/'+schoolId+'/school_settings/profile');settings.catch(()=>{});
 let school=null;const home='schools/'+schoolId;
 const session=await verifySchoolSession({schoolId,uid,readDocument:async path=>{const data=await readDocument(path);if(path===home)school=data;return data}});
 if(auth.currentUser?.uid!==uid||school?.active!==true)throw Error('School session changed');
 verifiedAt=Date.now();
 return {session,label:verifiedSchoolLabel(schoolId,String(school.name??schoolId),await settings)};
}
function verifiedSchoolLabel(schoolId,registryName,settings){
 if(settings&&settings.schoolId!==schoolId)throw new Error('Cross-school profile rejected');
 const profile=schoolProfileView(settings,registryName);
 return {profile,label:[profile.nameEnglish,profile.nameNepali,profile.addressEnglish,profile.addressNepali].filter(Boolean).join(' · '),map:schoolSatelliteMapLinks({schoolId,profile})};
}
function message(value){$('dashboardStatus').textContent=value;if(!verified)$('loginProgress').textContent=value;}
function loginProgress(label,description){$('dashboardLogin').textContent=label;$('dashboardLoginForm').setAttribute('aria-busy','true');message(description);}
function finishLoginProgress(){const button=$('dashboardLogin');button.disabled=!auth;button.textContent=auth?'Login':'Connection unavailable';$('dashboardLoginForm').setAttribute('aria-busy','false');}
let bannerSession=null;
function resetBanner(){const img=$('dashboardWelcomePhoto');img.hidden=true;img.removeAttribute('src');bannerSession=null;}
async function loadSchoolBanner(selected){
 if(!selected||bannerSession===selected)return;
 bannerSession=selected;
 const current=()=>verified===selected&&auth?.currentUser?.uid===selected.uid;
 try{
  const base='schools/'+selected.schoolId;
  // Home shows only the first of the Admin's five photos; earlier pictures only until one is saved.
  const own=await schoolBranding.banner(selected.schoolId).catch(()=>null);if(!current())return;
  const branding=own===null?await readDocument(base+'/school_public_branding/main'):null;if(!current())return;
  let src=own===null?schoolBannerPhoto(selected.schoolId,[branding]):own;
  if(own===null&&!src){const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',selected.schoolId,'school_gallery'),api.limit(21)));if(!current())return;if(snap.size<=20)src=schoolBannerPhoto(selected.schoolId,snap.docs.map(d=>d.data()));}
  if(own===null&&!src){const settings=await readDocument(base+'/school_settings/main');if(!current())return;src=schoolBannerPhoto(selected.schoolId,[settings]);}
  const live=await verifySchoolSession({schoolId:selected.schoolId,uid:selected.uid,readDocument});
  if(!current()||live.role!==selected.role||!src)return;
  const img=$('dashboardWelcomePhoto');img.onerror=()=>{if(current()){img.hidden=true;img.removeAttribute('src')}};img.src=src;img.hidden=false;
 }catch{/* Missing, denied, invalid or oversized branding: keep approved gradient. */}
}
async function currentTeacherDuties({uid,schoolId,role}){
 if(role!=='teacher')return null;
 const assertSession=()=>{if(auth?.currentUser?.uid!==uid)throw Error('Teacher session changed')};
 try{
  const duties=await readTeacherDashboardDuties({db,api,schoolId,uid,assertSession});
  const membership=await verifySchoolSession({schoolId,uid,readDocument});
  assertSession();
  if(membership.role!=='teacher')throw Error('Teacher role changed');
  return duties;
 }catch{return []}
}
const salaryStaffHref='./accounting/salary-setup-preview.html#staff';
const assignedSalaryRoute=(member,link)=>salaryAssignmentAllows(member,link.getAttribute('href'));
const modulePermitted=(member,link)=>assignedSalaryRoute(member,link)||(schoolDashboardAccess(member.role,moduleAccess(link))&&teacherLinkAllowed(member,link));
async function currentSalaryDraftAssignment({uid,schoolId,role}){
 if(role!=='teacher')return false;
 try{const {readSalaryDraftAssignment}=await import('./accounting/finance-hosted-salary-draft-access.mjs');await readSalaryDraftAssignment({schoolId,uid,currentUid:()=>auth?.currentUser?.uid,readDocument});return auth?.currentUser?.uid===uid;}catch{return false;}
}
// V46-style greeting: the name of the person who is logged in, in the greeting and beside the bell.
const knownPeople=new Map(); // school|uid -> {name, certain}
function showPerson(member,person){
 const name=person?.name??'';
 $('dashboardGreeting').textContent=!member?'':name?'नमस्ते '+name+' ज्यू, परीक्षा पोर्टलमा स्वागत छ।':'नमस्ते, परीक्षा पोर्टलमा स्वागत छ।';
 $('dashboardUserName').textContent=name;$('dashboardAvatar').textContent=firstLetter(name)||'●';
 $('dashboardAddName').hidden=!(member?.role==='school_admin'&&person&&!person.certain);
}
async function greetPerson(member){
 const key=member.schoolId+'|'+member.uid,user=auth?.currentUser?.uid===member.uid?auth.currentUser:null,given=realName(user?.displayName,user?.email);
 showPerson(member,given?{name:given,certain:true}:knownPeople.get(key));
 if(given||knownPeople.has(key)||!user||!db||!api)return;
 knownPeople.set(key,null);
 try{
  const staff=api.collection(db,'schools',member.schoolId,'staff');
  const person=await signedInName({member,user,readDocument,find:async(field,value)=>(await api.getDocs(api.query(staff,api.where(field,'==',value),api.limit(2)))).docs.map(d=>({...d.data(),id:d.id}))});
  if(auth?.currentUser?.uid!==member.uid){knownPeople.delete(key);return}
  knownPeople.set(key,person);if(verified?.uid===member.uid&&verified.schoolId===member.schoolId)showPerson(verified,person);
  if(member.role==='school_admin')setTimeout(()=>void shareKnownNames(member).catch(()=>{}),8000);
 }catch{knownPeople.delete(key)}
}
// Teachers cannot read the V46 role records that hold their names. The School Admin's login keeps those names, and nothing else, where the greeting finds them.
async function shareKnownNames(member){
 const check=()=>{if(verified?.uid!==member.uid||verified.schoolId!==member.schoolId||verified.role!=='school_admin'||auth?.currentUser?.uid!==member.uid)throw Error('School session changed')};
 check();const {schoolId}=member,all=async(name,most)=>(await api.getDocs(api.query(api.collection(db,'schools',schoolId,name),api.limit(most)))).docs.map(d=>({...d.data(),id:d.id}));
 const [staff,roles]=await Promise.all([all('staff',5000),all('user_roles',500)]);check();
 const known=knownNames({staff,roles,schoolId}),ref=api.doc(db,'schools',schoolId,'school_settings',OWN_NAMES),same=old=>JSON.stringify(Object.entries(old??{}).sort(([a],[b])=>a<b?-1:1))===JSON.stringify(Object.entries(known));
 await api.runTransaction(db,async tx=>{const found=await tx.get(ref),old=found.exists()?found.data():{};check();if(!same(old.known))tx.set(ref,{...old,schoolId,known})});
}
$('dashboardAddName').onclick=()=>{
 const member=verified;if(member?.role!=='school_admin')return;
 const box=document.createElement('dialog'),form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input'),say=document.createElement('p'),save=document.createElement('button'),cancel=document.createElement('button');
 box.id='ownNameDialog';box.setAttribute('aria-label','Your Name');label.textContent='Your Name';input.maxLength=100;input.required=true;input.autocomplete='name';input.id='ownName';label.append(input);say.setAttribute('role','status');save.textContent='Save';cancel.type='button';cancel.textContent='Cancel';
 form.append(label,say,save,cancel);box.append(form);document.body.append(box);cancel.onclick=()=>box.close();box.onclose=()=>box.remove();
 form.onsubmit=async event=>{
  event.preventDefault();const name=realName(input.value,auth?.currentUser?.email);if(!name){say.textContent='Email होइन, आफ्नो पूरा नाम लेख्नुहोस्।';return}save.disabled=true;
  const check=()=>{if(verified!==member||auth?.currentUser?.uid!==member.uid)throw Error('School session changed')};
  try{
   const ref=api.doc(db,'schools',member.schoolId,'school_settings',OWN_NAMES);
   await api.runTransaction(db,async tx=>{const old=await tx.get(ref);check();const kept=old.exists()?old.data():{};tx.set(ref,{...kept,schoolId:member.schoolId,names:{...kept.names,[member.uid]:name}})});
   check();knownPeople.set(member.schoolId+'|'+member.uid,{name,certain:true});showPerson(member,{name,certain:true});box.close();
  }catch(error){say.textContent='नाम सेभ भएन। '+neError(error);save.disabled=false}
 };
 box.showModal();
};
// The bell. The School Admin's count is made once Home has loaded, and again when Home is opened after ten minutes.
const NOTICE_AGE_MS=10*60*1000;
let noticesOf=null,noticesAt=0,noticeTimer=null;
const bell=mountNoticeBell({doc:document,bell:$('dashboardBell'),badge:$('dashboardBellCount'),
 extra:()=>{const plan=$('schoolPlanNotice');return plan?[{title:'School Plan',detail:plan.textContent}]:[]},
 open:({classId,subjectId,term})=>{
  if(verified?.role==='teacher'){openMissingMarks({classId,subjectId,term});return}
  $('progressClass').value=classId;$('progressTerm').value=term;resetWorkProgress();stopWorkObserver();$('progressLoad').click();$('schoolWorkProgress').scrollIntoView({block:'start'});
 }});
const openMissingMarks=({classId,subjectId,term})=>{const link=$('sidebarMarksEntry');marksNavigationHints.set(link,{classId,subjectId,term});try{link.click()}finally{marksNavigationHints.delete(link)}};
function countNotices(){
 const member=verified?.role==='school_admin'?verified:null;
 if(noticesOf&&(noticesOf.uid!==verified?.uid||noticesOf.schoolId!==verified?.schoolId)){noticesOf=null;noticesAt=0;bell.reset()}
 if(!member||noticeTimer||Date.now()-noticesAt<NOTICE_AGE_MS)return;
 noticesOf=member;
 noticeTimer=setTimeout(async()=>{
  const at=Date.now(),same=()=>verified?.role==='school_admin'&&verified.uid===member.uid&&verified.schoolId===member.schoolId&&auth?.currentUser?.uid===member.uid;
  try{
   if(!same()||document.hidden||!workspace.hidden)return;noticesAt=at;
   const list=async name=>{const snap=await api.getDocs(api.query(api.collection(db,'schools',member.schoolId,name),api.limit(3001)));if(snap.size>3000)throw Error('Inventory cap');return snap.docs.map(d=>({...d.data(),id:d.id}))};
   const found=await loadSchoolNotices({schoolId:member.schoolId,readDocument,list,assertSession:()=>{if(!same())throw Error('School session changed')}});
   if(same())bell.set(found);
  }catch{if(same()&&noticesAt===at)noticesAt=Date.now()-NOTICE_AGE_MS+60_000}/* no number rather than a wrong one */finally{noticeTimer=null}
 },2500);
}
function teacherLinkAllowed(member,link){
 return member.role!=='teacher'||teacherRouteAllowed(link.getAttribute('href'),member.duties);
}
// Weekday, date and tithi in the middle of the top banner; made anew after midnight.
function showToday(){
 const place=$('dashboardToday'),day=verified?nepaliDay():null,text=!verified?[]:day?[day.weekday+', '+day.date,'तिथि: '+day.tithi]:[nepalGregorianDate()+' A.D.'];
 if(place.textContent===text.join(''))return;
 place.replaceChildren(...text.map((t,i)=>{const e=document.createElement(i?'small':'strong');e.textContent=t;return e}));
}
setInterval(()=>{if(verified&&!document.hidden)showToday()},60_000);
mountThemeChoice();
document.addEventListener('visibilitychange',()=>{if(verified&&!document.hidden)showToday()});
function lock(){
 const signedIn=!!verified;
 if(!signedIn){setMobileMenu(false);resetBanner()}else void loadSchoolBanner(verified);
 if(signedIn)warmDailyWork();
 followMissingMarks();
 for(const id of ['verifiedSidebar','verifiedOverview','verifiedDashboard','dashboardLogout'])$(id).hidden=!signedIn;
 $('dashboardLoginFields').hidden=signedIn;
 if(signedIn){publicResult?.reset();$('onlineResultPanel').hidden=true;$('onlineResultToggle').setAttribute('aria-expanded','false');}
 document.body.classList.toggle('verified-school',signedIn);
 if(signedIn)document.body.dataset.schoolRole=verified.role;else delete document.body.dataset.schoolRole;
 const roleLabel=verified?.role==='school_admin'?'School Admin':verified?.role==='teacher'?'Teacher':'Viewer';
 $('dashboardSchoolNepali').textContent=verified?.profile?.nameNepali??'';
 $('dashboardSchoolEnglish').textContent=verified?.profile?.nameEnglish??'';
 $('sidebarSchoolName').textContent=verified?.profile?.nameEnglish||'SMSS Exam Portal';
 $('dashboardSchoolAddress').textContent=[verified?.profile?.addressNepali,verified?.profile?.addressEnglish].filter(Boolean).join(' · ');
 $('dashboardRole').textContent=signedIn?roleLabel:'';
 $('dashboardBuild').textContent=signedIn?$('portalBuild').textContent.replace(/^Build\s*/i,'· '):'';
 for(const tile of document.querySelectorAll('.quick-action[href="./marks-entry.html"]')){const state=tile.querySelector('.tile-state');if(state)state.textContent=verified?.role==='teacher'?'तोकिएको विषय':verified?.role==='viewer'?'हेर्ने मात्र':'अङ्क राख्ने';tile.setAttribute('aria-label',verified?.role==='teacher'?'Marks Entry (Assigned Class)':verified?.role==='viewer'?'Marks Entry (Read-only)':'Marks Entry');}
 $('sidebarMarksEntry').textContent='Marks Entry';
 $('sidebarMarksEntry').title=verified?.role==='teacher'?'Assigned classes and subjects':verified?.role==='viewer'?'Read-only':'School marks';
 if(signedIn)void greetPerson(verified);else{knownPeople.clear();showPerson(null)}
 $('dashboardWelcome').textContent='Welcome to Exam Management Portal';
 showToday();
 if(!signedIn){sessionStartedAt=null;workSession=null;stopWorkObserver()}
 else if(!sessionStartedAt)sessionStartedAt=new Date();
 $('currentSessionActivity').textContent=signedIn?roleLabel+' (You) — Login':'—';
 $('currentSessionTime').textContent=signedIn?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kathmandu',hour:'2-digit',minute:'2-digit'}).format(sessionStartedAt):'';
 $('adminSystemTest').hidden=verified?.role!=='school_admin';
 $('roleAcceptanceTest').hidden=!['teacher','viewer'].includes(verified?.role);
 $('schoolWorkProgress').hidden=verified?.role!=='school_admin';
 $('dashboardCurrentAttendance').hidden=verified?.role!=='school_admin';
 $('dashboardResultPanel').hidden=verified?.role!=='school_admin';
 $('dashboardBell').hidden=!['school_admin','teacher'].includes(verified?.role);countNotices();
 if(!signedIn){resetWorkProgress();$('progressDate').value='';}
 if(signedIn&&!$('progressDate').value)$('progressDate').value=nepalGregorianDate();
 if(signedIn){$('dashboardPassword').value='';showPassword(false);}
 // Re-evaluate permissions on every refresh, but only mutate changed menu states.
 // This avoids unnecessary layout/accessibility updates during teacher navigation.
 for(const link of document.querySelectorAll('[data-school-module]')){
  const allowed=!!verified&&modulePermitted(verified,link)&&!link.hasAttribute('data-post-release');
  const sidebar=link.closest('#schoolModuleNavigation');
  // Hide role-inapplicable sidebar links, not permitted routes. Teacher has one
  // Marks Entry menu; the existing general link routes to assigned-class entry.
  const duplicateTeacher=!!sidebar&&link.getAttribute('href')==='./teacher-assigned-class.html'&&verified?.role==='teacher'&&modulePermitted(verified,$('sidebarMarksEntry'));
  // The Admin reaches issued certificates from the certificate page; the Viewer has only this link.
  const insideCertificates=!!sidebar&&link.getAttribute('href')==='./school-archive.html'&&verified?.role==='school_admin';
  const hidden=link.hasAttribute('data-post-release')||(!!verified&&!!sidebar&&!allowed&&!link.closest('#salaryMenu,#accountingMenu'))||(verified?.role==='teacher'&&!allowed)||duplicateTeacher||insideCertificates;
  if(link.hidden!==hidden)link.hidden=hidden;
  if(link.getAttribute('aria-disabled')!==String(!allowed))link.setAttribute('aria-disabled',String(!allowed));
  if(link.tabIndex!==(allowed?0:-1))link.tabIndex=allowed?0:-1;
  if(link.classList.contains('locked')===allowed)link.classList.toggle('locked',!allowed);
 }
 const restricted=verified?.role==='teacher';
 $('teacherNoDutyNotice').hidden=!(restricted&&!(verified.duties?.length));
 for(const link of document.querySelectorAll('#verifiedSidebar a[href="./admin.html"],#verifiedDashboard a[href="./admin.html"],.quick-action:not(a)'))link.hidden=restricted;
 for(const group of document.querySelectorAll('#verifiedSidebar details,.extra-modules,.dashboard-report-panel')){
  const links=[...group.querySelectorAll('[data-school-module]')];
  if(links.length){const hidden=(restricted||!!verified&&group.matches('#verifiedSidebar details')&&!group.closest('#salaryMenu,#accountingMenu'))&&!links.some(link=>!link.hidden)&&!group.querySelector('a:not([data-school-module]):not([hidden])');if(group.hidden!==hidden)group.hidden=hidden;}
 }
 $('schoolIdentity').textContent=verified?verified.name+' · '+verified.schoolId+' · '+verified.role:'विद्यालय प्रमाणित भएको छैन।';$('schoolAccessMode').textContent=!verified?'विद्यालयका सुविधा हेर्न पहिले लगइन गर्नुहोस्।':verified.role==='viewer'?'Viewer — पढ्न र रिपोर्ट हेर्न मात्र मिल्छ। Add, Edit, Delete वा Save अनुमति छैन।':verified.role==='teacher'?'Teacher — तोकिएको कक्षा र विषयमा मात्र अनुमति अनुसार काम गर्न मिल्छ।':'School Admin — विद्यालयको व्यवस्थापन गर्न मिल्छ; प्रत्येक Module ले अनुमति पुनः जाँच्छ।';$('dashboardLogout').disabled=!verified;$('dashboardRefreshStats').disabled=!verified;$('schoolMapSection').hidden=!verified;showSchoolMap();$('schoolMapMessage').textContent=!verified?'विद्यालय प्रमाणित गरेपछि नक्सा देखिन्छ।':verified.map?'नाम र ठेगानाबाट Google Maps मा खोजिएको स्थान।':'School Settings मा विद्यालयको ठेगाना राखेपछि नक्सा आफैं देखिन्छ।'}
const DASHBOARD_METRICS=Object.freeze(['students','staff','subjects','exams','members','activeMembers']);
let assessmentClassRequest=0;
function clearAssessmentChart(){$('assessmentClassChart').hidden=true;$('assessmentChartRows').replaceChildren();$('assessmentIndicatorChartRows').replaceChildren();}
function resetAssessmentCounts(){clearAssessmentChart();
 assessmentClassRequest++;$('assessmentClassRows').replaceChildren();$('assessmentClassStatus').textContent='';$('assessmentClassLoad').disabled=true;$('assessmentOverview').hidden=true;$('assessmentObservationCount').textContent='—';$('assessmentIndicatorCount').textContent='—';$('assessmentCountStatus').textContent='';
}
function resetMetricCards(){
 resetAssessmentCounts();
 $('dashboardMetricCards').hidden=true;$('dashboardActiveClassCount').textContent='—';
 $('dashboardAnalytics').hidden=true;
 $('dashboardClassAnalytics').hidden=true;$('dashboardLevelAnalytics').hidden=true;$('dashboardLevelPie').replaceChildren();$('dashboardClassBars').replaceChildren();$('dashboardClassStatus').textContent='';
 for(const node of document.querySelectorAll('[data-chart-value]'))node.textContent='—';
 for(const node of document.querySelectorAll('[data-chart-bar]'))node.style.height='0%';
 for(const name of DASHBOARD_METRICS){
  const node=document.querySelector('[data-metric="'+name+'"]');
  if(node)node.textContent='—';
 }
 for(const card of document.querySelectorAll('[data-admin-metric]'))card.hidden=true;
 $('dashboardStats').hidden=false;
}
function showMetricCards(stats){
 // Never infer online users from membership records. Non-admins get no member counts.
 for(const name of DASHBOARD_METRICS){
  const adminOnly=name==='members'||name==='activeMembers';
  const card=document.querySelector('[data-metric="'+name+'"]')?.closest('.metric-card');
  if(adminOnly&&stats.role!=='school_admin'){if(card)card.hidden=true;continue}
  const count=stats[name];
  if(!Number.isSafeInteger(count)||count<0)throw new Error('Invalid verified dashboard count: '+name);
  const node=document.querySelector('[data-metric="'+name+'"]');
  if(node)node.textContent=String(count);
  if(card)card.hidden=false;
 }
 $('dashboardMetricCards').hidden=false;
 const max=Math.max(1,stats.students,stats.staff,stats.subjects);
 for(const key of ['students','staff','subjects']){document.querySelector('[data-chart-value="'+key+'"]').textContent=String(stats[key]);document.querySelector('[data-chart-bar="'+key+'"]').style.height=(100*stats[key]/max)+'%'}
 $('dashboardAnalytics').hidden=false;
 $('dashboardStats').hidden=true;
}

let statsRequest=0;
function resetSchoolMap(){$('schoolMapFrame').removeAttribute('src');$('schoolMapFrame').hidden=true;$('schoolMapOpen').removeAttribute('href');$('schoolMapOpen').hidden=true;}
// Shown by itself for the school just verified at login: no button and no further database read.
// The iframe is lazy, so Google Maps is contacted only when this section comes near the screen.
function showSchoolMap(){
 const map=verified?.map;if(!map){resetSchoolMap();return;}
 if($('schoolMapFrame').getAttribute('src')!==map.embedUrl)$('schoolMapFrame').src=map.embedUrl;
 $('schoolMapOpen').href=map.openUrl;$('schoolMapFrame').hidden=false;$('schoolMapOpen').hidden=false;
}
function clear(){closeWorkspace();$('schoolPlanNotice')?.remove();lastReads.clear();verifiedAt=0;pageReads?.clear();resetSystemTest();pendingSessionRecovery=null;$('dashboardRetrySession').hidden=true;activityRequest++;$('recentActivityCard').hidden=true;$('recentActivityCount').textContent='—';resetSchoolMap();statsRequest++;foregroundStatsGate.reset();verified=null;resetMetricCards();$('dashboardStats').textContent='विद्यालय प्रमाणित गरेपछि विवरण देखिन्छ।';lock()}
async function refreshStats(){
 if(!verified||!api||!db||!auth)return;
 const selected=verified,request=++statsRequest;
 // Manual refresh and first login are immediate; only duplicate automatic refreshes are throttled.
 foregroundStatsGate.seed({schoolId:selected.schoolId,uid:selected.uid,now:Date.now()});
 $('dashboardRefreshStats').disabled=true;
 resetMetricCards();
 $('dashboardStats').textContent='विद्यालयका विवरण पढिँदैछन्…';
 const isCurrent=()=>request===statsRequest&&verified===selected&&auth?.currentUser?.uid===selected.uid;
 const assertSession=()=>{
  if(!isCurrent())throw new Error('Login or school changed while loading dashboard');
 };
 // Retry a transient transport failure only; never retry denied or quota-limited reads.
 const countFromServer=query=>retrySchoolRead(()=>api.getCountFromServer(query),{isCurrent});
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw new Error('Login expired');
  assertSession();
  const loaded=await loadVerifiedSchoolStats({
   schoolId:selected.schoolId,uid:selected.uid,role:selected.role,readDocument,assertSession,
   readCount:async(name,{activeOnly=false}={})=>{
    const collection=api.collection(db,'schools',selected.schoolId,name);
    const query=activeOnly?api.query(collection,api.where('active','==',true)):collection;
    const snap=await countFromServer(query);
    return snap.data().count;
   }
  });
  assertSession();
  $('dashboardStats').textContent=dashboardStatsText(loaded);
  showMetricCards(loaded);
  if(['school_admin','teacher','viewer'].includes(selected.role)){
   $('dashboardClassAnalytics').hidden=false;
   $('dashboardClassStatus').textContent='कक्षागत विद्यार्थी सूची जाँच हुँदैछ…';
   try{
    // Keep the class rosters just read, so the work section below need not read them again.
    const rosters=new Map(),rosterPath='schools/'+selected.schoolId+'/class_roster_manifests/';
    const context={schoolId:selected.schoolId,uid:selected.uid,role:selected.role,assertSession,readDocument:async path=>{const d=await readDocument(path);if(path.startsWith(rosterPath))rosters.set(path,d);return d}};
    const data=selected.role==='viewer'?await loadViewerDashboardClassCounts({...context,readClassCount:async({schoolId,classId,active})=>{
     assertSession();
     const query=api.query(api.collection(db,'schools',schoolId,'students'),api.where('schoolId','==',schoolId),api.where('class','==',classId),api.where('active','==',active));
     const count=(await countFromServer(query)).data().count;assertSession();return count;
    }}):await loadDashboardClassCounts(context);
    assertSession();
    homeRosters={selected,at:Date.now(),rosters};
    if(!data){$('dashboardClassStatus').textContent='प्रमाणित कक्षागत सूची उपलब्ध छैन।';}
    else{
     const rows=data.rows.filter(r=>r.students>0),max=Math.max(1,...rows.map(r=>r.students));
     $('dashboardActiveClassCount').textContent=String(rows.length);
     const classBars=document.createDocumentFragment();
     for(const r of rows){
      const item=document.createElement('div');item.className='analytics-bar-item';
      const count=document.createElement('b');count.textContent=String(r.students);
      const track=document.createElement('div');track.className='analytics-bar-track';
      const bar=document.createElement('div');bar.className='analytics-bar-fill';bar.style.height=(r.students?Math.max(3,r.students/max*100):0)+'%';if(!r.students)bar.style.minHeight='0';track.append(bar);
      const label=document.createElement('small');label.textContent=/^\d+$/.test(r.classId)?'Class '+r.classId:r.classId;
      item.append(count,track,label);classBars.append(item);
     }
     assertSession();$('dashboardClassBars').replaceChildren(classBars);
     const pie=renderLevelPie(document,rows);$('dashboardLevelPie').replaceChildren(...(pie?[pie]:[]));$('dashboardLevelAnalytics').hidden=!pie;
     $('dashboardClassStatus').textContent=(data.explicitActiveRecords?'सक्रिय भनी चिनाइएका विद्यार्थी अभिलेख: ':'प्रमाणित सक्रिय विद्यार्थी सूची: ')+data.total+'। विद्यार्थी विवरणको कुल अभिलेख सङ्ख्याभन्दा फरक हुन सक्छ।';
    }
   }catch(e){if(request===statsRequest&&verified===selected){$('dashboardClassBars').replaceChildren();$('dashboardClassStatus').textContent='कक्षागत सूची पुष्टि भएन: '+neError(e)}}
  }

  if(selected.role==='school_admin'){
   $('assessmentOverview').hidden=false;$('assessmentClassLoad').disabled=false;
   $('assessmentCountStatus').textContent='मूल्याङ्कन अभिलेख जाँच हुँदैछ…';
   try{
    const assessment=await loadPrimaryAssessmentCounts({schoolId:selected.schoolId,uid:selected.uid,role:selected.role,assertSession,
     readDocument:async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));return s.exists()?s.data():null},
     readCount:async(name,filters)=>{
      const query=api.query(api.collection(db,'schools',selected.schoolId,name),api.where('schoolId','==',filters.schoolId),api.where('academicYear','==',filters.academicYear));
      return (await countFromServer(query)).data().count;
     }});
    assertSession();
    $('assessmentObservationCount').textContent=String(assessment.observations);
    $('assessmentIndicatorCount').textContent=String(assessment.indicatorBlocks);
    $('assessmentCountStatus').textContent='२०८३ का सुरक्षित अभिलेखको संख्या मात्र हो। विद्यार्थीको कुल संख्या वा अन्तिम ग्रेड होइन।';
   }catch(e){if(request===statsRequest&&verified===selected)$('assessmentCountStatus').textContent='मूल्याङ्कन संख्या उपलब्ध भएन: '+neError(e)}
  }
  assertSession();
  // One activity count after the optional heartbeat; neither blocks the main dashboard.
  if(selected.role==='school_admin'&&workSession!==selected)loadWorkWhenNear(selected);
  void noteDashboardActivity().then(()=>{if(request===statsRequest&&verified===selected)void showRecentActivity()});
 }catch(error){
  if(request===statsRequest&&verified===selected)
   $('dashboardStats').textContent='विद्यालय विवरण उपलब्ध भएन: '+neError(error);
 }finally{if(request===statsRequest)$('dashboardRefreshStats').disabled=!verified}
}
$('dashboardRefreshStats').onclick=()=>{void refreshStats()};
$('systemTestRun').onclick=async()=>{
 const selected=verified;if(selected?.role!=='school_admin'||systemTestRunning||!auth||!api||!db)return;
 resetSystemTest();const request=systemTestRequest;systemTestRunning=true;$('systemTestRun').disabled=true;
 const current=()=>request===systemTestRequest&&verified===selected&&auth.currentUser?.uid===selected.uid&&selected.role==='school_admin';
 const check=()=>{if(!current()||Date.now()-lastActivity>=MAX_IDLE_MS)throw Error('Diagnostic session changed')};
 $('systemTestStatus').textContent='अभिलेख जाँच हुँदैछ…';
 try{
  check();
  const {runAdminSystemTest,systemTestReportText}=await import('./admin-system-test.mjs');check();
  const scopedQuery=(name,filters,cap)=>api.query(api.collection(db,'schools',selected.schoolId,name),...filters.map(([key,value])=>api.where(key,'==',value)),api.limit(cap));
  const result=await runAdminSystemTest({schoolId:selected.schoolId,uid:selected.uid,role:selected.role,build:$('portalBuild').textContent.replace(/^Build\s*/,''),assertSession:check,
   readDocument:async path=>{check();if(!path.startsWith('schools/'+selected.schoolId+'/')&&path!=='schools/'+selected.schoolId)throw Error('School scope');const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null},
   list:async(name,filters,cap)=>{check();const snap=await api.getDocsFromServer(scopedQuery(name,filters,cap));return snap.docs.map(d=>({...d.data(),id:d.id}))},
   readCount:async(name,filters,cap)=>{check();const query=scopedQuery(name,filters,cap);return (await api.getCountFromServer(query)).data().count},
   routeAvailable:name=>{const url=new URL('./'+name+'.html',location.href);url.searchParams.set('schoolId',selected.schoolId);return NATIVE_ROUTES.has(url.pathname)&&!!workspaceLinkForURL(url,selected)}
  });
  check();systemTestReport=systemTestReportText(result);
  const rows=document.createDocumentFragment();for(const row of result.rows)appendDiagnosticRow(rows,row);
  check();$('systemTestResult').replaceChildren(rows);
  $('systemTestStatus').textContent=(result.finalAdminVerified?'अभिलेख जाँच सम्पन्न।':'जाँच रोकियो।')+' Server requests: '+result.serverRequests+'। यो Read-only जाँच हो।';
  $('systemTestDownload').disabled=false;
 }catch{if(current())$('systemTestStatus').textContent='जाँच असफल वा सत्र उपलब्ध छैन। पुनः Login जाँच्नुहोस्।';}
 finally{if(request===systemTestRequest){systemTestRunning=false;$('systemTestRun').disabled=false}}
};
$('systemTestDownload').onclick=()=>{
 if(!systemTestReport||verified?.role!=='school_admin'||auth?.currentUser?.uid!==verified.uid)return;
 const url=URL.createObjectURL(new Blob([systemTestReport],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='V47-System-Test.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};

$('roleAcceptanceRun').onclick=async()=>{
 const selected=verified;
 if(!['teacher','viewer'].includes(selected?.role)||!auth||!api||!db||$('roleAcceptanceRun').disabled)return;
 resetRoleTest();const epoch=roleTestEpoch;$('roleAcceptanceRun').disabled=true;
 const current=()=>epoch===roleTestEpoch&&verified===selected&&auth.currentUser?.uid===selected.uid;
 const check=()=>{if(!current()||Date.now()-lastActivity>=MAX_IDLE_MS)throw Error('Diagnostic session changed')};
 $('roleAcceptanceStatus').textContent='भूमिका जाँच हुँदैछ…';
 try{
  check();const {runRoleAcceptance}=await import('./role-acceptance-test.mjs');check();
  const report=await runRoleAcceptance({schoolId:selected.schoolId,uid:selected.uid,role:selected.role,build:$('portalBuild').textContent.replace(/^Build\s*/,''),assertSession:check,
   readDocument:async path=>{check();if(path!=='schools/'+selected.schoolId&&path!=='schools/'+selected.schoolId+'/members/'+selected.uid)throw Error('School scope');const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null},
   readDuties:()=>readTeacherDashboardDuties({db,api,schoolId:selected.schoolId,uid:selected.uid,assertSession:check}),
   readStudentCount:async()=>{check();return (await api.getCountFromServer(api.query(api.collection(db,'schools',selected.schoolId,'students'),api.limit(1001)))).data().count},
   routeAvailable:name=>{const [page,hash]=name.split('#');const url=new URL('./'+page+'.html',location.href);if(hash)url.hash=hash;url.searchParams.set('schoolId',selected.schoolId);return NATIVE_ROUTES.has(url.pathname)&&!!workspaceLinkForURL(url,selected)}
  });
  check();roleTestReport={report,selected};
  const rows=document.createDocumentFragment();for(const row of report.rows)appendDiagnosticRow(rows,row,report.role);
  check();$('roleAcceptanceResult').replaceChildren(rows);
  $('roleAcceptanceStatus').textContent='अभिलेख जाँच सम्पन्न। यो Read-only जाँच हो।';$('roleAcceptanceDownload').disabled=false;
 }catch{if(current())$('roleAcceptanceStatus').textContent='जाँच असफल वा सत्र परिवर्तन भयो। पुनः Login जाँच्नुहोस्।';}
 finally{if(epoch===roleTestEpoch)$('roleAcceptanceRun').disabled=false;}
};
$('roleAcceptanceDownload').onclick=()=>{
 if(!roleTestReport||verified!==roleTestReport.selected||auth?.currentUser?.uid!==verified.uid||Date.now()-lastActivity>=MAX_IDLE_MS)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(roleTestReport.report,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='V47-Role-Test.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('assessmentClassLoad').onclick=async()=>{
 const selected=verified,request=++assessmentClassRequest;
 if(selected?.role!=='school_admin'||!auth?.currentUser)return;
 const check=()=>{if(request!==assessmentClassRequest||verified!==selected||auth.currentUser?.uid!==selected.uid)throw Error('Assessment selection changed')};
 $('assessmentClassLoad').disabled=true;clearAssessmentChart();$('assessmentClassRows').replaceChildren();$('assessmentClassStatus').textContent='कक्षागत अभिलेख जाँच हुँदैछ…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const data=await loadPrimaryAssessmentClassCounts({schoolId:selected.schoolId,uid:selected.uid,role:selected.role,assertSession:check,
   readDocument:async path=>{const s=await api.getDocFromServer(api.doc(db,...path.split('/')));return s.exists()?s.data():null},
   readCount:async(name,f)=>{const q=api.query(api.collection(db,'schools',selected.schoolId,name),api.where('schoolId','==',f.schoolId),api.where('academicYear','==',f.academicYear),api.where('className','in',f.classNames));return (await api.getCountFromServer(q)).data().count}});
  check();const chart=assessmentClassChart(data);
  const assessmentFragments={assessmentChartRows:document.createDocumentFragment(),assessmentIndicatorChartRows:document.createDocumentFragment()};
  const assessmentRows=document.createDocumentFragment();
  for(const r of chart){
   for(const [count,pct,target] of [[r.observations,r.observationPercent,'assessmentChartRows'],[r.indicatorBlocks,r.indicatorPercent,'assessmentIndicatorChartRows']]){
    const item=document.createElement('div');item.className='analytics-bar-item';
    const value=document.createElement('b');value.textContent=String(count);
    const track=document.createElement('div');track.className='analytics-bar-track';
    const bar=document.createElement('div');bar.className='analytics-bar-fill';bar.style.height=(count?Math.max(3,pct):0)+'%';if(!count)bar.style.minHeight='0';track.append(bar);
    const label=document.createElement('small');label.textContent='Class '+r.grade;item.append(value,track,label);assessmentFragments[target].append(item);
   }
  }
  for(const r of data.rows){const tr=document.createElement('tr');for(const v of [r.grade,r.observations,r.indicatorBlocks]){const td=document.createElement('td');td.textContent=String(v);tr.append(td)}assessmentRows.append(tr)}
  check();for(const [target,fragment] of Object.entries(assessmentFragments))$(target).replaceChildren(fragment);
  $('assessmentClassRows').replaceChildren(assessmentRows);
  $('assessmentClassChart').hidden=false;
  $('assessmentClassStatus').textContent='कक्षाअनुसार सुरक्षित मूल्याङ्कन अभिलेखको संख्या।';
 }catch(e){try{check();$('assessmentClassStatus').textContent='कक्षागत अभिलेख उपलब्ध भएन: '+neError(e)}catch{}}
 finally{try{check();$('assessmentClassLoad').disabled=false}catch{}}
};

// Keep no verified module or role visible during temporary read failure.
 // The retry button is a fresh verification of the SAME Firebase identity,
 // never a cached authorization, and never an automatic quota retry.
function offerSessionRecovery(error,schoolId,uid){
 if(!isRecoverableSchoolSessionReadError(error)||!/^\d{5,20}$/.test(schoolId??'')||!uid||auth?.currentUser?.uid!==uid)return false;
 const saved=sessionStorage.getItem(SCHOOL_SELECTION_KEY)||trustedSchoolHint();
 if(saved!==schoolId)return false;
 clear();
 pendingSessionRecovery={schoolId,uid};
 $('dashboardRetrySession').hidden=false;
 $('dashboardRetrySession').disabled=false;
 message('विद्यालयको Session पुनः प्रमाणित हुन सकेन। कुनै Module खुलेको छैन। Password नहाली Recheck Session थिच्नुहोस्। कारण: '+neError(error));
 return true;
}
const planNotice=()=>{const v=verified;if(v)void showPlanNotice({auth,schoolId:v.schoolId,role:v.role,isCurrent:()=>verified===v}).then(()=>bell.refresh())};
async function restoreVerifiedSchool(){
 const saved=sessionStorage.getItem(SCHOOL_SELECTION_KEY)||trustedSchoolHint();
 const uid=auth?.currentUser?.uid;
 if(!saved||!uid)return;
 try{
  const schoolId=validateSchoolId(saved);
  if(!await enforceSchoolIdle(auth,authSdk)){sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clear();message('एक घण्टा निष्क्रिय भएपछि Login समाप्त भयो। फेरि Login गर्नुहोस्।');return;}
  const {session,label}=await openVerifiedSchool(schoolId,uid);
  if(auth.currentUser?.uid!==uid)throw Error('Login changed during profile load');
  const duties=await currentTeacherDuties({uid,schoolId,role:session.role});
 if(auth?.currentUser?.uid!==uid)throw Error('Login changed during assignment load');
 const salaryDraftAssigned=await currentSalaryDraftAssignment({uid,schoolId,role:session.role});
 if(auth?.currentUser?.uid!==uid)throw Error('Login changed during finance assignment check');
 pendingSessionRecovery=null;$('dashboardRetrySession').hidden=true;
 verified={uid,schoolId,role:session.role,name:label.label,profile:label.profile,map:label.map,duties,salaryDraftAssigned};
  foregroundStatsGate.seed({schoolId,uid,now:Date.now()});
  sessionStorage.setItem(SCHOOL_SELECTION_KEY,schoolId);rememberVerifiedSchool(schoolId);lastActivity=verifiedSchoolActivity();lock();
  message('पहिले प्रमाणित विद्यालयको Session पुनः जाँचियो।');openRequestedAcademicWorkspace();void refreshStats();planNotice();
 }catch(e){
  if(offerSessionRecovery(e,saved,uid))return;
  sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clearTrustedSchoolSession();clear();
  const ended=await planStopReason({auth,schoolId:saved});
  if(auth?.currentUser?.uid===uid)try{await authSdk.signOut(auth)}catch{}
  message(ended||'विद्यालय फेरि Login गर्नुहोस्: '+neError(e));
 }
}
$('dashboardRetrySession').onclick=async()=>{
 if(busy||verified||!pendingSessionRecovery)return;
 const p=pendingSessionRecovery;
 const saved=sessionStorage.getItem(SCHOOL_SELECTION_KEY)||trustedSchoolHint();
 if(auth?.currentUser?.uid!==p.uid||saved!==p.schoolId){
  sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clear();message('Login सत्र उपलब्ध छैन। फेरि Login गर्नुहोस्।');return;
 }
 busy=true;$('dashboardRetrySession').disabled=true;$('dashboardLogin').disabled=true;
 try{await restoreVerifiedSchool()}
 finally{busy=false;$('dashboardLogin').disabled=!auth;$('dashboardRetrySession').disabled=false}
};
let expiring=false;
async function expireIdle(){
 if(!verified||expiring)return false;
 // The child and parent share sessionStorage, including verified user activity.
 const sharedActivity=verifiedSchoolActivity();
 if(Number.isFinite(sharedActivity)&&sharedActivity>lastActivity&&sharedActivity<=Date.now())lastActivity=sharedActivity;
 if(Date.now()-lastActivity<MAX_IDLE_MS&&await enforceSchoolIdle(auth,authSdk))return false;
 expiring=true;sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clearTrustedSchoolSession();clear();
 try{if(auth)await authSdk.signOut(auth)}catch{}
 message('एक घण्टा निष्क्रिय भएपछि Login समाप्त भयो। फेरि Login गर्नुहोस्।');
 expiring=false;return true;
}
setInterval(()=>{void expireIdle()},30*1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void expireIdle()});
// No recurring aggregate polling: a verified tab rechecks after returning from
// another tab/window, at most once per thirty minutes, preserving Firebase Spark quota.
async function refreshOnForeground(){
 if(document.hidden||workspaceFrame||workspaceNativeDispose||!verified||!auth?.currentUser||$('dashboardRefreshStats').disabled)return;
 const selected=verified;
 if(auth.currentUser.uid!==selected.uid){void expireIdle();return}
 if(!foregroundStatsGate.shouldRefresh({
  visible:true,schoolId:selected.schoolId,uid:selected.uid,now:Date.now()
 }))return;
 if(await expireIdle())return;
 if(verified!==selected||auth?.currentUser?.uid!==selected.uid)return;
 if(selected.role==='teacher'){
  const duties=await currentTeacherDuties(selected);
  if(verified!==selected||auth?.currentUser?.uid!==selected.uid)return;
  selected.duties=duties;selected.salaryDraftAssigned=await currentSalaryDraftAssignment(selected);if(verified!==selected||auth?.currentUser?.uid!==selected.uid)return;lock();
 }
 await refreshStats();
}
window.addEventListener('focus',()=>{void refreshOnForeground()});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)void refreshOnForeground();
});
document.querySelectorAll('[data-school-module]').forEach(link=>link.addEventListener('click',async event=>{
 event.preventDefault();
 const initialClass=classNavigationHints.get(link),pageOnly=classPageOnly.has(link);classNavigationHints.delete(link);
 const reportHint=reportNavigationHints.get(link);reportNavigationHints.delete(link);
 const marksHint=marksNavigationHints.get(link);marksNavigationHints.delete(link);
 if(link.hasAttribute('data-post-release'))return;
 if(!verified){message('पहिले विद्यालयको Login प्रमाणित गर्नुहोस्।');return}
 if(!modulePermitted(verified,link)){message(link.dataset.requiredRole==='teacher'?'यो सुविधा तोकिएको शिक्षकको खाताबाट मात्र खोल्न मिल्छ।':'यो Module खोल्न School Admin अनुमति आवश्यक छ।');return}
 const staying=!!workspaceNativeDispose&&PAGE_FILES.has(workspaceDestination?.pathname)&&new URL(link.getAttribute('href'),location.href).pathname===workspaceDestination.pathname;
 if(!staying&&!mayLeaveWorkspace())return;
 const request=++navigationRequest;
 const current=verified;
 const superseded=()=>request!==navigationRequest||current!==verified;
 let finishNative=null;
 try{
  if(auth?.currentUser?.uid!==current.uid)throw Error('Login session changed');
  const nativeDestination=new URL(link.getAttribute('href'),location.href);
  if(current.role==='teacher'&&nativeDestination.origin===location.origin&&nativeDestination.pathname.endsWith('/marks-entry.html')&&!nativeDestination.hash)nativeDestination.pathname=nativeDestination.pathname.replace(/marks-entry\.html$/,'teacher-assigned-class.html');
  if(nativeDestination.origin===location.origin&&NATIVE_ROUTES.has(nativeDestination.pathname)){
   nativeDestination.searchParams.set('schoolId',current.schoolId);
   if(reportHint&&reportRoute(nativeDestination.pathname)){nativeDestination.searchParams.set('classId',reportHint.classId);nativeDestination.searchParams.set('term',reportHint.term);}
   if(initialClass&&current.role==='school_admin'&&nativeDestination.pathname.endsWith('/marks-entry.html')&&nativeDestination.hash==='#settingsCreateArea')nativeDestination.searchParams.set('classId',initialClass);
   if(initialClass&&current.role==='school_admin'&&nativeDestination.pathname.endsWith('/subject-manager.html')){nativeDestination.searchParams.set('classId',initialClass);if(!pageOnly)nativeDestination.searchParams.set('open','student-subjects');}
   if(marksHint&&current.role==='teacher'&&nativeDestination.pathname.endsWith('/teacher-assigned-class.html')){nativeDestination.searchParams.set('classId',marksHint.classId);nativeDestination.searchParams.set('term',marksHint.term);nativeDestination.searchParams.set('subjectId',marksHint.subjectId);}
   // Render the static native route in the same click; authorize its data
   // separately. No school records are requested until both guards pass.
   const authorization=new Promise(resolve=>{finishNative=resolve});
   showWorkspace(nativeDestination,link,current,{authorization});
  }
  if(await expireIdle()||superseded())return;
  if(verified!==current||auth?.currentUser?.uid!==current.uid)throw Error('Login session changed');
  const home='schools/'+current.schoolId,open=()=>{pageReads?.grant([[lastReads.get(home),2],[lastReads.get(home+'/members/'+current.uid),1]]);finishNative(true)};
  const early=!!finishNative&&current.role==='school_admin'&&Date.now()-verifiedAt<RECENT_CHECK_MS;
  if(early)open();
  const session=await verifySchoolSession({schoolId:current.schoolId,uid:current.uid,readDocument});
  if(superseded())return;
  if(verified!==current||auth.currentUser?.uid!==current.uid||session.role!==current.role)throw Error('School membership changed');
  if(!modulePermitted(current,link))throw Error('School membership changed');
  verifiedAt=Date.now();
  if(session.role==='teacher'){
   const duties=await currentTeacherDuties(current);
   if(superseded())return;
   if(verified!==current||auth?.currentUser?.uid!==current.uid)throw Error('School session changed');
   if(link.getAttribute('href')===salaryStaffHref){
    const assigned=await currentSalaryDraftAssignment(current);
    if(superseded())return;
    current.salaryDraftAssigned=assigned;
   }
   if(auth.currentUser?.uid!==current.uid)throw Error('School session changed');
   current.duties=duties;lock();
   if(!modulePermitted(current,link)){closeWorkspace();message('यो काम तपाईंलाई तोकिएको छैन। School Admin सँग सम्पर्क गर्नुहोस्।');return}
  }
  // verifySchoolSession already checked the active school and membership.
  // Teacher duties involve a further asynchronous lookup: keep the final
  // school recheck in that path. The child always verifies independently.
  if(session.role==='teacher'){
   const school=await readDocument('schools/'+current.schoolId);
   if(superseded())return;
   if(verified!==current||school?.active!==true)throw Error('School inactive');
  }
  if(verified!==current||auth.currentUser?.uid!==current.uid)throw Error('School session changed');
  const destination=new URL(link.getAttribute('href'),location.href);
  // Main Marks Entry is role-aware; the destination still verifies membership and duty.
  if(session.role==='teacher'&&destination.origin===location.origin&&destination.pathname.endsWith('/marks-entry.html')&&!destination.hash)destination.pathname=destination.pathname.replace(/marks-entry\.html$/,'teacher-assigned-class.html');
  if(destination.origin!==location.origin)throw Error('External navigation blocked');
  destination.searchParams.set('schoolId',current.schoolId);
  if(finishNative){if(!early)open()}
  else showWorkspace(destination,link,current);
 }catch(e){if(superseded())return;if(offerSessionRecovery(e,current.schoolId,current.uid))return;sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clear();message('विद्यालय अनुमति फेरि जाँच्न आवश्यक छ: '+neError(e))}
 finally{finishNative?.(false)}
}));
for(const eventName of ['pointerdown','keydown'])document.addEventListener(eventName,event=>{
 if(!verified)return;
 if(Date.now()-lastActivity>=MAX_IDLE_MS){void expireIdle();return}
 if(!touchSchoolActivity()){void expireIdle();return}
 lastActivity=Date.now();if(!event.target?.closest?.('#adminSystemTest,#roleAcceptanceTest'))void noteDashboardActivity();
},{passive:true,capture:true});
$('dashboardConnect').onclick=async()=>{if(busy||auth)return;busy=true;$('dashboardConnect').disabled=true;$('dashboardConnect').hidden=true;loginProgress('Connecting…','सुरक्षित जडान हुँदैछ। यसैबीच विवरण राख्न सक्नुहुन्छ।');try{
 ({auth,authSdk,db,api}=await connectSchoolFirebase());
 // The IEMIS apps ask the signed-in dashboard for the school's saved marks (School Admin only).
 let iemisFor=null,iemisWork=null;
 installIemisConnect(()=>{if(!verified)return null;if(iemisFor!==verified){const {uid,schoolId,role}=iemisFor=verified,actor=Object.freeze({uid,schoolId,role,active:true});iemisWork={auth,authSdk,db,api,actor,role:actor,schoolId,session:verified,sessionSeq:0,isAdmin:()=>role==='school_admin'};}return iemisWork});
 authSdk.onAuthStateChanged(auth,user=>{if(verified&&user?.uid!==verified.uid){sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clear();message('Login सत्र परिवर्तन भयो। फेरि प्रमाणित गर्नुहोस्।')}else if(pendingSessionRecovery&&user?.uid!==pendingSessionRecovery.uid){sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clear();message('Login सत्र उपलब्ध छैन। फेरि Login गर्नुहोस्।')}});
 message($('rememberedSchool').hidden?'विद्यालयको IEMIS ID, इमेल र पासवर्ड राख्नुहोस्।':'इमेल र पासवर्ड राख्नुहोस्। विद्यालय परिवर्तन गर्न Change School थिच्नुहोस्।');await restoreVerifiedSchool();
 // Pictures only after the session check, so they never delay or disturb sign-in.
 schoolBranding.connect({db,api});warmNativeViews();
 }catch(e){message('जडान असफल: '+neError(e));$('dashboardConnect').disabled=false;$('dashboardConnect').hidden=false}finally{$('dashboardLoginForm').hidden=false;busy=false;finishLoginProgress()}};
$('dashboardLoginForm').onsubmit=async(event)=>{event.preventDefault();if(busy||!auth)return;busy=true;$('dashboardLogin').disabled=true;$('changeSchool').disabled=true;
 const fields=['dashboardSchool','dashboardEmail','dashboardPassword','dashboardTrustedDevice','dashboardPasswordToggle'];
 const entered={school:$('dashboardSchool').value.trim(),email:$('dashboardEmail').value,password:$('dashboardPassword').value,trusted:$('dashboardTrustedDevice').checked};
 for(const id of fields)$(id).disabled=true;
 clear();loginProgress('Please wait…','Login जाँच हुँदैछ। कृपया पर्खनुहोस्।');try{
 const schoolId=validateSchoolId(entered.school);
 const credential=await authSdk.signInWithEmailAndPassword(auth,entered.email,entered.password);
 $('dashboardPassword').value='';
 const uid=credential.user.uid;
 loginProgress('Please wait…','खाता प्रमाणित भयो। विद्यालयको अनुमति जाँच हुँदैछ…');
 const {session,label}=await openVerifiedSchool(schoolId,uid);
 if(auth.currentUser?.uid!==uid)throw Error('Login changed during profile load');
 const duties=await currentTeacherDuties({uid,schoolId,role:session.role});
 if(auth?.currentUser?.uid!==uid)throw Error('Login changed during assignment load');
 const salaryDraftAssigned=await currentSalaryDraftAssignment({uid,schoolId,role:session.role});
 if(auth?.currentUser?.uid!==uid)throw Error('Login changed during finance assignment check');
 await useTrustedSchoolDevice(auth,authSdk,schoolId,entered.trusted);
 if(auth.currentUser?.uid!==uid)throw Error('Login changed during persistence setup');
 verified={uid,schoolId,role:session.role,name:label.label,profile:label.profile,map:label.map,duties,salaryDraftAssigned};foregroundStatsGate.seed({schoolId,uid,now:Date.now()});sessionStorage.setItem(SCHOOL_SELECTION_KEY,schoolId);rememberVerifiedSchool(schoolId);startVerifiedSchoolActivity();lastActivity=Date.now();lock();
 message('विद्यालय प्रमाणित भयो। साझा Session समर्थित Module मा पुनः Password आवश्यक पर्दैन।');openRequestedAcademicWorkspace();void refreshStats();planNotice();
 }catch(e){sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clearTrustedSchoolSession();clear();const ended=await planStopReason({auth,schoolId:entered.school});try{await authSdk.signOut(auth)}catch{}message(ended||'Login असफल: '+neError(e))}finally{busy=false;for(const id of fields)$(id).disabled=false;$('changeSchool').disabled=false;finishLoginProgress()}};
$('dashboardLogout').onclick=async()=>{if(busy)return;clear();sessionStorage.removeItem(SCHOOL_SELECTION_KEY);clearTrustedSchoolSession();$('dashboardTrustedDevice').checked=false;try{if(auth)await authSdk.signOut(auth);message('Logout सफल भयो।');schoolBranding.select($('dashboardSchool').value.trim())}catch(e){message('Logout असफल: '+neError(e))}};
$('dashboardSchool').addEventListener('change',()=>{if(!verified)schoolBranding.select($('dashboardSchool').value.trim())});
window.addEventListener('smss-branding-changed',event=>{const id=event.detail?.schoolId;if(!verified||verified.schoolId!==id)return;schoolBranding.changed(id);resetBanner();void loadSchoolBanner(verified);});
function showPassword(show){
 const button=$('dashboardPasswordToggle'),name=show?'Hide password':'Show password';
 $('dashboardPassword').type=show?'text':'password';button.setAttribute('aria-pressed',String(show));button.setAttribute('aria-label',name);button.title=name;
}
$('dashboardPasswordToggle').onclick=()=>showPassword($('dashboardPassword').type==='password');
lock();
publicResult=installResult(document,async(sid,collection,id)=>{
 validateSchoolId(sid);
 if(verified||!api||!db||auth?.currentUser)throw Error('Public lookup unavailable');
 const snapshot=await api.getDocFromServer(api.doc(db,'schools',sid,collection,id));
 return snapshot.exists()?snapshot.data():null;
});
// V46 login conveniences. Recovery is limited to the V47 Auth project,
 // uses explicit user submission, and never confirms account existence.
for(const [buttonId,panelId] of [['forgotPasswordToggle','forgotPasswordPanel'],['onlineResultToggle','onlineResultPanel']]){
 $(buttonId).onclick=()=>{
  const panel=$(panelId),open=panel.hidden;
  panel.hidden=!open;$(buttonId).setAttribute('aria-expanded',String(open));
  if(buttonId==='onlineResultToggle'){if(open)void publicResult.load();else publicResult.reset();}
  if(open&&buttonId==='forgotPasswordToggle'){
   $('forgotPasswordEmail').value=$('dashboardEmail').value.trim();
   $('forgotPasswordEmail').focus();
  }
 };
}
let resetBusy=false,resetLast=0;
$('forgotPasswordForm').onsubmit=async event=>{
 event.preventDefault();
 const feedback=$('forgotPasswordStatus');
 if(resetBusy)return;
 if(verified){feedback.textContent='तपाईं login भइसक्नुभएको छ। Password बदल्न Logout गरेर यहाँ Reset Link माग्नुहोस्।';return}
 if(!auth||!authSdk){feedback.textContent='जडान भएपछि पुनः प्रयास गर्नुहोस्।';return}
 if(Date.now()-resetLast<60000){feedback.textContent='कृपया केही समयपछि पुनः प्रयास गर्नुहोस्।';return}
 const email=$('forgotPasswordEmail').value.trim();
 if(!email||email.length>254||!$('forgotPasswordEmail').validity.valid){feedback.textContent='दर्ता भएको सही Email लेख्नुहोस् (जस्तै name@gmail.com)।';return}
 resetBusy=true;resetLast=Date.now();$('sendPasswordResetLink').disabled=true;
 try{
  await authSdk.sendPasswordResetEmail(auth,email);
  feedback.textContent='यदि यो Email दर्ता छ भने Password Reset Link पठाइनेछ। Inbox वा Spam/Junk जाँच गर्नुहोस्।';
 }catch(e){
  feedback.textContent=['auth/network-request-failed','auth/too-many-requests'].includes(e?.code)?'अहिले अनुरोध पूरा हुन सकेन। केही समयपछि पुनः प्रयास गर्नुहोस्।':'यदि यो Email दर्ता छ भने Password Reset Link पठाइनेछ। Inbox वा Spam/Junk जाँच गर्नुहोस्।';
 }finally{resetBusy=false;$('sendPasswordResetLink').disabled=false;$('forgotPasswordEmail').value=''}
};
// Automatically connect, without authenticating or opening any school data.
queueMicrotask(()=>$('dashboardConnect').click());

function clearResultSummary(){$('dashboardResultSummary').hidden=true;$('dashboardResultBars').replaceChildren();$('dashboardResultStatus').textContent='Work Progress मा Class र Exam Type छान्नुहोस्।';$('dashboardResultPanel').dataset.waiting='';for(const node of document.querySelectorAll('[data-result-total]'))node.textContent='—';}
function clearAttendanceSummary(){clearResultSummary();$('dashboardAttendanceDate').textContent='';$('attendanceDailySummary').hidden=true;$('attendanceSummaryStatus').textContent='';for(const node of document.querySelectorAll('[data-attendance-total]'))node.textContent='—';}
function resetWorkProgress(){workRequest++;clearAttendanceSummary();$('markProgressRows').replaceChildren();$('attendanceProgressRows').replaceChildren();$('progressStatus').textContent='कक्षा र परीक्षा छानेर प्रगति हेर्नुहोस्।';$('progressLoad').disabled=false;}
$('sidebarLogout').onclick=()=>$('dashboardLogout').click();
for(const id of ['progressClass','progressTerm','progressDate'])$(id).onchange=resetWorkProgress;
$('progressLoad').onclick=async()=>{
 const automatic=autoWork,selected=verified,request=++workRequest,classId=$('progressClass').value,term=$('progressTerm').value,date=$('progressDate').value;
 if(selected?.role!=='school_admin')return;
 workSession=selected;stopWorkObserver();
 const check=()=>{if(workRequest!==request||verified!==selected||auth?.currentUser?.uid!==selected.uid||classId!==$('progressClass').value||term!==$('progressTerm').value||date!==$('progressDate').value)throw Error('Selection changed')};
 $('progressLoad').disabled=true;clearAttendanceSummary();$('markProgressRows').replaceChildren();$('attendanceProgressRows').replaceChildren();$('progressStatus').textContent='अभिलेख जाँच हुँदैछ…';
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
  const {loadDashboardWork}=await import('./dashboard-work-progress.mjs');check();
  // The automatic load reuses rosters read by this Home page within the last minute; the button always reads afresh.
  const recent=automatic&&homeRosters?.selected===selected&&Date.now()-homeRosters.at<60_000?homeRosters.rosters:null;
  const result=await loadDashboardWork({schoolId:selected.schoolId,uid:selected.uid,role:selected.role,classId,term,date,assertSession:check,withResults:!automatic,
   readDocument:async path=>recent?.has(path)?recent.get(path):readDocument(path),
   list:async(name,filters,cap)=>{check();const q=api.query(api.collection(db,'schools',selected.schoolId,name),...filters.map(([k,v])=>api.where(k,'==',v)),api.limit(cap+1));const snap=await api.getDocsFromServer(q);check();if(snap.size>cap)throw Error('Inventory cap');return snap.docs.map(d=>({...d.data(),id:d.id}));}});
  check();
  for(const [target,rows] of [['markProgressRows',result.markRows],['attendanceProgressRows',result.attendanceRows]]){
   const fragment=document.createDocumentFragment();
   for(const row of rows){const li=document.createElement('li');li.dataset.state=row.state;li.textContent=(row.state==='complete'?'✓ ':row.state==='pending'?'◷ ':'? ')+row.label+' — '+row.message;fragment.append(li)}
   check();$(target).replaceChildren(fragment);
  }
  if(result.resultSummary){
   const s=result.resultSummary;
   for(const node of document.querySelectorAll('[data-result-total]')){const k=node.dataset.resultTotal,v=s[k];node.textContent=k==='records'?String(v):s.included===0||v===null?'—':v.toFixed(1)+(k==='percent'?'%':'')}
   const max=Math.max(1,...s.subjects.map(r=>r.percent));
   const resultBars=document.createDocumentFragment();
   for(const r of s.subjects){const item=document.createElement('div');item.className='analytics-bar-item';const value=document.createElement('b');value.textContent=r.percent.toFixed(1)+'%';const track=document.createElement('div');track.className='analytics-bar-track';const bar=document.createElement('div');bar.className='analytics-bar-fill';bar.style.height=(r.percent?Math.max(3,r.percent/max*100):0)+'%';if(!r.percent)bar.style.minHeight='0';track.append(bar);const label=document.createElement('small');label.textContent=r.label;item.append(value,track,label);resultBars.append(item)}
   check();$('dashboardResultBars').replaceChildren(resultBars);
   $('dashboardResultSummary').hidden=false;
   $('dashboardResultStatus').textContent=s.included===0?'जोड्न मिल्ने अङ्क भेटिएन। कक्षा १–५ का लागि Assessment (1–5) हेर्नुहोस्।':s.included+' अङ्क जोडियो'+(s.excluded?', '+s.excluded+' जोडिएन':'')+'।';
  }else $('dashboardResultStatus').textContent=automatic?'नतिजा सारांश हेर्न तल "View Progress" थिच्नुहोस्।':'यो कक्षा र परीक्षाको नतिजा सारांश अझै बनेको छैन।';
  // Without totals the panel only repeated an instruction, so it waits until there is something to show.
  if(!automatic||result.resultSummary)delete $('dashboardResultPanel').dataset.waiting;
  $('dashboardAttendanceDate').textContent=date;
  if(result.attendanceSummary){
   for(const node of document.querySelectorAll('[data-attendance-total]'))node.textContent=String(result.attendanceSummary[node.dataset.attendanceTotal]);
   $('attendanceDailySummary').hidden=false;
   $('attendanceSummaryStatus').textContent='छानिएको दिनको अभिलेख मात्र। प्रविष्टि नभएका विद्यार्थीलाई अनुपस्थित मानिएको छैन।';
  }else $('attendanceSummaryStatus').textContent='विद्यालयभरको हाजिरी सारांश पुष्टि हुन सकेन। कक्षागत अवस्था तल हेर्नुहोस्।';
  $('progressStatus').textContent=(term?'':'अङ्कको प्रगति हेर्न Exam Type छान्नुहोस्। ')+'जाँचिएको मिति: '+date+'। देखिएका अभिलेख आधिकारिक नतिजा प्रकाशन होइनन्।';
 }catch(e){try{check();$('progressStatus').textContent='प्रगति पुष्टि भएन। '+neError(e)}catch{}}
 finally{try{check();$('progressLoad').disabled=false}catch{}}
};
