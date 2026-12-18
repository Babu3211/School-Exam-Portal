import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integratedCandidateRules} from '../v47/experiments/spark-reviewed-class-save/integrated-candidate-rules.mjs';
import {readAcademicRulesBase,extractAcademicRulesBase} from '../v47/accounting/read-academic-rules-base.mjs';
// The exact reviewed finance fragment has its own bounded structural and emulator tests.
const {baseRules:canonical}=readAcademicRulesBase();
// The only new allowances are the exact activated reviewed Save block and
// opted-in Viewer roster get. Check the full canonical bytes before removing
// those two separately bounded additions for the unchanged legacy assertions.
assert.equal(integratedCandidateRules(),readFileSync(new URL('../v47/firestore.rules',import.meta.url),'utf8'));
const archived=readFileSync(new URL('../v47/diagnostics/reviewed-save-prior-firestore.rules',import.meta.url),'utf8');
const indexes=JSON.parse(readFileSync(new URL('../v47/firestore.indexes.json',import.meta.url),'utf8'));
const {baseRules:rules}=extractAcademicRulesBase(archived,indexes);
const startSave=canonical.indexOf('   match /spark_reviewed_class_saves/{id}{');
const endSave=canonical.indexOf('      // Fail closed: individual mark writes bypass complete-class validation.',startSave);
assert.ok(startSave>=0&&endSave>startSave);
const saved=canonical.slice(startSave,endSave);
assert.ok(saved.length<4500);
assert.equal((saved.match(/allow\s+/g)||[]).length,4);
assert.doesNotMatch(saved,/allow\s+(?:read|write)\s*:/);
for(const guard of ["sparkReviewedClassSavesEnabled',false)==true","academicWriteFrozen',false)==false","allow list,delete: if false;","d.draft==source","review.draft==source","request.resource.data.saveRevision==resource.data.saveRevision+1","request.resource.data.draft.revision>resource.data.draft.revision"])assert.ok(saved.includes(guard),'Missing reviewed Save guard '+guard);
const viewer="\n        // Candidate read-only viewer roster, only in an explicitly enabled school.\n        allow get: if memberRole(sid,'viewer') && rosterMode()=='ready' && get(schoolPath(sid)).data.get('sparkReviewedClassSavesEnabled',false)==true;";
assert.equal(canonical.split(viewer).length,2);
const priorCdcBlock=readFileSync(new URL('../v47/diagnostics/cdc-assessment-readonly.rules.fragment',import.meta.url),'utf8');
const currentCdcBlock=readFileSync(new URL('../v47/cdc-assessment.rules.fragment',import.meta.url),'utf8');
const oldCdcAssigned=`      function cdcAssigned(d) {
        let assignmentId = sid + ':' + request.auth.uid + ':' + d.className + ':' + d.subjectId;
        let assignmentPath = /databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(assignmentId);
        return memberRole(sid, 'teacher') && exists(assignmentPath)
          && get(assignmentPath).data.get('schoolId','') == sid
          && get(assignmentPath).data.get('uid','') == request.auth.uid
          && get(assignmentPath).data.get('classId','') == d.className
          && get(assignmentPath).data.get('subjectId','') == d.subjectId
          && get(assignmentPath).data.get('active',false) == true;
      }`;
const safeCdcAssigned=`      function cdcAssigned(d) {
        // Legacy/incomplete CDC rows must be safely denied, not make teacher
        // collection queries fail while evaluating a missing map property.
        let className = d.get('className', '');
        let subjectId = d.get('subjectId', '');
        let assignmentId = sid + ':' + request.auth.uid + ':' + className + ':' + subjectId;
        let assignmentPath = /databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(assignmentId);
        return className is string && className.size() > 0
          && subjectId is string && subjectId.size() > 0
          && memberRole(sid, 'teacher') && exists(assignmentPath)
          && get(assignmentPath).data.get('schoolId','') == sid
          && get(assignmentPath).data.get('uid','') == request.auth.uid
          && get(assignmentPath).data.get('classId','') == className
          && get(assignmentPath).data.get('subjectId','') == subjectId
          && get(assignmentPath).data.get('active',false) == true;
      }`;
const cappedBase=rules.replace(oldCdcAssigned,safeCdcAssigned).replace('newIds.size()==oldIds.size()+1 && newIds.size()<=1500','newIds.size()==oldIds.size()+1 && newIds.size()<=70').replaceAll('d.rosterCount <= 1500','d.rosterCount <= 70').replace('Security Rules cannot inspect all 1,500 component scores','Security Rules cannot inspect all 70 component scores');
assert.equal(canonical.replace(saved,'').replace(viewer,'').replace(currentCdcBlock,priorCdcBlock),cappedBase,'Only the reviewed Save, Viewer get, CDC block and 70-student cap may change');
console.log('PASS exact activated Save Rules, opt-in Viewer get and preserved prior academic rules');
assert.match(rules,/^rules_version = '2';/);
assert.equal(rules.split("rules_version = '2';").length-1,1);
assert.match(rules,/match \/schools\/\{sid\}/);
for(const fn of ['superAdmin()','activeSchool(sid)','activeMember(sid)','memberRole(sid, role)','canRead(sid)','canAdmin(sid)','immutableSchool(sid)','validRawMark(sid, id)','teacherMarkAllowed(sid, id)','teacherAttendanceAllowed(sid, id)']){
 assert.equal(rules.split('function '+fn).length-1,1,'Missing or duplicate '+fn);
}
for(const name of ['students','marks','attendance','exams','teacher_assignments']){
 assert.equal(rules.split('match /'+name+'/{id}').length-1,1,'Missing or duplicate '+name);
}
assert.match(rules,/match \/\{document=\*\*\} \{ allow read, write: if false; \}/);
assert.match(rules,/function activeMember\(sid\)/);
assert.match(rules,/request\.auth\.uid/);
assert.match(rules,/get\(memberPath\(sid\)\)\.data\.get\('schoolId', ''\) == sid/);
assert.match(rules,/get\(memberPath\(sid\)\)\.data\.get\('active', false\) == true/);
assert.match(rules,/request\.resource\.data\.schoolId == sid/);
assert.match(rules,/data\.theory <= 100/);
assert.match(rules,/data\.practical <= 100/);
assert.match(rules,/teacherMarkAllowed\(sid, id\)/);
assert.match(rules,/teacherAttendanceAllowed\(sid, id\)/);
assert.match(rules,/allow delete: if false;/);
// Added one small, explicit teacher-only draft collection. Keep a strict size
// ceiling AND require its role, assignment and publication isolation guards.
// The one explicit self-activity block has its own bounded budget and guards.
// All other rules retain the original 40,000-character ceiling.
const activityStart='      match /dashboard_activity/{uid} {';
const activityEnd='      // Teacher assignments are separate';
const start=rules.indexOf(activityStart),end=rules.indexOf(activityEnd,start);
assert.ok(start>=0&&end>start,'Missing dedicated activity block');
assert.equal(rules.split(activityStart).length-1,1,'Duplicate activity block');
const activity=rules.slice(start,end);
assert.ok(activity.length<1400,'Activity rules unexpectedly expanded');
const viewStart=rules.indexOf('      match /official_read_views/{id} {');
const viewEnd=rules.indexOf('      match /official_marks_pointers/{id} {',viewStart);
assert.ok(viewStart>=0&&viewEnd>viewStart);
const viewBlock=rules.slice(viewStart,viewEnd);
assert.ok(viewBlock.length<1100);
for(const guard of ['activeMember(sid) && currentView()','allow list, write: if false;','get(p).data.publicationId == resource.data.publicationId','get(p).data.contentDigest == resource.data.contentDigest','get(p).data.settingsDigest == resource.data.settingsDigest'])assert.ok(viewBlock.includes(guard),'Read view rule missing '+guard);
// Dedicated Staff block replaces the old generic Staff write permission.
const staffStart='      // Staff profile updates cannot bypass';
const staffEnd='      match /{collection}/{id} {';
const staffIndex=rules.indexOf(staffStart),staffEndIndex=rules.indexOf(staffEnd,staffIndex);
assert.ok(staffIndex>=0&&staffEndIndex>staffIndex,'Dedicated Staff rules required');
assert.equal(rules.split('match /staff/{id} {').length-1,1,'Exactly one Staff match required');
const staff=rules.slice(staffIndex,staffEndIndex);
assert.ok(staff.length<2600,'Unexpected Staff rules expansion');
for(const guard of [
 'allow get, list: if canRead(sid);',
 'allow create: if canAdmin(sid) && scopedRecord(sid)',
 'allow update: if canAdmin(sid) && immutableSchool(sid)',
 "changed.hasOnly(['authUid','email'])",
 "changed.hasAll(['authUid'])",
 "(!linked(resource.data) || !changed.hasAny(['email','emailId']))",
 "!request.resource.data.keys().hasAny(['authUid','firebaseUid','userUid','uid'])",
 "!exists(p) && existsAfter(p)",
 "getAfter(p).data.role == 'teacher' && getAfter(p).data.active == false",
 "getAfter(p).data.uid == uid && getAfter(p).data.schoolId == sid",
 "(profileEdit() || (memberRole(sid, 'school_admin') && newTeacherLink()))",
 'allow delete: if false;'
])assert.ok(staff.includes(guard),'Staff guard missing: '+guard);
assert.equal((staff.match(/allow\s+(?:create|update)\s*:/g)||[]).length,2);
assert.doesNotMatch(staff,/allow\s+write\s*:/);
const generic=rules.slice(staffEndIndex);
assert.doesNotMatch(generic,/collection in \[[^\]]*'staff'/,'Staff must not have alternate wildcard permissions');
const missingStart=rules.indexOf('          // Authorize missing-draft lookup only');
const missingEnd=rules.indexOf('          allow get: if teacherMayReadMissingDraft() || canAdmin(sid) || teacherMayReadDraft();',missingStart);
assert.ok(missingStart>=0&&missingEnd>missingStart);
const missingBlock=rules.slice(missingStart,missingEnd);
assert.ok(missingBlock.length<3000,'Unexpected missing-draft rule expansion');
for(const guard of ["loggedIn() && request.auth.uid == teacherUid && !exists(target)","missingDraftMember(get(schoolPath(sid)).data, get(memberPath(sid)).data)","missingDraftDuty(get(config).data)","s.get('active',false) == true","m.get('active',false) == true","m.get('uid','') == teacherUid","m.get('schoolId','') == sid","m.get('role','') == 'teacher'","c.get('schoolId','') == sid","c.get('active',false) == true","id == c.classId + '_' + c.subjectId + '_' + c.examId","missingDraftDependencies(c,get(subject).data,get(duty).data)","s.get('schoolId','') == sid","s.get('class','') == c.classId","a.get('active',false) == true","a.get('uid','') == teacherUid","a.get('schoolId','') == sid","a.get('classId','') == c.classId","a.get('subjectId','') == c.subjectId"])assert.ok(missingBlock.includes(guard),'Missing first-draft guard '+guard);
assert.equal((missingBlock.match(/\bget\((?:subject|duty|config)\)/g)||[]).length,3,'Each authoritative dependency is read exactly once');
assert.doesNotMatch(missingBlock,/allow\s/);
const adminStart=rules.indexOf('      // Private Admin direct assessment.');
const adminEnd=rules.indexOf('      // Private assessment worksheet drafts;',adminStart);
assert.ok(adminStart>=0&&adminEnd>adminStart);
const adminBlock=rules.slice(adminStart,adminEnd);
assert.ok(adminBlock.length<6100,'Unexpected Admin assessment rules expansion');
assert.equal(rules.split('match /admin_assessment_drafts/{teacherUid}/classes/{classId}/subjects/{subjectId}/students/{studentId}/themes/{themeId}').length-1,1);
const worksheetStart=adminEnd;
const worksheetEnd=rules.indexOf('      // Per-student CDC assessment evidence',worksheetStart);
assert.ok(worksheetStart>=0&&worksheetEnd>worksheetStart);
const worksheetBlock=rules.slice(worksheetStart,worksheetEnd);
assert.ok(worksheetBlock.length<9500);
const validator=block=>block.slice(block.indexOf('        function validWorksheet()'),block.indexOf('        allow get:'));
assert.equal(validator(adminBlock),validator(worksheetBlock),'Admin and teacher draft validation must be identical');
const adminScope=adminBlock.slice(0,adminBlock.indexOf('        function validWorksheet()'));
for(const guard of ["loggedIn() && request.auth.uid == teacherUid && memberRole(sid,'school_admin')","classId in ['1','2','3','4','5']","themeId.matches('^[a-f0-9]{64}$')","s.get('schoolId','') == sid && s.get('class','') == classId","s.get('active',false) == true","p.get('schoolId','') == sid && p.get('class','') == classId","p.get('active',true) == true"])assert.ok(adminScope.includes(guard),'Missing Admin scope guard '+guard);
const adminPermissions=adminBlock.slice(adminBlock.indexOf('        allow get:'));
const teacherPermissions=worksheetBlock.slice(worksheetBlock.indexOf('        allow create: if worksheetScope()'),worksheetBlock.indexOf('      // School-specific, immutable 2083 local curriculum source;'));
assert.equal(adminPermissions,'        allow get: if worksheetScope();\n'+teacherPermissions,'Only owner get and revision writes allowed');
assert.doesNotMatch(adminScope,/allow\s/);
assert.doesNotMatch(adminBlock,/allow\s+(?:read|write)\s*:/);
for(const subject of ['math','science','social','nepali','english','health'])assert.ok(worksheetBlock.includes('smss-v47-primary-'+subject+'-support-draft-v1'));
assert.ok(worksheetBlock.includes("match /primary_local_curricula/{id}"));
assert.ok(worksheetBlock.includes("allow list, update, delete: if false;"));
assert.ok(worksheetBlock.includes("d.format == 'smss-v47-primary-local-draft-v1'"));
assert.ok(worksheetBlock.includes("allow get: if worksheetScope() || (memberRole(sid,'school_admin')"));
assert.ok(worksheetBlock.includes('allow create: if worksheetScope() && validWorksheet()'));
assert.ok(worksheetBlock.includes('allow update: if worksheetScope() && validWorksheet()'));
assert.ok(worksheetBlock.includes('d.rowDates.size()*4 == d.ratings.size()*10'));
assert.ok(worksheetBlock.includes("!('rowDates' in resource.data) || 'rowDates' in request.resource.data"));
for(const guard of ["request.auth.uid == teacherUid","m.get('role','') == 'teacher'","m.get('schoolId','') == sid","p.get('schoolId','') == sid","p.get('class','') == classId","p.get('active',true) == true","a.get('uid','') == teacherUid","a.get('classId','') == classId","a.get('subjectId','') == subjectId","a.get('active',false) == true","d.format == 'smss-v47-primary-math-draft-v1'","d.format == 'smss-v47-primary-science-draft-v1' && classId in ['4','5']","d.format == 'smss-v47-primary-social-draft-v1' && classId in ['4','5']","d.format == 'smss-v47-primary-nepali-draft-v1' && classId in ['4','5']","d.format == 'smss-v47-primary-english-draft-v1' && classId in ['4','5']","d.format == 'smss-v47-primary-health-draft-v1' && classId in ['4','5']","d.format == 'smss-v47-primary-lower-nepali-regular-draft-v1' && classId in ['1','2','3']","d.format == 'smss-v47-primary-lower-nepali-support-draft-v1' && classId in ['1','2','3']","d.format == 'smss-v47-primary-lower-english-regular-draft-v1' && classId in ['1','2','3']","d.format == 'smss-v47-primary-lower-english-support-draft-v1' && classId in ['1','2','3']","d.format == 'smss-v47-primary-lower-serophero-regular-draft-v1' && classId in ['1','2','3']","d.format == 'smss-v47-primary-lower-serophero-support-draft-v1' && classId in ['1','2','3']","request.resource.data.revision == resource.data.revision + 1","allow list, delete: if false;"])assert.ok(worksheetBlock.includes(guard),'Assessment draft guard missing '+guard);
assert.doesNotMatch(worksheetBlock,/allow\s+write\s*:/);
// One separately bounded, immutable PRIVATE review namespace. Do not raise the
// global rules budget or allow any writes to official mark namespaces.
const reviewStart='      // Firebase-only private review snapshot.';
const reviewEnd='      // Fail closed: individual mark writes bypass complete-class validation.';
const reviewIndex=rules.indexOf(reviewStart),reviewEndIndex=rules.indexOf(reviewEnd,reviewIndex);
assert.ok(reviewIndex>=0&&reviewEndIndex>reviewIndex,'Dedicated private review rule required');
const reviewBlock=rules.slice(reviewIndex,reviewEndIndex);
assert.ok(reviewBlock.length<2300,'Unexpected private review rule expansion');
assert.equal(rules.split('match /class_mark_draft_reviews/{draftId}/revisions/{revisionId}').length-1,1);
for(const guard of [
 "d.format == 'smss-v47-private-class-review-v1'",
 'd.schoolId == sid && d.draftId == draftId',
 'd.reviewedBy == request.auth.uid && d.reviewedAt == request.time',
 'd.draft.schoolId == sid',
 "d.draft.settingsId == draftId && d.draft.state == 'draft'",
 "revisionId == 'r' + string(d.draft.revision)",
 'exists(source) && d.draft == get(source).data',
 'get(config).data.schoolId == sid',
 'get(config).data.id == draftId && get(config).data.active == true',
 'd.components == get(config).data.components',