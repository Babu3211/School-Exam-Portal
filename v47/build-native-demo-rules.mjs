// Build only the dedicated demo project's rules from the exact V47 baseline.
// Never deploy this output to V47 production or V46.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const src=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const start=src.indexOf('    match /schools/{sid} {'),end=src.lastIndexOf('    match /{document=**} { allow read, write: if false; }');
assert.ok(start>0&&end>start);
const head=src.slice(0,start),body=src.slice(start,end),tail=src.slice(end);
let guarded=0;
const updated=body.replace(/\ballow\s+([a-z,\s]+):\s*if\s+([^;]+);/g,(_,ops,condition)=>{
 guarded++;return 'allow '+ops+': if demoWindow(sid) && ('+condition.trim()+');';
});
assert.equal(guarded,(body.match(/\ballow\s+[a-z,\s]+:\s*if\s+/g)||[]).length);
assert.ok(guarded>50,'Expected actual school rule clauses');
const gate=`
    function registrationReviewer() {
      return request.auth != null && request.auth.uid != 'smss-public-demo-admin'
        && request.auth.token.get('email_verified', false) == true
        && request.auth.token.firebase.sign_in_provider == 'google.com'
        && request.auth.token.get('smssRegistrationReviewer', false) == true;
    }
    function demoWindow(sid) {
      let c = get(/databases/$(database)/documents/native_demo_control/999999999).data;
      return sid == '999999999' && c.schoolId == sid && c.scope == 'native-v47-synthetic-demo'
        && c.get('publicEnabled', false) == true
        && c.resetting == false && c.expiresAt is timestamp && request.time < c.expiresAt;
    }
    // Registration intake is deliberately outside the reset scope. Authenticated,
    // verified Google applicants can create exactly one pending request per UID.
    // Only a separately granted verified reviewer may read the private applications.
    // Review is not school creation. Only two terminal review decisions are allowed.
    match /school_registration_requests/{uid} {
      function validRequest(d) {
        return d.keys().hasOnly(['schoolName','iemisCode','district','localLevel','ward','headTeacher','contactPerson','mobile','email','students','staff','services','notes','applicantUid','status','submittedAt'])
          && d.keys().hasAll(['schoolName','iemisCode','district','localLevel','ward','headTeacher','contactPerson','mobile','email','students','staff','services','notes','applicantUid','status','submittedAt'])
          && d.applicantUid == uid && d.status == 'pending' && d.submittedAt == request.time
          && d.schoolName is string && d.schoolName.size() >= 3 && d.schoolName.size() <= 160
          && d.iemisCode is string && d.iemisCode.matches('^[0-9]{5,20}$') && d.iemisCode != '999999999'
          && d.district is string && d.district.size() > 0 && d.district.size() <= 80
          && d.localLevel is string && d.localLevel.size() > 0 && d.localLevel.size() <= 100
          && d.ward is string && d.ward.matches('^[0-9]{1,3}$') && !d.ward.matches('^0+$')
          && d.headTeacher is string && d.headTeacher.size() > 0 && d.headTeacher.size() <= 120
          && d.contactPerson is string && d.contactPerson.size() > 0 && d.contactPerson.size() <= 120
          && d.mobile is string && d.mobile.matches('^[+0-9 ()-]{7,20}$')
          && d.email is string && d.email == request.auth.token.email && d.email.size() <= 254
          && d.students is string && d.students.matches('^[0-9]{0,6}$')
          && d.staff is string && d.staff.matches('^[0-9]{0,6}$')
          && d.services is string && d.services.size() <= 250
          && d.notes is string && d.notes.size() <= 500;
      }
      allow create: if get(/databases/$(database)/documents/native_demo_control/999999999).data.get('registrationEnabled', false) == true
        && request.auth != null && request.auth.uid == uid
        && uid != 'smss-public-demo-admin' && request.auth.token.email_verified == true
        && request.auth.token.firebase.sign_in_provider == 'google.com'
        && validRequest(request.resource.data);
      allow get, list: if registrationReviewer();
      allow update: if registrationReviewer() && resource.data.status == 'pending'
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','reviewedAt','reviewedBy'])
        && request.resource.data.status in ['approved','rejected']
        && request.resource.data.reviewedAt == request.time
        && request.resource.data.reviewedBy == request.auth.uid;
      allow delete: if false;
    }
`;
const rules=head+gate+updated+tail;
assert.ok(rules.includes('match /school_registration_requests/{uid}'));
writeFileSync(new URL('./firestore.native-demo.generated.rules',import.meta.url),rules);
console.log('Generated dedicated-demo-only rules:',guarded,'expiry-guarded school rules; create-only verified registration intake');
