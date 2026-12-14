import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('.',import.meta.url);
const js=readFileSync(new URL('report-preview-console.mjs',root),'utf8');
const html=readFileSync(new URL('report-preview.html',root),'utf8');
assert.match(js,/connectSchoolFirebase\(/,'Report uses shared V47 school Firebase app');
assert.match(js,/startVerifiedSchoolActivity\(/,'Fresh login starts school activity timer');
assert.match(js,/enforceSchoolIdle\(/,'Existing login must pass idle timeout');
assert.match(js,/createV46ReadOnlyBridge\(/,'Verified tenant-scoped report read is mandatory');
assert.match(js,/currentSession\(current,credential\.user\.uid\)/,'Async login must reject replaced auth sessions');
assert.match(js,/authSdk\.onAuthStateChanged\(/,'Report must invalidate when auth changes');
assert.match(js,/verifiedUid:credential\.user\.uid/,'Loaded preview must bind to the authenticated user');
assert.match(js,/signedUid=credential\.user\.uid/,'Failed login cleanup must be bound to the signed-in identity');
assert.match(js,/if\(freshSignIn&&signedUid&&auth\?\.currentUser\?\.uid===signedUid\)await authSdk\.signOut\(auth\)/,'Failed report authorization must not log out a different shared school session');
assert.doesNotMatch(html,/id="config"/,'No pasted Firebase configuration requested');
assert.doesNotMatch(js,/JSON\.parse\(\$\('config'\)/,'No user-supplied Firebase project accepted');
assert.match(html,/id="coverageRun"/,'Roster coverage controls remain available');
assert.match(js,/coverageSubject/,'Coverage inspection must be enabled on verified load');
assert.match(js,/if\(requestedSchool&&auth\.currentUser\)queueMicrotask\(\(\)=>\{if\(active\(\)\)\$\('login'\)\.click\(\)\}\)/,'Dashboard report navigation reuses an existing school session');
assert.match(js,/getDocFromServer\(ref\)/,'Every report rendering action revalidates membership from Firestore server');
console.log('V47 shared school session report preview integration checks passed (static only)');

assert.match(js,/connection\?\?await connectSchoolFirebase\(\)/,'Native route reuses established connection');
assert.match(js,/if\(connection&&schoolId!==schoolHint\)throw/,'Native school scope pinned');
assert.match(js,/if\(expectedRole&&bridge\.role!==expectedRole\)throw/,'Native role pinned');
assert.match(js,/unsubscribe\?\.\(\)/,'Auth listener removed when view is disposed');
console.log('PASS same-document controller shared session and disposal contract');

// Regression: a direct report URL can recover the prior dashboard selection,
// but it cannot replace the native parent scope or bypass server membership.
assert.match(js,/const requestedSchool=schoolHint\?\?\(!connection&&auth\.currentUser\?\(savedReportSchoolHint\(sessionStorage\)\?\?trustedSchoolHint\(\)\):null\)/);
assert.match(js,/if\(schoolHint\|\|\(!connection&&savedReportSchoolHint\(sessionStorage\)\)\)queueMicrotask/);
assert.match(js,/const email=\$\('email'\)\.value,password=\$\('password'\)\.value;\s*clear\(\)/);
assert.match(js,/signInWithEmailAndPassword\(auth,email,password\)/);
assert.match(js,/\$\('password'\)\.value=''/);
console.log('PASS standalone report session recovery and password-clear ordering');
