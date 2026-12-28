import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integratedCandidateRules} from '../v47/experiments/spark-reviewed-class-save/integrated-candidate-rules.mjs';
import {readAcademicRulesBase,extractAcademicRulesBase} from '../v47/accounting/read-academic-rules-base.mjs';
// The exact reviewed finance fragment has its own bounded structural and emulator tests.
// Academic structure is checked on the reviewed baseline before the Teacher direct-Save addition.
const {baseRules:canonical}=extractAcademicRulesBase(readFileSync(new URL('../v47/diagnostics/academic-rules-before-teacher.rules',import.meta.url),'utf8'),JSON.parse(readFileSync(new URL('../v47/firestore.indexes.json',import.meta.url),'utf8')));
// The only new allowances are the exact activated reviewed Save block and
// opted-in Viewer roster get. Check the full canonical bytes before removing
// those two separately bounded additions for the unchanged legacy assertions.
assert.equal(integratedCandidateRules(),readFileSync(new URL('../v47/diagnostics/academic-rules-before-teacher.rules',import.meta.url),'utf8'));
// Canonical Rules = academic baseline + assignment-scoped Teacher direct Main Ledger Save.
// Canonical = teacher candidate + Classes 9/10 elective roster edits + Online Result edits.
// Then the Leave and remarks kept beside daily attendance, and last the Darta / Chalani registers.
const notes=await import('../v47/diagnostics/attendance-notes-candidate-rules.mjs');
const letters=await import('../v47/diagnostics/letter-book-candidate-rules.mjs');
const streams=await import('../v47/diagnostics/streams-9-10-candidate-rules.mjs');
assert.equal(streams.streams910CandidateRules(),readFileSync(new URL('../v47/firestore.rules',import.meta.url),'utf8'));
assert.ok(letters.BLOCK.length<5600,'Unexpected letter book rules expansion');
assert.equal((letters.BLOCK.match(/allow\s+/g)||[]).length,8);
assert.doesNotMatch(letters.BLOCK,/allow\s+(?:read|write)\s*:|canRead|'teacher'|'viewer'/);
assert.equal(letters.BLOCK.split('allow delete: if false;').length-1,2);
assert.ok(notes.BLOCK.length<2600,'Unexpected attendance notes rules expansion');
assert.equal((notes.BLOCK.match(/allow\s+/g)||[]).length,4);
assert.doesNotMatch(notes.BLOCK,/allow\s+(?:read|write)\s*:/);
for(const guard of ["match /attendance_notes/{id} {","memberRole(sid, 'teacher') && a.schoolId == sid && a.uid == request.auth.uid","a.classId == classId && a.subjectId == 'attendance' && a.active == true","d.keys().hasOnly(['schoolId','studentId','class','date','leave','remark'])","d.schoolId == sid","id == d.date + '_' + d.studentId","d.remark.size() <= 160","s.schoolId == sid && s.class == d.class && s.get('active',true) == true","affectedKeys().hasOnly(['leave','remark'])","allow delete: if goneStudentRecord(resource.data);"])
 assert.ok(notes.BLOCK.includes(guard),'Attendance notes guard missing '+guard);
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
const cappedBase=rules.replace('newIds.size()==oldIds.size()+1 && newIds.size()<=1500','newIds.size()==oldIds.size()+1 && newIds.size()<=100').replaceAll('d.rosterCount <= 1500','d.rosterCount <= 100').replace('Security Rules cannot inspect all 1,500 component scores','Security Rules cannot inspect all 100 component scores');
assert.equal(canonical.replace(saved,'').replace(viewer,'').replace(currentCdcBlock,priorCdcBlock),cappedBase,'Only the reviewed Save, Viewer get, CDC block and 100-student cap may change');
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
 'allow get: if canAdmin(sid);',
 "allow create: if memberRole(sid,'school_admin') && validPrivateReview();",
 'allow list, update, delete: if false;'
])assert.ok(reviewBlock.includes(guard),'Private review guard missing '+guard);
assert.equal((reviewBlock.match(/allow\s+/g)||[]).length,3,'Unexpected private review permissions');
assert.doesNotMatch(reviewBlock,/allow\s+(?:read|write)\s*:/);
 // Canonical CDC records are a separately bounded, append-only allowance.
 const activatedRules=integratedCandidateRules();
 const cdcStart=activatedRules.indexOf('      // Canonical CDC evidence: tenant-scoped, assignment-checked, append-only.');
 const cdcEndMarker='        allow update, delete: if false;\n      }';
 const cdcSecondEnd=activatedRules.indexOf(cdcEndMarker,activatedRules.indexOf('match /cdc_serofero_indicators/{id}',cdcStart));
 const cdcEnd=cdcSecondEnd<0?-1:cdcSecondEnd+cdcEndMarker.length;
 assert.ok(cdcStart>=0&&cdcEnd>cdcStart,'Dedicated canonical CDC rule block required');
 const cdcBlock=activatedRules.slice(cdcStart,cdcEnd);
 assert.ok(cdcBlock.length<8000,'Unexpected canonical CDC rule expansion');
 assert.equal(activatedRules.split('match /cdc_observations/{id}').length-1,1);
 assert.equal(activatedRules.split('match /cdc_serofero_indicators/{id}').length-1,1);
 for(const guard of [
  "memberRole(sid, 'teacher') && exists(assignmentPath)",
  "get(assignmentPath).data.get('active',false) == true",
  "get(studentPath).data.get('schoolId','') == sid",
  "get(schoolPath(sid)).data.get('academicWriteFrozen',false) == false",
  "get(subjectPath).data.get('active',false) == true",
  "d.createdBy == request.auth.uid",
  "d.createdAt == request.time",
  "d.level is int && d.level >= 1 && d.level <= 4",
  "d.indicators.size() == 4",
  "allow create: if validObservation();",
  "allow create: if validIndicator();",
  "allow update, delete: if false;"
 ])assert.ok(cdcBlock.includes(guard),'Canonical CDC guard missing '+guard);
 assert.equal((cdcBlock.match(/allow\s+/g)||[]).length,6);
 assert.doesNotMatch(cdcBlock,/allow\s+(?:read|write)\s*:/);

// Bound and inspect the compact-roster addition separately; the original
// global allowance remains unchanged. Preserve the legacy student validator.
const rosterStart=rules.indexOf('      // Privileged bootstrap state');
const rosterEnd=rules.indexOf('      match /students/{id} {',rosterStart);
assert.ok(rosterStart>=0&&rosterEnd>rosterStart);
const rosterBlock=rules.slice(rosterStart,rosterEnd);
assert.ok(rosterBlock.length<5400,'Unexpected compact roster rule expansion');
assert.equal(rules.split('match /class_roster_manifests/{cls} {').length-1,1);
for(const guard of [
 "s.get('rosterManifestMode','legacy')=='ready'",
 "m.uid==request.auth.uid && m.schoolId==sid && m.active==true && m.role=='school_admin'",
 "after.version==before.version+1",
 "newSet.size()==newIds.size()",
 "newIds.size()==oldIds.size()+1 && newIds.size()<=1500",
 "newSet.difference(oldSet)==[id].toSet()",
 "oldSet.difference(newSet).size()==0",
 "!exists(path) && existsAfter(path)",
 "getAfter(path).data.schoolId==sid && getAfter(path).data.class==cls",
 "allow update: if loggedIn() && readyRosterAdmin()",
 "allow list,create,delete: if false;",
 "after.names.diff(before.names).affectedKeys()==[id].toSet()",
 "student.name==after.names[id] && get(p).data.name!=student.name",
 "after.diff(before).affectedKeys().hasOnly(['names','version','lastRenamed'])",
 "displayAppend(resource.data,request.resource.data,id,getAfter(path).data.name)"
])assert.ok(rosterBlock.includes(guard),'Compact roster guard missing '+guard);
assert.equal((rosterBlock.match(/allow\s+/g)||[]).length,3);
assert.doesNotMatch(rosterBlock,/allow\s+(?:read|write)\s*:/);
const rosterStudentStart=rules.indexOf('        function readyStudentAppend()',rosterEnd);
const rosterStudentEnd=rules.indexOf('      function teacherMarkAllowed',rosterStudentStart);
assert.ok(rosterStudentStart>=0&&rosterStudentEnd>rosterStudentStart);
const rosterStudentBlock=rules.slice(rosterStudentStart,rosterStudentEnd);
assert.ok(rosterStudentBlock.length<1500);
for(const guard of ["rosterMode()=='legacy' && canAdmin(sid)","readyRosterAdmin() && readyStudentAppend()","rosterAppend(cls,get(p).data,getAfter(p).data,id)","validStudent()","request.resource.data.class == resource.data.class","resource.data.get('active',true)==true","readyStudentDisplayMatches()","getAfter(p).data.names[id]==request.resource.data.name","allow delete: if false;"])assert.ok(rosterStudentBlock.includes(guard),'Student roster guard missing '+guard);
assert.equal((rosterStudentBlock.match(/allow\s+/g)||[]).length,3);
assert.doesNotMatch(rosterStudentBlock,/allow\s+(?:read|write)\s*:/);

 // Independently bound the proposed subject-attendance namespace; retain the
 // original global budget and all existing marks/daily/finance protections.
const subjectAttendanceStart='      // Subject attendance is independent from daily boolean and legacy batch attendance.';
const subjectAttendanceEnd='      match /exams/{id} {';
const saStart=rules.indexOf(subjectAttendanceStart),saEnd=rules.indexOf(subjectAttendanceEnd,saStart);
assert.ok(saStart>=0&&saEnd>saStart);
const subjectAttendanceBlock=rules.slice(saStart,saEnd);
assert.ok(subjectAttendanceBlock.length<3300,'Unexpected subject attendance rules expansion');
assert.equal(rules.split('match /subject_attendance/{classId}/subjects/{subjectId}/days/{date}/students/{studentId}').length-1,1);
for(const guard of [
 "memberRole(sid, 'teacher') && a.schoolId == sid && a.uid == request.auth.uid",
 "a.classId == classId && a.subjectId == subjectId && a.active == true",
 "s.schoolId == sid && s.class == classId && s.active == true",
 "a.schoolId == sid && a.studentId == studentId && a.subjectId == subjectId",
 "a.class == classId && a.get('active',true) == true",
 "d.schoolId == sid && d.classId == classId && d.subjectId == subjectId && d.date == date && d.studentId == studentId",
 "d.status in ['present','absent','leave']",
 "d.remark.size() <= 300",
 "d.updatedBy == request.auth.uid",
 "s.get('active',true) == true",
 "(!(classId in ['9','10','11','12']) || enrolledUpper())",
 "allow get, list: if memberRole(sid, 'school_admin') || memberRole(sid, 'viewer') || subjectDuty();",
 "allow create: if (memberRole(sid, 'school_admin') || subjectDuty()) && validSubjectAttendance()",
 "request.resource.data.revision == 1",
 "allow update: if (memberRole(sid, 'school_admin') || subjectDuty()) && validSubjectAttendance()",
 "request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','remark','revision','updatedBy'])",
 "request.resource.data.revision == resource.data.revision + 1",
 "allow delete: if false;"
])assert.ok(subjectAttendanceBlock.includes(guard),'Subject attendance guard missing '+guard);
assert.equal((subjectAttendanceBlock.match(/allow\s+/g)||[]).length,4);
assert.doesNotMatch(subjectAttendanceBlock,/allow\s+(?:read|write)\s*:/);

// Bound only the explicitly reviewed subject-name addition, retaining the old
// global budget. The exact block check cannot hide any other permissions.
const subjectStart=rules.indexOf('      match /subjects/{id} {');
const subjectEnd=rules.indexOf('      match /subject_assignments/{id} {',subjectStart);
assert.ok(subjectStart>=0&&subjectEnd>subjectStart);
const subjectEditBlock=rules.slice(subjectStart,subjectEnd);
const priorSubjectBlock="      match /subjects/{id} {\n        function validSubject() {\n          let data = request.resource.data;\n          return data.keys().hasAll(['schoolId','name','class','active','creditHour','theoryFullMarks','practicalFullMarks'])\n            && data.schoolId == sid\n            && data.creditHour is number && data.creditHour > 0 && data.creditHour <= 100\n            && data.theoryFullMarks is number && data.theoryFullMarks >= 0\n            && data.practicalFullMarks is number && data.practicalFullMarks >= 0\n            && data.name is string && data.name.size() >= 2 && data.name.size() <= 160\n            && data.class in ['ECD','LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12']\n            && data.active == true;\n        }\n        allow get, list: if canRead(sid);\n        allow create: if canAdmin(sid) && validSubject();\n        // Existing subjects may be missing creditHour. School Admin may add only\n        // this missing field; no other subject or marks configuration may change.\n        allow update: if canAdmin(sid)\n          && resource.data.get('schoolId','') == sid\n          && !resource.data.keys().hasAny(['creditHour'])\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['creditHour'])\n          && request.resource.data.creditHour is number\n          && request.resource.data.creditHour > 0 && request.resource.data.creditHour <= 100;\n        allow delete: if false;\n      }\n";
const reviewedSubjectEditBlock="      match /subjects/{id} {\n        function validSubject() {\n          let data = request.resource.data;\n          return data.keys().hasAll(['schoolId','name','class','active','creditHour','theoryFullMarks','practicalFullMarks'])\n            && data.schoolId == sid\n            && data.creditHour is number && data.creditHour > 0 && data.creditHour <= 100\n            && data.theoryFullMarks is number && data.theoryFullMarks >= 0\n            && data.practicalFullMarks is number && data.practicalFullMarks >= 0\n            && data.name is string && data.name.size() >= 2 && data.name.size() <= 160\n            && data.class in ['ECD','LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12']\n            && data.active == true;\n        }\n        allow get, list: if canRead(sid);\n        allow create: if canAdmin(sid) && validSubject();\n        // Name-only correction; grades 9/10 require linked elective review.\n        // Missing legacy creditHour repair remains separately restricted.\n        allow update: if canAdmin(sid)\n          && resource.data.get('schoolId','') == sid\n          && ((resource.data.active == true\n              && resource.data.class in ['ECD','LKG','UKG','1','2','3','4','5','6','7','8','11','12']\n              && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name'])\n              && request.resource.data.name is string\n              && request.resource.data.name.size() >= 2 && request.resource.data.name.size() <= 160)\n            || (!resource.data.keys().hasAny(['creditHour'])\n              && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['creditHour'])\n              && request.resource.data.creditHour is number\n              && request.resource.data.creditHour > 0 && request.resource.data.creditHour <= 100));\n        allow delete: if false;\n      }\n";
assert.equal(subjectEditBlock,reviewedSubjectEditBlock,'Unexpected subject permissions');
assert.equal((subjectEditBlock.match(/allow\s+/g)||[]).length,4);
assert.ok(subjectEditBlock.length-priorSubjectBlock.length<450);
const normalizedRules=rules.replace(adminBlock,'').replace(subjectEditBlock,priorSubjectBlock).replace(subjectAttendanceBlock,'').replace(rosterBlock,'').replace(rosterStudentBlock,'        allow create: if canAdmin(sid) && validStudent();\n        allow update: if canAdmin(sid) && validStudent() && immutableSchool(sid)\n          && request.resource.data.class == resource.data.class;\n        allow delete: if false;\n      }\n').replace(missingBlock,'').replace('teacherMayReadMissingDraft() || ','').replace(worksheetBlock,'').replace(reviewBlock,'').replace(cdcBlock,'');
assert.ok(normalizedRules.length-activity.length-viewBlock.length-staff.length<40000,'Unexpected Firestore rules expansion outside bounded additions');
for(const guard of ["activeMember(sid) && request.auth.uid == uid","d.keys().hasOnly(['schoolId','uid','lastSeen'])","d.schoolId == sid && d.uid == uid && d.lastSeen == request.time","allow list: if canAdmin(sid);","request.time >= resource.data.lastSeen + duration.value(15,'m')","allow delete: if false;"])
 assert.ok(activity.includes(guard),'Activity guard missing: '+guard);
assert.equal((activity.match(/allow\s+(?:create|update)\s*:/g)||[]).length,2);
assert.doesNotMatch(activity,/allow\s+write\s*:/);

const teacherDraftBlock=rules.split('match /teacher_mark_drafts/{teacherUid} {')[1]?.split('      // Complete-class DRAFT only.')[0]??'';
assert.ok(teacherDraftBlock.length>1500&&teacherDraftBlock.length-missingBlock.length-'teacherMayReadMissingDraft() || '.length<7000,
 'Exactly one bounded teacher-only class draft block required');
for(const guard of [
 "memberRole(sid, 'teacher')",
 'request.auth.uid == teacherUid',
 "d.format == 'smss-v47-teacher-class-draft-v1'",
 "d.state == 'draft'",
 'function teacherMayReadDraft()',
 'get(duty).data.get(\'active\',false) == true',
 "get(currentTeacherAssignment()).data.get('active', false) == true",
 "get(config).data.get('active', false) == true",
 "request.resource.data.revision == resource.data.get('revision', 0) + 1",
 'allow delete: if false;'
])assert.ok(teacherDraftBlock.includes(guard),'Teacher Draft rule missing '+guard);
assert.equal((rules.match(/match \/teacher_mark_drafts\/\{teacherUid\}/g)||[]).length,1,
 'Teacher class draft path must not be duplicated');
assert.equal((rules.match(/match \/class_mark_drafts\/\{id\}/g)||[]).length,1,
  'Exactly one bounded non-official draft collection required');
assert.match(rules,/request\.resource\.data\.revision == resource\.data\.get\('revision', 0\) \+ 1/,
  'Draft updates must use compare-and-swap revision');
assert.match(rules,/d\.state == 'draft'/,'Draft collection may not publish results');
assert.equal((rules.match(/match \/\{document=\*\*\}/g)||[]).length,1,'Default deny must remain unique');
assert.ok(rules.trimEnd().endsWith('}'),'Rules missing final closing brace');
console.log('V47 current Firestore rules structural contract passed; emulator authorization remains mandatory');

// Run the exhaustive term allowlist parity gate as part of the Firestore rules CI suite.
await import('../v47/test-term-rules-parity.mjs');
