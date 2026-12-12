import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {schoolDashboardAccess} from './dashboard-access.mjs';
for(const role of ['school_admin','teacher','viewer'])assert.equal(schoolDashboardAccess(role,'module'),true);
assert.equal(schoolDashboardAccess('school_admin','school-admin'),true);
for(const role of ['teacher','viewer',null,'super_admin',''])assert.equal(schoolDashboardAccess(role,'school-admin'),false);
assert.equal(schoolDashboardAccess(undefined,'module'),false);
assert.equal(schoolDashboardAccess('teacher','teacher'),true);
for(const role of ['school_admin','viewer','super_admin',null])assert.equal(schoolDashboardAccess(role,'teacher'),false);
assert.equal(schoolDashboardAccess('teacher','unsupported'),false);
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');
assert.match(html,/data-school-module data-required-role="school_admin"/);
assert.match(js,/import \{schoolDashboardAccess,assignedSalaryRoute as salaryAssignmentAllows\} from '\.\/dashboard-access\.mjs'/);
assert.match(js,/verifiedSchoolLabel\(/);
assert.match(js,/school_settings\/profile/);
assert.match(js,/Cross-school profile rejected/);
assert.match(js,/const allowed=!!verified&&modulePermitted\(verified,link\)/);
assert.match(js,/if\(!modulePermitted\(verified,link\)\)/);
assert.match(js,/if\(!modulePermitted\(current,link\)\)/);
assert.match(js,/verifySchoolSession\(\{schoolId:current\.schoolId,uid:current\.uid,readDocument\}\)/);
// The V46-style sidebar and quick menu reuse the SAME gated module anchors
// as the existing dashboard. A decorative href alone is not access control.
assert.match(html,/class="portal-sidebar"/);
assert.match(html,/aria-label="Quick Menu"/);
for(const name of ['Home','School Profile','Student Record','Manage Exam','Teacher | Staff','Reports','Settings','Data Import/Export','Help &amp; Guide','Logout','Grade Ledger (Preview)','Grade Sheet (Preview)'])
 assert.ok(html.includes(name),'Dashboard navigation missing: '+name);
for(const route of ['students.html','attendance.html','staff.html','exams.html','marks-entry.html','grade-ledger.html','grade-sheet.html','school-settings.html']){
 const matches=[...html.matchAll(new RegExp('<a([^>]*?)href="\\./'+route.replace('.','\\.')+'"','g'))];
 assert.ok(matches.length>=2,'Sidebar and Quick Menu must share route '+route);
 assert.ok(matches.every(m=>m[1].includes('data-school-module')),'School module missing verification gate: '+route);
}
assert.ok(html.includes('data-required-role="school_admin"'),'Admin-only module must be explicit');
assert.ok(html.includes('Marks Entry (Preview)')&&html.includes('Grade Sheet (Preview)'),'Draft results must not appear officially published');
console.log('V47 School Admin navigation is role-gated and reverified; other modules remain visible');

// Reuse the already implemented V46-derived assessment module. Its own verified
// session, assignment, admin review and viewer restrictions remain authoritative.
const assessmentLinks=[...html.matchAll(/<a\b[^>]*\bhref="\.\/primary-assessment\.html"[^>]*>/g)];
assert.equal(assessmentLinks.length,3);
const assessmentPreview=assessmentLinks.filter(([tag])=>tag.includes('data-assessment-preview'));
assert.equal(assessmentPreview.length,1);
assert.match(assessmentPreview[0][0],/data-required-role="school_admin"/);
for(const [tag] of assessmentLinks){
 assert.match(tag,/data-school-module/);
 assert.match(tag,/aria-disabled="true"/);
 assert.doesNotMatch(tag,/\bhidden\b|\bdata-post-release\b/);
 if(!tag.includes('data-assessment-preview'))assert.doesNotMatch(tag,/data-required-role/);
}
const questionResources=[...html.matchAll(/<a\b[^>]*\bhref="\.\/question-paper\.html"[^>]*>/g)];
assert.equal(questionResources.length,2,'Read-only question resources available in verified dashboard');
for(const [tag] of questionResources){
 assert.doesNotMatch(tag,/\bhidden\b|\bdata-post-release\b/);
 assert.match(tag,/data-school-module/);assert.match(tag,/aria-disabled="true"/);assert.match(tag,/tabindex="-1"/);
}
assert.match(js,/'question-paper\.html':'resourceArea'/);
assert.match(js,/&&!link\.hasAttribute\('data-post-release'\)/);
assert.match(js,/if\(link\.hasAttribute\('data-post-release'\)\)return;/);
console.log('PASS existing assessment draft/review navigation enabled for verified roles; question resources available for permitted roles; official Question Paper Builder and publication not enabled');

const teacherLinks=[...html.matchAll(/<a\b[^>]*href="\.\/teacher-assigned-class\.html"[^>]*>/g)];
assert.equal(teacherLinks.length,3);
assert.ok(teacherLinks.every(([tag])=>tag.includes('data-required-role="teacher"')&&tag.includes('data-school-module')));
assert.equal((js.match(/modulePermitted\(/g)??[]).length,5,'Same role policy at five navigation checks');
assert.match(js,/const assigned=await currentSalaryDraftAssignment\(current\);\s*if\(superseded\(\)\)return;\s*current\.salaryDraftAssigned=assigned/);
assert.match(js,/function workspaceRouteAllowed\(url,member\)/);
assert.match(js,/url\.origin!==location\.origin\|\|url\.searchParams\.get\('schoolId'\)!==member\.schoolId/);
assert.match(js,/schoolDashboardAccess\(member\.role,moduleAccess\(link\)\)/);
assert.match(js,/showWorkspace\(destination,link,current\)/);
assert.doesNotMatch(js,/location\.assign\(destination\.href\)/);
assert.match(js,/function clear\(\)\{closeWorkspace\(\)/);
assert.match(js,/panel\.toggleAttribute\('data-shell-auth-verified',authorized\)/);
assert.match(js,/frame\.style\.visibility='hidden';frame\.inert=true/);
assert.match(js,/const authorized=!ready\.hidden&&!ready\.inert/);
assert.match(js,/if\(authorized\)revealWorkspace\(frame\)/);
// Internal module navigation now uses the same guarded workspace opener as the sidebar.
assert.match(js,/const selected=workspaceLinkForURL\(next,member\);\s*if\(!selected\)throw Error\('Module assignment changed'\)/);
assert.match(js,/showWorkspace\(next,selected,member\)/);
assert.match(js,/event\.preventDefault\(\);\s*if\(!workspaceRouteAllowed\(next,member\)\)/);
assert.match(js,/frame\.src=destination\.href;\$\('moduleWorkspaceFrameHost'\)\.replaceChildren\(frame\)/);
assert.match(js,/frame\.contentWindow\.location\.hash=next\.hash/);
assert.doesNotMatch(js,/target\.target==='_blank'/);
assert.match(js,/main>h1,main>header>h1\{display:none!important\}/);
assert.match(readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8'),/\.module-workspace-open #verifiedSidebar:not\(\.mobile-menu-open\)>\.portal-menu\{display:none!important\}/);
assert.match(js,/frame\.referrerPolicy='same-origin';waitForWorkspace\(frame\)/);
assert.match(js,/setTimeout\(\(\)=>\{/);

assert.match(html,/id="rememberedSchoolId"/);assert.match(html,/id="changeSchool" type="button"/);
assert.match(js,/localStorage\.setItem\(REMEMBERED_SCHOOL_KEY,sid\)/);
assert.match(js,/localStorage\.removeItem\(REMEMBERED_SCHOOL_KEY\)/);
assert.match(js,/sessionStorage\.setItem\(SCHOOL_SELECTION_KEY,schoolId\);rememberVerifiedSchool\(schoolId\)/);
assert.match(js,/getDocFromServer\(api\.doc\(db/);
assert.doesNotMatch(js,/localStorage\.setItem\([^\n]*(?:password|role|uid)/i);
console.log('PASS school preference is distinct from verified session; no stored credentials or role');

// Actual mobile screenshots: daily actions must precede the tall overview,
 // detailed duplicate links stay reachable in closed disclosure groups.
assert.ok(html.indexOf('aria-label="Quick Menu"')<html.indexOf('id="dashboardMetricCards"'));
assert.equal((html.match(/<details class="extra-modules">/g)??[]).length,3);
assert.match(html,/<div class="assessment-table-wrap"><table>/);
assert.ok(html.indexOf('role="note"')<html.indexOf('aria-label="Quick Menu"'));
console.log('PASS compact dashboard order, retained gated links and preview warning');

assert.match(html,/id="mobileMenuToggle"[^>]*aria-expanded="false"[^>]*aria-controls="schoolModuleNavigation"/);
assert.match(html,/id="schoolModuleNavigation"/);
assert.match(js,/if\(!signedIn\)\{setMobileMenu\(false\);resetBanner\(\)\}else void loadSchoolBanner\(verified\)/);
assert.match(js,/aria-expanded/);
assert.match(html,/aria-label="Exam Reports"/);
assert.equal((html.match(/id="dashboardRefreshStats"/g)??[]).length,1);
assert.match(readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8'),/\.portal-sidebar:not\(\.mobile-menu-open\) \.portal-menu/);
console.log('PASS mobile navigation disclosure, grouped reports and unchanged school access guards');

const quickIcons=[...html.matchAll(/<a[^>]*class="quick-action locked"[^>]*><span class="module-icon icon-[^"]+" aria-hidden="true">([^<]+)<\/span>/g)];
assert.equal(quickIcons.length,14,'All quick menu actions have familiar V46-style emoji icons');
const dailyMenu=html.slice(html.indexOf('aria-label="Daily school work"'),html.indexOf('id="dashboardMetricCards"'));
assert.equal((dailyMenu.match(/class="quick-action\b/g)??[]).length,14);
assert.equal((dailyMenu.match(/class="module-icon\b/g)??[]).length,14);
assert.match(dailyMenu,/<span data-quick-style="7" class="quick-action locked" aria-disabled="true"><span class="module-icon" aria-hidden="true">📝<\/span>Question Paper Builder/);
assert.match(dailyMenu,/<a data-school-module data-required-role="school_admin"[^>]*href="\.\/marks-entry\.html#settingsCreateArea"/);
for(const id of ['dashboardClassAnalytics','dashboardCurrentAttendance','recentActivityCard','schoolMapSection','dashboardResultPanel','assessmentOverview','schoolWorkProgress','dashboardAnalytics'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))??[]).length,1);
const originalOrder=['dashboardClassAnalytics','dashboardCurrentAttendance','recentActivityCard','schoolMapSection','dashboardResultPanel','assessmentOverview','schoolWorkProgress','dashboardAnalytics'];
assert.ok(originalOrder.every((id,i)=>i===0||html.indexOf('id="'+id+'"')>html.indexOf('id="'+originalOrder[i-1]+'"')),'V46 panel order followed by V47 additional panels');
assert.equal((html.match(/class="module-icon icon-/g)??[]).length,16);
// Preserve the original academic navigation and access checks. Finance now has
// two mutually exclusive native disclosures instead of two single links.
const financeGroups=[
 {id:'salaryMenu',title:'Salary Setup',file:'salary-setup-preview.html',hashes:["#staff","#scale","#reference-import","#monthly","#salary-sheet","#monthly-advance","#paid-period","#restricted-epfFatwari","#restricted-insuranceFatwari","#reference-cit","#reference-tds","#bank-letter","#reference-backup"]},
 {id:'accountingMenu',title:'Accounting',file:'dashboard-preview.html',hashes:["#entry","#entry-income","#entry-expense","#entry-advance-issue","#entry-advance-settlement","#entry-deposit-receive","#entry-deposit-refund","#review","#import","#reports","#report-voucher","#report-voucherIncome2076","#report-voucherExpense2076","#report-cash","#report-ledger","#report-budget","#report-advance","#report-advanceLedger","#report-deposit","#report-depositLedger","#income-expense","#report-monthlyIncome","#report-monthlyExpense","#report-incomeExpense","#report-trial","#report-balanceSheetDraft","#audit","#bank","#inventory","#payroll","#settings"]}
];
let academicHtml=html,lastGroup=-1;
for(const g of financeGroups){
 const groups=[...html.matchAll(new RegExp('<details id="'+g.id+'" name="financeNavigation">[\\s\\S]*?<\\/div><\\/details>','g'))];
 assert.equal(groups.length,1,'Exactly one '+g.title+' disclosure');
 const group=groups[0][0],summary=group.match(/<summary>[\s\S]*?<\/summary>/)?.[0];
 assert.ok(summary);assert.match(summary,/class="sidebar-icon" data-quick-icon="other"/);assert.ok(summary.endsWith(g.title+'</summary>'));
 assert.ok(group.includes('class="portal-submenu"'));
 const links=[...group.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map(m=>m[0]);
 assert.equal(links.length,g.hashes.length);
 if(g.id==='salaryMenu'){assert.doesNotMatch(group,/Additional Settings|थप सेटिङ|salary-subgroup|Salary Management|विविध फारामहरू|>Forms</);assert.equal((group.match(/<details\b/g)??[]).length,1);assert.equal((group.match(/<summary>/g)??[]).length,1);for(const link of links){assert.doesNotMatch(link,/<a\s+hidden\b/);assert.match(link,/<span lang="ne" class="salary-menu-ne">[^<]*[\u0900-\u097f]/);}}
 if(g.id==='accountingMenu'){assert.doesNotMatch(group,/Accounting Dashboard|लेखा ड्यासबोर्ड/);for(const link of links){assert.match(link,/>[A-Za-z][^<]*<span lang="ne" class="accounting-menu-ne">[^<]*[\u0900-\u097f][^<]*<\/span><\/a>/,'English and Nepali label required');}const subgroups=[...group.matchAll(/<details class="accounting-subgroup" name="accountingCategories"(?: open)?><summary><span class="accounting-group-title">([^<]+)<span lang="ne" class="accounting-menu-ne">([^<]+)<\/span><\/span><\/summary>([\s\S]*?)<\/details>/g)];assert.equal(subgroups.length,4);assert.deepEqual(subgroups.map(m=>(m[3].match(/<a\b/g)??[]).length),[9,11,8,3]);assert.equal((group.match(/name="accountingCategories" open/g)??[]).length,1);}
 for(const [i,link] of links.entries()){
  assert.match(link,/data-school-module\b/);assert.match(link,/data-required-role="school_admin"/);assert.match(link,/aria-disabled="true"/);assert.match(link,/tabindex="-1"/);assert.match(link,/class="locked"/);
  assert.ok(link.includes('href="./accounting/'+g.file+g.hashes[i]+'"'),'Missing exact guarded destination '+g.hashes[i]);
 }
 assert.equal((html.match(new RegExp('href="\\./accounting/'+g.file.replace('.','\\.')+'(?:#[^"]*)?"','g'))??[]).length,g.hashes.length);
 const position=html.indexOf(group),nav=html.indexOf('id="schoolModuleNavigation"');assert.ok(position>nav&&position<html.indexOf('</nav>',nav)&&position>lastGroup);lastGroup=position;academicHtml=academicHtml.replace(group,'');
}
assert.equal((html.match(/class="sidebar-icon"/g)??[]).length,11);
assert.equal((academicHtml.match(/class="sidebar-icon"/g)??[]).length,9);
console.log('PASS two independent admin-gated finance disclosures, all 44 exact submenu routes, all existing academic destinations retained');
assert.doesNotMatch(html,/<span class="module-icon[^>]*><svg/);
for(const icon of ['⚡','🏫','🎓','📝','👩‍🏫','✍️','📅','📈','⚙️','📋','📊'])assert.ok(html.includes(icon),'Missing familiar icon '+icon);
console.log('PASS familiar V46 emoji icons; compact V47 layout and access guards retained');

assert.match(html,/महत्त्वपूर्ण सूचना तथा अपडेट/);assert.match(js,/loadDashboardWork/);assert.match(js,/verified\?\.role!=='school_admin'/);

await import('./test-dashboard-work-progress.mjs');

assert.match(html,/class="dashboard-lower-grid"/);assert.match(html,/class="dashboard-left-column"/);assert.match(html,/class="dashboard-right-column"/);assert.equal((html.match(/id="schoolMapSection"/g)??[]).length,1);assert.match(js,/workSession!==selected/);

assert.match(html,/id="mobileMenuToggle"[^>]*\bhidden\b/);assert.match(readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8'),/Actual V46 iPhone screenshot acceptance/);console.log('PASS always-visible menu, full-width phone dashboard, left tablet/desktop navigation');

{
 const {schoolBannerPhoto}=await import('./school-settings-profile.mjs');
 const sid='12345678',photo='data:image/jpeg;base64,AAAA';
 assert.equal(schoolBannerPhoto(sid,[{schoolId:sid,schoolPhotos:[photo]}]),photo);
 assert.equal(schoolBannerPhoto(sid,[null,{schoolId:sid,photos:[photo]}]),photo);
 assert.equal(schoolBannerPhoto(sid,[{schoolId:sid,photos:['https://example.test/photo.jpg','data:image/svg+xml;base64,AAAA']}]),null);
 assert.throws(()=>schoolBannerPhoto(sid,[{schoolId:sid,photos:[photo]},{schoolId:'87654321'}]),/Cross-school/);
 assert.equal(schoolBannerPhoto(sid,[null]),null);
 assert.match(html,/id="dashboardWelcomePhoto"[^>]*hidden/);
 assert.match(js,/resetBanner\(\)/);assert.match(js,/bannerSession===selected/);
 console.log('PASS scoped optional school photo, no external URL, logout reset and bounded session load');
}

assert.deepEqual([...academicHtml.matchAll(/class="sidebar-icon" data-quick-icon="([^"]+)"/g)].map(m=>m[1]),['1','3','6','4','9','10','other','other','other']);console.log('PASS shared Quick Access artwork mappings');

const statSection=html.slice(html.indexOf('id="dashboardMetricCards"'),html.indexOf('class="dashboard-lower-grid"'));
const statOrder=['data-metric="students"','data-metric="staff"','id="dashboardActiveClassCount"','data-metric="exams"','data-metric="subjects"'];
assert.ok(statOrder.every((id,i)=>statSection.includes(id)&&(i===0||statSection.indexOf(id)>statSection.indexOf(statOrder[i-1]))),'V46 four original metrics first; V47 Subjects retained');

const sidebar=html.slice(html.indexOf('<nav id="schoolModuleNavigation"'),html.indexOf('</nav>',html.indexOf('<nav id="schoolModuleNavigation"')));
const ordered=['class="portal-home"','href="./school-settings.html"','id="studentRecordMenu"','id="manageExamMenu"','id="teacherStaffMenu"','id="reportsMenu"','id="salaryMenu"','id="accountingMenu"','id="settingsMenu"','id="dataTransferMenu"'];
assert.ok(ordered.every((tag,i)=>sidebar.includes(tag)&&(!i||sidebar.indexOf(tag)>sidebar.indexOf(ordered[i-1]))));
const examMenu=sidebar.match(/<details id="manageExamMenu">[\s\S]*?<\/details>/)[0];
for(const route of ['subjects.html','marks-entry.html','primary-assessment.html','mark-ledger.html','grade-ledger.html','grade-sheet.html','mark-entry-ledger.html','exams.html','teacher-assigned-class.html','teacher-draft-review.html','question-paper.html'])assert.ok(examMenu.includes('href="./'+route+'"'));
assert.match(html,/id="sidebarSchoolName"/);
assert.match(js,/sidebarSchoolName'\)\.textContent=verified\?\.profile\?\.nameEnglish/);
const v46css=readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8');
assert.match(v46css,/portal-sidebar\{background:#fff;color:#3e465b/);
assert.match(v46css,/portal-menu>details\[open\]>summary/);
assert.match(v46css,/portal-submenu>a::before\{content:"•"/);
console.log('PASS V46 navigation order, inline disclosure and bullets, scoped school identity, all guarded V47 exam and finance destinations');

assert.match(sidebar,/<details id="salaryMenu" name="financeNavigation"><summary><span class="sidebar-icon" data-quick-icon="other" aria-hidden="true">💵<\/span>Salary Setup/);
assert.match(sidebar,/<details id="accountingMenu" name="financeNavigation"><summary><span class="sidebar-icon" data-quick-icon="other" aria-hidden="true">🧾<\/span>Accounting/);
assert.match(v46css,/#schoolModuleNavigation \.portal-submenu>a,/);
assert.match(v46css,/color:#2866a6/);
console.log('PASS matching native finance icons and scoped medium-blue submenu topics');

assert.equal((sidebar.match(/class="finance-menu-icon"/g)??[]).length,44);
assert.equal([...sidebar.matchAll(/href="\.\/accounting\/salary-setup-preview\.html#[^"]+"/g)].length,13);
assert.equal([...sidebar.matchAll(/href="\.\/accounting\/dashboard-preview\.html#[^"]+"/g)].length,31);
assert.doesNotMatch(sidebar,/href="\.\/accounting\/salary-setup-preview\.html#(?:dashboard|school-information)"/);
for(const link of sidebar.matchAll(/<a\b[^>]*href="\.\/accounting\/[^"]+"[^>]*>[\s\S]*?<\/a>/g))assert.equal((link[0].match(/class="finance-menu-icon"/g)??[]).length,1);
assert.match(v46css,/#schoolModuleNavigation #salaryMenu \.portal-submenu>a::before,/);
assert.match(v46css,/#schoolModuleNavigation \.finance-menu-icon/);
console.log('PASS all 44 approved dashboard finance topics have matching icons and bilingual labels');

const {teacherRouteAllowed,readTeacherDashboardDuties}=await import('./teacher-dashboard-duties.mjs');
const attendance=[{classId:'6',subjectId:'attendance'}],marks=[{classId:'9',subjectId:'math'}],primary=[{classId:'4',subjectId:'math'}];
for(const href of ['./students.html','./staff.html','./school-settings.html','./school-admin.html','./admin.html','./exams.html','./grade-sheet.html','./marks-entry.html#settingsCreateArea'])assert.equal(teacherRouteAllowed(href,[...attendance,...marks,...primary]),false);
for(const href of ['./marks-entry.html','./teacher-assigned-class.html','./attendance.html','./primary-assessment.html'])assert.equal(teacherRouteAllowed(href,[]),false);
assert.equal(teacherRouteAllowed('./attendance.html',attendance),true);
assert.equal(teacherRouteAllowed('./marks-entry.html',attendance),false);
assert.equal(teacherRouteAllowed('./marks-entry.html',marks),true);
assert.equal(teacherRouteAllowed('./attendance.html',marks),true); // Subject-only teacher; daily controls separately gated.
assert.equal(teacherRouteAllowed('./primary-assessment.html',marks),false);
assert.equal(teacherRouteAllowed('./primary-assessment.html',primary),true);
assert.equal(teacherRouteAllowed('./question-paper.html',[{classId:'9',subjectId:'science'}]),true);
assert.equal(teacherRouteAllowed('./question-paper.html',primary),false);
assert.equal(teacherRouteAllowed('./question-paper.html',[{classId:'9',subjectId:'attendance'}]),false);
const scope={schoolId:'12345678',uid:'teacher1',classId:'4',subjectId:'math',active:true};
let docs=[{id:'12345678:teacher1:4:math',data:()=>scope},{id:'12345678:teacher1:4:attendance',data:()=>({...scope,subjectId:'attendance',active:false})}];
const args={db:{},api:{where:(...v)=>v,orderBy:()=>0,limit:()=>100,collection:()=>0,query:()=>0,getDocsFromServer:async()=>({docs})},schoolId:scope.schoolId,uid:scope.uid,assertSession:()=>{}};
assert.deepEqual(await readTeacherDashboardDuties(args),primary);
docs=[{id:'wrong',data:()=>scope}];await assert.rejects(readTeacherDashboardDuties(args),/Invalid teacher duty/);
console.log('PASS duty-only teacher menu: no assignment, attendance-only, marks-only, primary and invalid assignment');

// Clearly distinguish a saved class draft or report preview from publication.
assert.match(html,/id="dashboardReleaseNotice"[^>]*role="note"/);
assert.match(html,/id="sidebarMarksEntry"/);

// V46 familiar navigation order; keep existing V47 destinations and access gates.
const familiar=['Home','School Profile','Student Record','Manage Exam','Teacher | Staff','Reports','Settings','Data Import/Export','Help &amp; Guide','Logout'];
let previous=-1;for(const label of familiar){const next=sidebar.indexOf('>'+label+'<',previous+1);assert.ok(next>previous,'Missing or reordered sidebar item '+label);previous=next;}
for(const route of ['./students.html','./staff.html','./attendance.html','./marks-entry.html','./teacher-assigned-class.html','./teacher-draft-review.html','./mark-ledger.html','./mark-entry-ledger.html','./grade-ledger.html','./grade-sheet.html','./report-preview.html','./primary-assessment.html#portfolioArea','./subjects.html','./exams.html','./question-paper.html','./primary-assessment.html','./school-settings.html','./school-admin.html','./admin.html'])assert.ok(sidebar.includes('href="'+route+'"'),'Existing V47 route lost: '+route);
assert.match(sidebar,/<a data-school-module data-required-role="school_admin"[^>]*href="\.\/marks-entry\.html#settingsCreateArea">Assessment Settings<\/a>/);
console.log('PASS V46 familiar sidebar ordering and retained V47 destinations');

assert.match(sidebar,/<a data-school-module[^>]*href="\.\/school-settings\.html"><span class="module-icon icon-school" aria-hidden="true">🏫<\/span>School Profile<\/a>/);
assert.match(html,/class="install-heading"><img[^>]*width="42" height="42"/);
assert.ok(html.indexOf('id="loginSchoolIdentity"')<html.indexOf('<h1>SMSS Exam Portal</h1>'));
for(const id of ['dashboardSchool','dashboardEmail','dashboardPassword','dashboardLogin','forgotPasswordToggle','onlineResultToggle','rememberedSchool','changeSchool','portalBuild'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))??[]).length,1);

const sharedStyle=readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8');
assert.match(sharedStyle,/#schoolModuleNavigation[\s\S]*?color:#2866a6/);
assert.match(sidebar,/<details id="manageExamMenu">[\s\S]*?id="sidebarMarksEntry"[\s\S]*?href="\.\/grade-sheet\.html"[\s\S]*?<\/details>/);

assert.match(sidebar,/href="\.\/school-archive\.html">Certificates &amp; Transcript \(Archive\)/);
assert.match(sidebar,/href="\.\/school-archive\.html#gallery">School Gallery/);

// First paint exposes credential fields, but submit stays disabled until live restoration completes.
assert.match(html,/<form id="dashboardLoginForm" aria-busy="true">/);
assert.match(html,/<button id="dashboardLogin" type="submit" disabled>Connecting…<\/button>/);
assert.match(html,/id="loginProgress" role="status" aria-live="polite"/);
const connectionHandler=js.slice(js.indexOf("$('dashboardConnect').onclick="),js.indexOf("$('dashboardLoginForm').onsubmit="));
assert.ok(connectionHandler.includes('await restoreVerifiedSchool();'));
assert.ok(connectionHandler.indexOf('await restoreVerifiedSchool();')<connectionHandler.indexOf('finishLoginProgress()'));
assert.match(connectionHandler,/finally\{\$\('dashboardLoginForm'\)\.hidden=false;busy=false;finishLoginProgress\(\)\}/);
const loginHandler=js.slice(js.indexOf("$('dashboardLoginForm').onsubmit="),js.indexOf("$('dashboardLogout').onclick="));
assert.match(loginHandler,/if\(busy\|\|!auth\)return/);
assert.ok(loginHandler.indexOf("loginProgress('Please wait…'")<loginHandler.indexOf('await authSdk.signInWithEmailAndPassword'));
assert.ok(loginHandler.indexOf('await verifySchoolSession')<loginHandler.indexOf('verified={'));
assert.match(loginHandler,/finally\{busy=false;for\(const id of fields\)\$\(id\)\.disabled=false;\$\('changeSchool'\)\.disabled=false;finishLoginProgress\(\)\}/);
assert.match(sharedStyle,/#dashboardLoginForm \.login-trusted-device input\[type=checkbox\]/);
assert.ok(html.indexOf('id="dashboardLogin"')<html.indexOf('id="installBanner"'),'Installation must not push the login form down');
assert.doesNotMatch(html,/class="login-module-scope"/);
assert.match(html,/class="preview-label">Test Preview/);
assert.match(html,/id="loginSchoolNameNe"/);
assert.match(html,/id="changeSchool"/);
const adminSource=readFileSync(new URL('./school-admin-console.mjs',import.meta.url),'utf8');
assert.match(adminSource,/const requestedSchool=schoolRouteHint\(location.search\)/);
assert.match(adminSource,/verifySchoolSession\(/);
console.log('PASS login form renders immediately; submission waits for restoration; standalone Users & Roles uses only a validated routing hint, with membership verification retained');

// Menu paint must remain idempotent without caching role decisions.
const menuLoop=js.slice(js.indexOf('// Re-evaluate permissions on every refresh'),js.indexOf('const restricted=verified?.role'));
assert.match(menuLoop,/modulePermitted\(verified,link\)/);
const applyMenu=new Function('document','verified','modulePermitted',menuLoop);
function mockLink(postRelease=false){
 let writes=0,hidden=false,tabIndex=-1,locked=true,aria='true';
 return {hasAttribute:name=>name==='data-post-release'&&postRelease,get hidden(){return hidden},set hidden(v){writes++;hidden=v},get tabIndex(){return tabIndex},set tabIndex(v){writes++;tabIndex=v},getAttribute:()=>aria,setAttribute:(_n,v)=>{writes++;aria=v},classList:{contains:()=>locked,toggle:(_n,v)=>{writes++;locked=v}},state:()=>({hidden,tabIndex,locked,aria,writes})};
}
const allowedLink=mockLink(),restrictedLink=mockLink(),postReleaseLink=mockLink(true),links=[allowedLink,restrictedLink,postReleaseLink];
let permitted=true,checks=0;const dom={querySelectorAll:()=>links},check=(_v,l)=>{checks++;return permitted&&l===allowedLink};
applyMenu(dom,{role:'teacher'},check);
assert.deepEqual(allowedLink.state(),{hidden:false,tabIndex:0,locked:false,aria:'false',writes:3});
assert.equal(restrictedLink.state().hidden,true);assert.equal(postReleaseLink.state().hidden,true);
const before=links.map(l=>l.state());applyMenu(dom,{role:'teacher'},check);assert.deepEqual(links.map(l=>l.state()),before);assert.equal(checks,6);
permitted=false;applyMenu(dom,{role:'teacher'},check);assert.equal(allowedLink.state().hidden,true);assert.equal(allowedLink.state().aria,'true');assert.equal(allowedLink.state().tabIndex,-1);assert.equal(allowedLink.state().locked,true);
applyMenu(dom,null,check);assert.equal(allowedLink.state().hidden,false);assert.equal(allowedLink.state().locked,true);assert.equal(postReleaseLink.state().hidden,true);
console.log('PASS repeated menu state refresh makes zero redundant writes; permission revocation and logout remain immediate');

// Re-selecting an active workspace must not repeatedly toggle its menu or rewrite its label.
const mobileMenuSource=js.slice(js.indexOf('function setMobileMenu(open)'),js.indexOf("$('mobileMenuToggle').onclick"));
const activeLinkSource=js.slice(js.indexOf('function workspaceActiveLink(link)'),js.indexOf('function showWorkspace(destination'));
assert.match(mobileMenuSource,/if\(sidebar\.classList\.contains\('mobile-menu-open'\)!==open\)/);
assert.match(mobileMenuSource,/if\(toggle\.getAttribute\('aria-expanded'\)!==expanded\)/);
assert.match(activeLinkSource,/if\(item!==link&&item!==sidebarLink\)item\.removeAttribute\('aria-current'\)/);
assert.match(activeLinkSource,/if\(group\.open!==open\)group\.open=open/);
assert.match(activeLinkSource,/el\.tagName==='DETAILS'&&!el\.open/);
let menuOpen=false,expanded='false',label='☰ Menu',menuWrites=0;
const menuNodes={verifiedSidebar:{classList:{contains:()=>menuOpen,toggle:(_name,value)=>{menuOpen=value;menuWrites++}}},mobileMenuToggle:{getAttribute:()=>expanded,setAttribute:(_name,value)=>{expanded=value;menuWrites++},get textContent(){return label},set textContent(value){label=value;menuWrites++}}};
const setTestMenu=new Function('$',mobileMenuSource+';return setMobileMenu')(id=>menuNodes[id]);
setTestMenu(false);assert.equal(menuWrites,0);setTestMenu(true);assert.equal(menuWrites,3);setTestMenu(true);assert.equal(menuWrites,3);setTestMenu(false);assert.equal(menuWrites,6);assert.equal(label,'☰ Menu');assert.equal(expanded,'false');
console.log('PASS idempotent mobile disclosure and active workspace menu updates; correct open/close labels');
