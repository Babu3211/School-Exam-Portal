import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const html=readFileSync('v47/attendance.html','utf8'),js=readFileSync('v47/attendance-console.mjs','utf8');assert.match(html,/attendance-console\.mjs/);for(const term of ['ECD','12','studentId','present','schoolClass'])assert.ok(html.includes(term));for(const term of ['createSchoolStore','saveReviewedSchoolAttendance','nepalGregorianDate','connectSchoolFirebase','verifySchoolSession'])assert.ok(js.includes(term));assert.match(js,/actor\.role!=='school_admin'/);assert.doesNotMatch(js,/localStorage|updateDoc|deleteDoc/);assert.match(html,/id="rosterLoad"/);assert.match(html,/id="rosterRows"/);assert.match(js,/loadClassRoster/);assert.match(js,/rosterEpoch/);assert.match(js,/loadAttendanceByClassDate/);assert.doesNotMatch(js,/store\.listPage\('attendance'/);assert.match(html,/id="bulkSave"/);assert.match(js,/saveLoadedClassAttendance/);assert.match(js,/onProgress/);assert.match(js,/rosterSelections/);assert.match(js,/for\(const id of savedIds\)rosterSelections\.delete\(id\)/,'Saved rows must be cleared from pending selections');
assert.match(js,/auth.currentUser\?\.uid!==uid/);
assert.match(js,/schoolId!==selectedSchool/);
assert.match(js,/savingAttendance=true/);assert.match(js,/if\(!active\(\)\|\|savingAttendance\)return/);assert.match(js,/select\.disabled=savingAttendance/);assert.match(js,/\$\('logout'\)\.disabled=true/);
const sharedFirebase=readFileSync('v47/school-firebase-client.mjs','utf8');assert.match(sharedFirebase,/browserSessionPersistence/);assert.match(js,/function reset\(\)\{attendanceReviewInProgress=false;epoch\+\+;busy=false;cursor=null/);
assert.match(js,/function resetRoster\(\)\{if\(!active\(\)\|\|savingAttendance\)return;rosterEpoch\+\+;rosterBusy=false/);
assert.match(js,/rosterEpoch\+\+;rosterBusy=false;rosterCursor=null;rosterStudents=\[\]/);
assert.match(js,/\$\('save'\)\.onclick=async\(\)=>\{if\(!active\(\)\|\|!dailyAllowed\|\|savingAttendance\)return;const button=\$\('save'\),reviewed=rosterStatus\(\$\('studentId'\)\.value\.trim\(\)\);let committed=false;savingAttendance=true/);
assert.match(js,/dailyArea\.hidden=!dailyAllowed/);
assert.match(js,/if\(dailyAllowed\)await load\(true\)/);
assert.match(js,/async function showRoster\(reset=false\)\{if\(!dailyAllowed\|\|savingAttendance/);
assert.match(js,/savingAttendance=false;if\(committed&&active\(\)\)reset\(\);else if\(active\(\)\)\{\$\('next'\)\.disabled=nextWasDisabled;refreshSavedRosterStatus\(\);\}button\.disabled=!/);assert.match(js,/attendanceReviewRequired/,'Partial attendance must demand reread before retry');assert.match(js,/\$\('logout'\)\.disabled=false/);
console.log('V47 attendance UI static tests passed');

assert.match(js,/!freshSignIn&&!await enforceSchoolIdle\(auth,authSdk\)/);
assert.match(js,/connection\?\?await connectSchoolFirebase\(\)/);
assert.match(js,/expectedRole&&session.role!==expectedRole/);
assert.match(js,/disposed=true;epoch\+\+;rosterEpoch\+\+;legacyEpoch\+\+/);
assert.match(js,/unsubscribe\?\.\(\)/);

assert.match(js,/setRevisionAction\(\$\('save'\),\['Present','Absent'\]\.includes\(state\)\?1:0/);
assert.match(js,/committed=true;status/);

assert.match(js,/expectedPresent=reviewed==='Present'\?true:reviewed==='Absent'\?false:null/);
assert.match(js,/saveReviewedSchoolAttendance\(\{db,api,actor,schoolId,input,expectedPresent,assertSession\}\)/);
assert.match(js,/saveAssignedTeacherAttendance\(\{db,api,actor,schoolId,input,expectedPresent,assertSession\}\)/);
