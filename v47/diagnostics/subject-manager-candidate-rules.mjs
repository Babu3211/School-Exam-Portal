// V47 Subject Manager Rules. Canonical v47/firestore.rules = accounts candidate + these
// exact edits: School Admin edits subjects/settings (settings only before class marks are
// saved) and deletes a subject or setting with everything that belongs to it.
// Candidate only: building it never deploys Rules.
import {accountsBookCandidateRules} from './accounts-book-candidate-rules.mjs';
export const subjectManagerEdits=Object.freeze([
[
"              && get(/databases/$(database)/documents/schools/$(sid)/members/$(request.resource.data.uid)).data.get('active', false) == true));\n        allow delete: if false;\n",
"              && get(/databases/$(database)/documents/schools/$(sid)/members/$(request.resource.data.uid)).data.get('active', false) == true));\n        allow delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n"
],
[
"          && request.resource.data.version==resource.data.version+1;\n        allow list,delete: if false;\n",
"          && request.resource.data.version==resource.data.version+1;\n        allow list,delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n"
],
[
"            && request.resource.data.version==resource.data.version+1;\n          allow delete: if false;\n        }\n",
"            && request.resource.data.version==resource.data.version+1;\n          allow delete: if false;\n        }\n      }\n      // Subject manager (School Admin): edit subjects/settings and cascade delete.\n      // A record that belongs to a removed subject, or to a removed class/subject/term\n      // setting, may be removed by the School Admin (same batch or a later cleanup).\n      function smOpen() {\n        return memberRole(sid, 'school_admin')\n          && get(schoolPath(sid)).data.get('academicWriteFrozen', false) == false;\n      }\n      function smSubjectGone(subjectId) {\n        return subjectId is string && subjectId.matches('^[A-Za-z0-9_-]{1,128}$') && subjectId != 'attendance'\n          && !existsAfter(/databases/$(database)/documents/schools/$(sid)/subjects/$(subjectId));\n      }\n      function smSettingsGone(classId, subjectId, examId) {\n        return classId in ['ECD','LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12']\n          && subjectId is string && subjectId.matches('^[A-Za-z0-9_-]{1,128}$')\n          && examId in ['weekly','monthly','1st','2nd','3rd','final']\n          && exists(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(classId + '_' + subjectId + '_' + examId))\n          && !existsAfter(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(classId + '_' + subjectId + '_' + examId));\n      }\n      function smOwned(d) {\n        return d.get('schoolId', '') == sid\n          && (smSubjectGone(d.get('subjectId', ''))\n            || smSettingsGone(d.get('classId', d.get('class', '')), d.get('subjectId', ''), d.get('examId', d.get('term', ''))));\n"
],
[
"            && validTeacherDraft();\n          allow delete: if false;\n",
"            && validTeacherDraft();\n          allow delete: if false;\n          allow delete: if smOpen() && smOwned(resource.data);\n"
],
[
"          && validClassDraft();\n        allow delete: if false;\n",
"          && validClassDraft();\n        allow delete: if false;\n        allow delete: if smOpen() && smOwned(resource.data);\n"
],
[
"        && request.resource.data.draft.revision>resource.data.draft.revision);\n    allow list,delete: if false;\n",
"        && request.resource.data.draft.revision>resource.data.draft.revision);\n    allow list,delete: if false;\n    allow delete: if smOpen() && smOwned(resource.data);\n"
],
[
"      match /marks/{id} {\n        allow get, list: if canRead(sid);\n        allow create, update, delete: if false;\n",
"      match /marks/{id} {\n        allow get, list: if canRead(sid);\n        allow create, update, delete: if false;\n        allow delete: if smOpen() && smOwned(resource.data);\n"
],
[
"              && request.resource.data.creditHour > 0 && request.resource.data.creditHour <= 100));\n        allow delete: if false;\n",
"              && request.resource.data.creditHour > 0 && request.resource.data.creditHour <= 100));\n        allow delete: if false;\n        // Subject manager: name / credit hour edit, and delete (cascade cleans dependents).\n        allow update: if smOpen() && resource.data.get('schoolId','') == sid\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name','creditHour'])\n          && request.resource.data.name is string\n          && request.resource.data.name.size() >= 2 && request.resource.data.name.size() <= 160\n          && request.resource.data.creditHour is number\n          && request.resource.data.creditHour > 0 && request.resource.data.creditHour <= 100\n          && !exists(/databases/$(database)/documents/schools/$(sid)/elective_roster_manifests/$(resource.data.get('class','') + '_' + id));\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid;\n"
],
[
"        allow create: if canAdmin(sid) && validAssignment();\n        allow update, delete: if false;\n",
"        allow create: if canAdmin(sid) && validAssignment();\n        allow update, delete: if false;\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && smSubjectGone(resource.data.get('subjectId',''));\n"
],
[
"        allow create: if memberRole(sid, 'school_admin') && validNewSettings();\n        allow update, delete: if false;\n",
"        allow create: if memberRole(sid, 'school_admin') && validNewSettings();\n        allow update, delete: if false;\n        // Subject manager: change full marks only while no class marks are saved for it;\n        // delete is a cascade (saved marks/drafts of this class/subject/term go with it).\n        allow update: if smOpen() && resource.data.get('schoolId','') == sid\n          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['components'])\n          && request.resource.data.diff(resource.data).affectedKeys().hasAny(['components'])\n          && validComponents(request.resource.data.components)\n          && !exists(/databases/$(database)/documents/schools/$(sid)/spark_reviewed_class_saves/$(id))\n          && !exists(/databases/$(database)/documents/schools/$(sid)/class_mark_drafts/$(id));\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid;\n"
]
]);
export function subjectManagerCandidateRules(){
 let out=accountsBookCandidateRules();
 for(const [before,after] of subjectManagerEdits){
  if(out.split(before).length!==2)throw Error('Unexpected subject manager Rules anchor');
  out=out.replace(before,()=>after);
 }
 return out;
}
