// V47 student delete Rules. Canonical v47/firestore.rules = login branding candidate + these exact
// edits: School Admin deletes a student together with everything of that student (dependents only
// after the student is gone, classmates' rows unchanged), and Viewers keep reading saved marks
// after a name correction. Candidate only: building it never deploys Rules.
import {loginBrandingCandidateRules} from './login-branding-candidate-rules.mjs';
export const studentDeleteEdits=Object.freeze([
[
"        allow list,delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n",
"        allow list,delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && resource.data.ids.size() == 1 && studentGone(resource.data.ids[0]);\n"
],
[
"            || smSettingsGone(d.get('classId', d.get('class', '')), d.get('subjectId', ''), d.get('examId', d.get('term', ''))));\n      }\n",
"            || smSettingsGone(d.get('classId', d.get('class', '')), d.get('subjectId', ''), d.get('examId', d.get('term', ''))));\n      }\n      // Student delete (School Admin). The student document, its row in the class roster and the\n      // delete marker change in ONE commit; what belonged to the student may go only after that.\n      // Shared class records keep every other student's row untouched.\n      function studentDoc(id) { return /databases/$(database)/documents/schools/$(sid)/students/$(id); }\n      function deleteMarker(id) { return /databases/$(database)/documents/schools/$(sid)/student_delete_pending/$(id); }\n      // Deleted through this marker; a record whose student was never here stays protected.\n      function studentGone(id) {\n        return id is string && id.matches('^[A-Za-z0-9_-]{1,128}$') && !existsAfter(studentDoc(id))\n          && existsAfter(deleteMarker(id));\n      }\n      function goneStudentRecord(d) {\n        return smOpen() && d.get('schoolId','') == sid && studentGone(d.get('studentId',''));\n      }\n      // Exactly one row removed, and it is the row of a student who no longer exists.\n      function rowListPruned(before, after) {\n        let gone = before.entries.removeAll(after.entries);\n        return after.diff(before).affectedKeys().hasOnly(['entries','rosterCount'])\n          && after.entries.size() == before.entries.size() - 1 && after.rosterCount == after.entries.size()\n          && gone.size() == 1 && before.entries.removeAll(gone) == after.entries\n          && studentGone(gone[0].studentId);\n      }\n      // Saved ledgers written by a teacher keep rows in a map keyed by student ID.\n      function rowMapPruned(before, after, id) {\n        return after.diff(before).affectedKeys().hasOnly(['entries','rosterCount'])\n          && after.rosterCount == after.entries.size() && after.entries.size() == before.entries.size() - 1\n          && before.entries.diff(after.entries).affectedKeys() == [id].toSet() && !(id in after.entries)\n          && studentGone(id);\n      }\n      function rosterRemove(cls, before, after) {\n        let id = after.lastRemoved;\n        return after.diff(before).affectedKeys().hasOnly(['ids','names','version','lastRemoved'])\n          && before.schoolId == sid && before.classId == cls && after.version == before.version + 1\n          && id in before.ids && after.ids == before.ids.removeAll([id])\n          && (!('names' in before) ? !('names' in after)\n            : after.names is map && !(id in after.names) && before.names.diff(after.names).affectedKeys() == [id].toSet())\n          && get(studentDoc(id)).data.class == cls && studentGone(id);\n      }\n      // Lets an interrupted delete be completed later, from any device. Holds no name.\n      match /student_delete_pending/{id} {\n        allow get, list: if memberRole(sid,'school_admin');\n        allow create: if smOpen() && exists(studentDoc(id)) && studentGone(id)\n          && request.resource.data.keys().hasOnly(['schoolId','studentId','classId','rosterFrom','startedBy','startedAt'])\n          && request.resource.data.keys().hasAll(['schoolId','studentId','classId','rosterFrom','startedBy','startedAt'])\n          && request.resource.data.schoolId == sid && request.resource.data.studentId == id\n          && request.resource.data.classId == get(studentDoc(id)).data.class && request.resource.data.rosterFrom is int\n          && request.resource.data.startedBy == request.auth.uid && request.resource.data.startedAt == request.time;\n        allow delete: if smOpen() && !existsAfter(studentDoc(id));\n        allow update: if false;\n      }\n"
],
[
"              && displayRename(cls,resource.data,request.resource.data,request.resource.data.lastRenamed)));\n",
"              && displayRename(cls,resource.data,request.resource.data,request.resource.data.lastRenamed)));\n        allow update: if smOpen() && 'lastRemoved' in request.resource.data\n          && rosterRemove(cls,resource.data,request.resource.data);\n"
],
[
"            || (rosterMode()=='ready' && resource.data.get('active',true)==true && readyStudentDisplayMatches()));\n        allow delete: if false;\n",
"            || (rosterMode()=='ready' && resource.data.get('active',true)==true && readyStudentDisplayMatches()));\n        allow delete: if smOpen() && resource.data.schoolId == sid\n          && !exists(deleteMarker(id)) && existsAfter(deleteMarker(id))\n          && (rosterMode()=='legacy' || !(id in getAfter(classRosterPath(resource.data.class)).data.ids));\n"
],
[
"            && validTeacherDraft();\n",
"            && validTeacherDraft();\n          allow update: if smOpen() && resource.data.get('schoolId','') == sid && rowListPruned(resource.data, request.resource.data);\n"
],
[
"          && validClassDraft();\n",
"          && validClassDraft();\n        allow update: if smOpen() && resource.data.get('schoolId','') == sid && rowListPruned(resource.data, request.resource.data);\n"
],
[
"        allow create: if memberRole(sid,'school_admin') && validPrivateReview();\n        allow list, update, delete: if false;\n",
"        allow create: if memberRole(sid,'school_admin') && validPrivateReview();\n        // Only to take a deleted student's row out of the kept copies.\n        allow list: if memberRole(sid,'school_admin');\n        allow update: if smOpen() && resource.data.get('schoolId','') == sid\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['draft'])\n          && rowListPruned(resource.data.draft, request.resource.data.draft);\n        allow delete: if false;\n"
],
[
"    }\n    function current(d){\n",
"    }\n    // A corrected name raises the class version without touching marks: the saved class stays readable.\n    function viewable(d){return current(d,get(classRosterPath(d.classId)).data.version>=d.rosterVersion);}\n    function current(d,versionOk){\n"
],
[
"       && d.examId in ['1st','2nd','final'] && id==d.classId+'_'+d.subjectId+'_'+d.examId\n       && r.schoolId==sid && r.classId==d.classId && r.version==d.rosterVersion\n",
"       && d.examId in ['1st','2nd','final'] && id==d.classId+'_'+d.subjectId+'_'+d.examId\n       && r.schoolId==sid && r.classId==d.classId && versionOk\n"
],
[
"      && review.reviewedBy==request.auth.uid && review.draft==source && review.components==d.components\n      && current(d);\n",
"      && review.reviewedBy==request.auth.uid && review.draft==source && review.components==d.components\n      && current(d,get(classRosterPath(d.classId)).data.version==d.rosterVersion);\n"
],
[
"      || (memberRole(sid,'teacher') && teacherDirectLookup())\n      || (resource != null && memberRole(sid,'viewer') && current(resource.data));\n",
"      || (memberRole(sid,'teacher') && teacherDirectLookup())\n      || (resource != null && memberRole(sid,'viewer') && viewable(resource.data));\n"
],
[
"    allow update: if memberRole(sid,'school_admin')\n      ? (writesOpen() && valid(request.resource.data)\n        && request.resource.data.saveRevision==resource.data.saveRevision+1\n",
"    allow update: if memberRole(sid,'school_admin')\n      // Revision first: valid() reads two more documents, and one commit may read only 20.\n      ? (writesOpen() && request.resource.data.saveRevision==resource.data.saveRevision+1\n        && valid(request.resource.data)\n"
],
[
"        && request.resource.data.draft.revision>resource.data.draft.revision);\n",
"        && request.resource.data.draft.revision>resource.data.draft.revision);\n    allow update: if smOpen() && resource.data.get('schoolId','') == sid\n      && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['draft'])\n      && (resource.data.draft.entries is list\n        ? rowListPruned(resource.data.draft, request.resource.data.draft)\n        : rowMapPruned(resource.data.draft, request.resource.data.draft, getAfter(classRosterPath(resource.data.classId)).data.lastRemoved));\n"
],
[
"        allow create, update, delete: if false;\n        allow delete: if smOpen() && smOwned(resource.data);\n",
"        allow create, update, delete: if false;\n        allow delete: if smOpen() && smOwned(resource.data);\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"              || teacherAttendanceAllowed(sid, id));\n        allow delete: if false;\n",
"              || teacherAttendanceAllowed(sid, id));\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"          && request.resource.data.revision == resource.data.revision + 1;\n        allow delete: if false;\n",
"          && request.resource.data.revision == resource.data.revision + 1;\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"      match /component_marks/{id} {\n        allow get, list: if canRead(sid);\n        allow create, update, delete: if false;\n",
"      match /component_marks/{id} {\n        allow get, list: if canRead(sid);\n        allow create, update, delete: if false;\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"        allow update, delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n",
"        allow update, delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"        allow get: if worksheetScope();\n        allow create: if worksheetScope() && validWorksheet() && request.resource.data.revision == 1;\n        allow update: if worksheetScope() && validWorksheet()\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['ratings','date','rowDates','remarks','revision','updatedAt'])\n          && (!('rowDates' in resource.data) || 'rowDates' in request.resource.data)\n          && (!('remarks' in resource.data) || 'remarks' in request.resource.data)\n          && request.resource.data.ratings.size() == resource.data.ratings.size()\n          && request.resource.data.revision == resource.data.revision + 1;\n        allow list, delete: if false;\n",
"        allow get: if worksheetScope();\n        allow create: if worksheetScope() && validWorksheet() && request.resource.data.revision == 1;\n        allow update: if worksheetScope() && validWorksheet()\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['ratings','date','rowDates','remarks','revision','updatedAt'])\n          && (!('rowDates' in resource.data) || 'rowDates' in request.resource.data)\n          && (!('remarks' in resource.data) || 'remarks' in request.resource.data)\n          && request.resource.data.ratings.size() == resource.data.ratings.size()\n          && request.resource.data.revision == resource.data.revision + 1;\n        allow list: if memberRole(sid,'school_admin') && studentGone(studentId);\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"          && worksheetDependencies(get(/databases/$(database)/documents/schools/$(sid)/subjects/$(subjectId)).data,get(/databases/$(database)/documents/schools/$(sid)/students/$(studentId)).data,get(/databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(sid + ':' + teacherUid + ':' + classId + ':' + subjectId)).data));\n        allow create: if worksheetScope() && validWorksheet() && request.resource.data.revision == 1;\n        allow update: if worksheetScope() && validWorksheet()\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['ratings','date','rowDates','remarks','revision','updatedAt'])\n          && (!('rowDates' in resource.data) || 'rowDates' in request.resource.data)\n          && (!('remarks' in resource.data) || 'remarks' in request.resource.data)\n          && request.resource.data.ratings.size() == resource.data.ratings.size()\n          && request.resource.data.revision == resource.data.revision + 1;\n        allow list, delete: if false;\n",
"          && worksheetDependencies(get(/databases/$(database)/documents/schools/$(sid)/subjects/$(subjectId)).data,get(/databases/$(database)/documents/schools/$(sid)/students/$(studentId)).data,get(/databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(sid + ':' + teacherUid + ':' + classId + ':' + subjectId)).data));\n        allow create: if worksheetScope() && validWorksheet() && request.resource.data.revision == 1;\n        allow update: if worksheetScope() && validWorksheet()\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['ratings','date','rowDates','remarks','revision','updatedAt'])\n          && (!('rowDates' in resource.data) || 'rowDates' in request.resource.data)\n          && (!('remarks' in resource.data) || 'remarks' in request.resource.data)\n          && request.resource.data.ratings.size() == resource.data.ratings.size()\n          && request.resource.data.revision == resource.data.revision + 1;\n        allow list: if memberRole(sid,'school_admin') && studentGone(studentId);\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"        allow create: if validObservation();\n        allow update, delete: if false;\n",
"        allow create: if validObservation();\n        allow update: if false;\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"        allow create: if validIndicator();\n        allow update, delete: if false;\n",
"        allow create: if validIndicator();\n        allow update: if false;\n        allow delete: if goneStudentRecord(resource.data);\n"
],
[
"      match /certificates/{id} {\n        allow get, list: if canRead(sid);\n        allow create, update, delete: if false;\n",
"      match /certificates/{id} {\n        allow get, list: if canRead(sid);\n        allow create, update, delete: if false;\n        allow delete: if goneStudentRecord(resource.data);\n"
]
]);
export function studentDeleteCandidateRules(){
 let rules=loginBrandingCandidateRules();
 for(const [from,to] of studentDeleteEdits){
  if(rules.split(from).length!==2)throw Error('Reviewed Rules anchor changed');
  rules=rules.replace(from,()=>to);
 }
 return rules;
}
