import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const read=name=>readFileSync(join(root,name),'utf8');
// V46 parity migration guard: never bring the single-school production Firebase
// identity into any browser module when porting V46 functionality.
const browserModules=['dashboard-console.mjs','students-console.mjs','attendance-console.mjs','school-settings-console.mjs','marks-entry-console.mjs','school-admin-console.mjs','records-console.mjs','subjects-console.mjs','exams-console.mjs','assignments-console.mjs','teacher-assigned-class-console.mjs','computer-marks-console.mjs'];
for(const name of browserModules){
 const source=read(name);
 assert.doesNotMatch(source,/exam-portal-smss-95016|AIzaSyDOwR82MTwBK1BRb-5wSVX2-EITCzJ1A5c|K6uSLmqg0vWCtCuzwtxKzFpQMu62/,'V46 production credentials or admin identity must never be ported to V47: '+name);
 assert.doesNotMatch(source,/initializeApp\s*\(/,'V47 browser module must use the shared tenant Firebase client: '+name);
}
const client=read('school-firebase-client.mjs');
assert.match(client,/browserSessionPersistence/,'Shared session must persist across page navigation');
assert.match(client,/authStateReady\(\)/,'Auth must finish restoring before use');
assert.match(client,/smss-exam-portal-v47/,'V47 project isolation must be explicit');
assert.match(client,/startVerifiedSchoolActivity/,'New verified logins must reset idle clock');
assert.match(client,/enforceSchoolIdle/,'Shared idle enforcement required');
assert.match(client,/auth\.currentUser&&!validActivity\(verifiedSchoolActivity\(\)\)/,'Missing or invalid idle timestamp must reject restored login');
assert.match(client,/Number\.isFinite\(value\)&&value>0&&value<=now\+60000&&now-value<IDLE_LIMIT/,'Reject missing, invalid, future or expired activity');
assert.match(client,/const IDLE_LIMIT=60\*60\*1000/,'One-hour idle expiry required');
assert.match(client,/r\.uid===schoolAuth\?\.currentUser\?\.uid/,'Trusted session must match authenticated UID');
assert.match(client,/await authSdk\.setPersistence\(auth,authSdk\.browserLocalPersistence\)/,'Opt-in local Firebase persistence required');
assert.match(client,/clearTrustedSchoolSession\(\);\s*await authSdk\.signOut\(auth\)/,'Expired sessions must clear trusted state and sign out');
assert.match(client,/if\(!validActivity\(previous,now\)\)return false/,'Expired interaction cannot renew login');
assert.match(read('index.html'),/id="dashboardTrustedDevice" type="checkbox"/,'Private-device opt-in must exist');
assert.doesNotMatch(read('index.html'),/id="dashboardTrustedDevice"[^>]*\bchecked\b/,'Private-device persistence must not be selected by default');
for(const name of ['dashboard-console.mjs','students-console.mjs','attendance-console.mjs','school-settings-console.mjs','marks-entry-console.mjs','school-admin-console.mjs','records-console.mjs','subjects-console.mjs','exams-console.mjs','assignments-console.mjs','teacher-assigned-class-console.mjs','computer-marks-console.mjs']){
 const code=read(name);
 assert.match(code,/connectSchoolFirebase/,'Shared client required: '+name);
 assert.match(code,/verifySchoolSession/,'Membership verification required: '+name);
 assert.doesNotMatch(code,/inMemoryPersistence/,'Per-page memory auth forbidden: '+name);
 assert.match(code,/startVerifiedSchoolActivity\(\)/,'Verified login must start idle clock: '+name);
}
for(const name of ['students-console.mjs','attendance-console.mjs','school-settings-console.mjs','marks-entry-console.mjs']){
 const code=read(name);
 assert.match(code,/\brequestedSchool=schoolRouteHint\(location\.search\)/,'Same-tab route hint required: '+name);
 assert.doesNotMatch(code,/localStorage|sessionStorage/,'Only the shared route helper may read a browser school hint: '+name);
 assert.match(code,/if\(requestedSchool\)queueMicrotask\(\(\)=>(?:\{if\(active\(\)\))?\$\('connect'\)\.click\(\)(?:\})?\)/,'Dashboard-linked module must auto-connect: '+name);
 assert.match(code,/auth\.currentUser/,'Existing session must be checked: '+name);
 assert.match(code,/(?:const\s+)?freshSignIn=!auth\.currentUser/,'Must distinguish fresh login from restored session: '+name);
 assert.match(code,/if\(freshSignIn\)startVerifiedSchoolActivity\(\)/,'Restoring a session must not reset idle expiry: '+name);
}
const studentCode=read('students-console.mjs');
assert.match(studentCode,/onAuthStateChanged\(auth,user=>\{if\(!active\(\)\)return;if\(actor&&user\?\.uid!==actor\.uid\)\{clear\(\)/,'Student screen must remove stale records when account changes');
assert.match(studentCode,/const attempt=loadEpoch;try\{schoolId=/,'Student login must capture the session epoch');
assert.match(studentCode,/attempt!==loadEpoch\|\|auth\.currentUser\?\.uid!==uid/,'Student login must reject superseded verification');
assert.match(studentCode,/catch\(e\)\{if\(active\(\)&&attempt===loadEpoch\)\{clear\(\)/,'Superseded student login errors must not clear a newer session');
const marks=read('marks-entry-console.mjs');
assert.match(marks,/onAuthStateChanged\(auth,user=>\{if\(!active\(\)\)return;if\(actor&&user\?\.uid!==actor\.uid\)\{reset\(\)/,'Mark entry must clear stale review and roster after auth change');
assert.match(marks,/roster\.students\.some\(student=>!isActiveEnrolledStudent\(student\)\)/,'Initial class marks roster must reject inactive students');
assert.match(marks,/latestRoster\.students\.some\(student=>!isActiveEnrolledStudent\(student\)\)/,'Class marks review must recheck inactive students');
assert.match(marks,/roster\.students\.some\(student=>!isActiveEnrolledStudent\(student\)\)\|\|loadedIds\.size!==roster\.count/,'Downloaded marks review must reject inactive students');
const marksHtml=read('marks-entry.html');
assert.doesNotMatch(marks,/inMemoryPersistence|initializeApp\(/,'Marks module must not create a second Firebase app');
assert.doesNotMatch(marksHtml,/id="config"/,'Manual Firebase JSON must remain removed');
assert.match(marksHtml,/id="save" disabled/,'Raw marks save must stay disabled');
assert.match(marksHtml,/id="saveClassMarks" disabled/,'Class publication must stay disabled');
const computerCode=read('computer-marks-console.mjs');
assert.match(computerCode,/\$\('save'\)\.disabled=true/,'Legacy fixed-limit Computer marks must never be enabled');
assert.doesNotMatch(computerCode,/createComputerComponentMark\(/,'Legacy fixed-limit Computer marks must not be written');
const computerHtml=read('computer-marks.html');
assert.doesNotMatch(computerHtml,/id="config"/,'Computer components must not require manual Firebase JSON');
const teacherHtml=read('teacher-assigned-class.html');
assert.doesNotMatch(teacherHtml,/id="config"/,'Teacher roster must not require manual Firebase JSON');
const assignmentsCode=read('assignments-console.mjs');
assert.match(assignmentsCode,/data\.schoolId!==selectedSchoolId\|\|data\.class!==schoolClass/,'Assignment options must reject cross-school and wrong-class records');
assert.match(assignmentsCode,/rows\.filter\(row=>row\.active!==false&&\(collection!=='subjects'\|\|row\.active===true\)\)/,'Inactive students and subjects must not be selectable');
assert.match(assignmentsCode,/collection==='students'\?1500:500/,'Assignment option lists must enforce bounded class size');
assert.match(assignmentsCode,/auth\.currentUser\?\.uid===actor\?\.uid&&schoolId===actor\?\.schoolId/,'Post-write status must not display under a changed school session');
assert.match(assignmentsCode,/request!==loadRequest/,'Assignment loading must reject superseded roster requests');
assert.match(assignmentsCode,/loadRequest\+\+;studentsLoaded=false/,'Class changes must invalidate pending roster loads');
assert.match(assignmentsCode,/onAuthStateChanged\(auth,user=>/,'Assignment screen must invalidate changed auth');
assert.match(assignmentsCode,/const session=await verifySchoolSession\(\{schoolId,uid:actor\.uid/,'Assignment write must reverify school membership');
assert.match(assignmentsCode,/session\.role!=='school_admin'/,'Assignment write must reject non-admin');
const assignmentsHtml=read('assignments.html');
assert.doesNotMatch(assignmentsHtml,/id="config"/,'Assignments must not require manual Firebase JSON');
const examsHtml=read('exams.html');
assert.doesNotMatch(examsHtml,/id="config"/,'Exams must not require manual Firebase JSON');
const subjectsHtml=read('subjects.html');
assert.doesNotMatch(subjectsHtml,/id="config"/,'Subjects must not require manual Firebase JSON');
const recordsHtml=read('records.html');
assert.doesNotMatch(recordsHtml,/id="config"/,'Records must not require manual Firebase JSON');
const schoolAdminHtml=read('school-admin.html');
assert.doesNotMatch(schoolAdminHtml,/id="config"/,'School Admin must not require manual Firebase JSON');
const hub=read('index.html');
assert.match(hub,/विद्यार्थी, हाजिरी, विद्यालय विवरण र अङ्क प्रविष्टिमा साझा लगइन प्रयोग गर्न सकिन्छ/);
assert.doesNotMatch(hub,/currently ask you to sign in again/);
const dashboard=read('dashboard-console.mjs');
assert.match(dashboard,/destination\.searchParams\.set\('schoolId',current\.schoolId\)/);
assert.match(dashboard,/MAX_IDLE_MS=60\*60\*1000/);
assert.match(dashboard,/await enforceSchoolIdle\(auth,authSdk\)/,'Dashboard must honor shared idle expiry');
assert.match(dashboard,/if\(!touchSchoolActivity\(\)\)/,'Dashboard interaction must not revive expired session');
assert.match(dashboard,/sessionStorage\.removeItem\(SCHOOL_SELECTION_KEY\)/,'School selection must clear on logout or expiry');
assert.match(dashboard,/restoreVerifiedSchool\(\)/,'Dashboard must restore verified school after navigation');
assert.match(dashboard,/onAuthStateChanged\(auth,user=>\{if\(verified&&user\?\.uid!==verified\.uid\)\{sessionStorage\.removeItem\(SCHOOL_SELECTION_KEY\)/,'Auth changes must clear stale school selection');
assert.match(dashboard,/catch\(e\)\{if\(superseded\(\)\)return;if\(offerSessionRecovery\(e,current\.schoolId,current\.uid\)\)return;sessionStorage\.removeItem\(SCHOOL_SELECTION_KEY\);clear\(\);message\('विद्यालय अनुमति/,'School membership failure must clear stale selection');
console.log('PASS: V47 shared school session wiring checks');

const routeHint=read('school-paths.mjs');
assert.match(routeHint,/if\(params\.has\('schoolId'\)\)return params\.get\('schoolId'\)/,'Explicit school scope always wins');
assert.match(routeHint,/source\?\.getItem\('smss-v47-dashboard-school'\)/);
assert.match(routeHint,/return id\?validateSchoolId\(id\):null/);
assert.doesNotMatch(routeHint,/\.setItem\(|\.removeItem\(|localStorage|signIn|setDoc|updateDoc/,'Routing hint cannot write storage, change auth or data');
const primary=read('primary-assessment-reference-console.mjs');
// The standalone route hint is a default only; the native workspace receives the verified dashboard school.
assert.match(primary,/requestedSchool=schoolRouteHint\(location\.search\)/);
assert.match(primary,/const sid=validateSchoolId\(requestedSchool\|\|''\)/);
assert.match(primary,/connection\?\?await connectSchoolFirebase\(\)/);
assert.match(primary,/!await enforceSchoolIdle\(auth,authSdk\)\|\|!active\(\)/);
assert.match(primary,/verifySchoolSession\(\{schoolId:sid,uid,readDocument:/);
assert.match(primary,/api\.getDocFromServer\(api\.doc\(db,\.\.\.path\.split\('\/'\)\)\)/);
assert.match(primary,/auth\.currentUser\?\.uid!==uid\|\|\(expectedRole&&session\.role!==expectedRole\)/);
assert.match(primary,/unsubscribe\?\.\(\)/);
const nativePrimary=read('native-primary-assessment-view.mjs');
assert.match(nativePrimary,/allowed!==true/);
assert.match(nativePrimary,/mountPrimaryAssessment\(\{root,connection,requestedSchool:member\.schoolId,expectedRole:member\.role,isCurrent/);

for(const name of ['students-console.mjs','school-settings-console.mjs','marks-entry-console.mjs','teacher-assigned-class-console.mjs']){
 const code=read(name);
 assert.match(code,/!freshSignIn&&!await enforceSchoolIdle\(auth,authSdk\)/,'Restored session must enforce expiry without rejecting fresh login: '+name);
 assert.match(code,/if\(freshSignIn\)startVerifiedSchoolActivity\(\)/,'Start idle clock only after fresh membership verification: '+name);
 assert.match(code,/connection\?\?await connectSchoolFirebase\(\)/,'Native workspace must reuse parent Firebase');
 assert.match(code,/unsubscribe\?\.\(\)/,'Disposed native workspace must remove auth listener');
}

// Bare same-tab module links must use only the shared non-authoritative hint.
for(const name of ["staff-console.mjs","subjects-console.mjs","exams-console.mjs","assignments-console.mjs","records-console.mjs","teacher-assigned-class-console.mjs","question-paper-console.mjs","school-archive-console.mjs"]){
 const code=read(name);
 assert.match(code,/requestedSchool=schoolRouteHint\(location\.search\)/,name+' must reuse the verified dashboard school hint');
 assert.match(code,/import \{validateSchoolId,schoolRouteHint\} from '\.\/school-paths\.mjs'/);
 assert.match(code,/verifySchoolSession|loadSchoolArchive/,name+' must independently verify school access');
}

const retry=read('school-read-retry.mjs');
assert.match(dashboard,/retrySchoolRead\(\(\)=>api\.getDocFromServer/);
assert.match(dashboard,/const isCurrent=\(\)=>!!uid&&auth\?\.currentUser\?\.uid===uid/);
assert.doesNotMatch(retry,/setDoc|updateDoc|signIn|signOut|localStorage|sessionStorage/);

assert.match(hub,/id="dashboardRetrySession" type="button" hidden/);
assert.match(dashboard,/if\(!isRecoverableSchoolSessionReadError\(error\)/);
assert.match(dashboard,/if\(saved!==schoolId\)return false;\s*clear\(\);\s*pendingSessionRecovery=\{schoolId,uid\}/);
assert.match(dashboard,/if\(offerSessionRecovery\(e,saved,uid\)\)return/);
assert.match(dashboard,/if\(auth\?\.currentUser\?\.uid!==p\.uid\|\|saved!==p\.schoolId\)/);
assert.match(dashboard,/try\{await restoreVerifiedSchool\(\)\}/);
assert.match(dashboard,/pendingSessionRecovery&&user\?\.uid!==pendingSessionRecovery\.uid/);
console.log('PASS manual transient session recovery: same identity and scope, no visible verified access, no automatic retry');
