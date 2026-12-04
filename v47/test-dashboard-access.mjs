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
assert.match(js,/import \{schoolDashboardAccess\} from '\.\/dashboard-access\.mjs'/);
assert.match(js,/verifiedSchoolLabel\(/);
assert.match(js,/school_settings\/profile/);
assert.match(js,/Cross-school profile rejected/);
assert.match(js,/const allowed=!!verified&&schoolDashboardAccess/);
assert.match(js,/if\(!schoolDashboardAccess\(verified\.role/);
assert.match(js,/if\(!schoolDashboardAccess\(session\.role/);
assert.match(js,/verifySchoolSession\(\{schoolId:current\.schoolId,uid:current\.uid,readDocument\}\)/);
// The V46-style sidebar and quick menu reuse the SAME gated module anchors
// as the existing dashboard. A decorative href alone is not access control.
assert.match(html,/class="portal-sidebar"/);
assert.match(html,/aria-label="Quick Menu"/);
for(const name of ['Dashboard','Student Record','Student Information','Teacher | Staff','Attendance','Marks Entry','Reports','Manage Exam','Assessment (Class 1–5)','School Settings','Data Import/Export','Help &amp; Guide','Logout','Grade Ledger (Preview)','Grade Sheet (Preview)'])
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
const deferred=[...html.matchAll(/<a\b[^>]*\bhref="\.\/question-paper\.html"[^>]*>/g)];
assert.equal(deferred.length,2,'Question paper remains deferred');
for(const [tag] of deferred){
 assert.match(tag,/\bhidden\b/);assert.match(tag,/\bdata-post-release\b/);
 assert.match(tag,/aria-disabled="true"/);assert.match(tag,/tabindex="-1"/);
}
assert.match(js,/&&!link\.hasAttribute\('data-post-release'\)/);
assert.match(js,/if\(link\.hasAttribute\('data-post-release'\)\)return;/);
console.log('PASS existing assessment draft/review navigation enabled for verified roles; question paper remains deferred; official publication not enabled');

const teacherLinks=[...html.matchAll(/<a\b[^>]*href="\.\/teacher-assigned-class\.html"[^>]*>/g)];
assert.equal(teacherLinks.length,3);
assert.ok(teacherLinks.every(([tag])=>tag.includes('data-required-role="teacher"')&&tag.includes('data-school-module')));
assert.equal((js.match(/moduleAccess\(link\)/g)??[]).length,3);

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
assert.equal((html.match(/class="sidebar-icon"/g)??[]).length,9);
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

assert.deepEqual([...html.matchAll(/class="sidebar-icon" data-quick-icon="([^"]+)"/g)].map(m=>m[1]),["1","3","6","4","9","10","other","other","other"]);console.log('PASS shared Quick Access artwork mappings');

const statSection=html.slice(html.indexOf('id="dashboardMetricCards"'),html.indexOf('class="dashboard-lower-grid"'));
const statOrder=['data-metric="students"','data-metric="staff"','id="dashboardActiveClassCount"','data-metric="exams"','data-metric="subjects"'];
assert.ok(statOrder.every((id,i)=>statSection.includes(id)&&(i===0||statSection.indexOf(id)>statSection.indexOf(statOrder[i-1]))),'V46 four original metrics first; V47 Subjects retained');

const {teacherRouteAllowed,readTeacherDashboardDuties}=await import('./teacher-dashboard-duties.mjs');
const attendance=[{classId:'6',subjectId:'attendance'}],marks=[{classId:'9',subjectId:'math'}],primary=[{classId:'4',subjectId:'math'}];
for(const href of ['./students.html','./staff.html','./school-settings.html','./school-admin.html','./admin.html','./exams.html','./grade-sheet.html','./marks-entry.html#settingsCreateArea'])assert.equal(teacherRouteAllowed(href,[...attendance,...marks,...primary]),false);
for(const href of ['./marks-entry.html','./teacher-assigned-class.html','./attendance.html','./primary-assessment.html'])assert.equal(teacherRouteAllowed(href,[]),false);
assert.equal(teacherRouteAllowed('./attendance.html',attendance),true);
assert.equal(teacherRouteAllowed('./marks-entry.html',attendance),false);
assert.equal(teacherRouteAllowed('./marks-entry.html',marks),true);
assert.equal(teacherRouteAllowed('./attendance.html',marks),false);
assert.equal(teacherRouteAllowed('./primary-assessment.html',marks),false);
assert.equal(teacherRouteAllowed('./primary-assessment.html',primary),true);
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
const sidebar=html.slice(html.indexOf('<nav id="schoolModuleNavigation"'),html.indexOf('</nav>',html.indexOf('<nav id="schoolModuleNavigation"')));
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
assert.doesNotMatch(sidebar,/href="\.\/accounting\//);
