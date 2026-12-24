// Reviewed Rules step after assessment delete (asked by the owner 2026-12-24): Classes 11 and 12
// and the Third Term use the Main Mark Ledger like the other classes and terms, Class 11/12 subject
// lists say who takes a subject, and a class stays readable after a student joins or leaves.
// A new Save must still hold exactly the present students of the class or subject.
import {assessmentDeleteCandidateRules} from './assessment-delete-candidate-rules.mjs';
export const classes1112Edits=Object.freeze([
["            && d.schoolId==sid && d.classId in ['9','10']\n",
"            && d.schoolId==sid && d.classId in ['9','10','11','12']\n"],
["            && sub.name.lower().matches('.*(ऐच्छिक\\\\s*(द्वितीय|दोस्रो|२|2|प्रथम|पहिलो|१|1)|optional\\\\s*(ii|2|second|i|1|first)\\\\b|\\\\bopt\\\\.?\\\\s*(ii|i)\\\\b).*')\n",
"            && (d.classId in ['11','12'] || sub.name.lower().matches('.*(ऐच्छिक\\\\s*(द्वितीय|दोस्रो|२|2|प्रथम|पहिलो|१|1)|optional\\\\s*(ii|2|second|i|1|first)\\\\b|\\\\bopt\\\\.?\\\\s*(ii|i)\\\\b).*'))\n"],
["          && request.resource.data.version==resource.data.version+1;\n        allow list,delete: if false;\n",
"          && request.resource.data.version==resource.data.version+1;\n        allow list,delete: if false;\n        // Classes 11/12: back to \"the whole class takes this subject\".\n        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && resource.data.classId in ['11','12'];\n"],
["          && request.resource.data.examId.matches('^[0-9]{4}_([1-9]|10)_(1st|2nd|3rd|final)$')\n",
"          && request.resource.data.examId.matches('^[0-9]{4}_([1-9]|1[0-2])_(1st|2nd|3rd|final)$')\n"],
["            && d.schoolId==sid && d.classId==classId && classId.matches('^([1-9]|10)$')\n",
"            && d.schoolId==sid && d.classId==classId && classId.matches('^([1-9]|1[0-2])$')\n"],
["    function rosterFor(d,r,sub){return isElective(d,sub) ? electiveIds(electiveDoc(d),r) : r.ids;}\n",
"    // Classes 11/12: a saved list says who takes the subject; without one the whole class does.\n    function upperIds(d,r){return exists(/databases/$(database)/documents/schools/$(sid)/elective_roster_manifests/$(d.classId+'_'+d.subjectId)) ? electiveDoc(d).ids : r.ids;}\n    function rosterFor(d,r,sub){return d.classId in ['11','12'] ? upperIds(d,r) : isElective(d,sub) ? electiveIds(electiveDoc(d),r) : r.ids;}\n"],
["    // A corrected name raises the class version without touching marks: the saved class stays readable.\n",
"    // A corrected name or a student who joined later raises the class version without touching\n    // marks: the saved class stays readable. A new Save must hold exactly today's students.\n"],
["       && d.schoolId==sid && d.classId in ['1','2','3','4','5','6','7','8','9','10']\n",
"       && d.schoolId==sid && d.classId in ['1','2','3','4','5','6','7','8','9','10','11','12']\n"],
["       && d.examId in ['1st','2nd','final'] && id==d.classId+'_'+d.subjectId+'_'+d.examId\n",
"       && d.examId in ['1st','2nd','3rd','final'] && id==d.classId+'_'+d.subjectId+'_'+d.examId\n"],
["       && adminRosterOk(d,rosterFor(d,r,sub))\n",
""],
["     let rev='r'+string(d.draft.revision);\n",
"     let rev='r'+string(d.draft.revision);\n     let r=get(classRosterPath(d.classId)).data;\n     let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(d.subjectId)).data;\n"],
["      && current(d,get(classRosterPath(d.classId)).data.version==d.rosterVersion);\n",
"      && current(d,r.version==d.rosterVersion) && adminRosterOk(d,rosterFor(d,r,sub));\n"],
["      && c.classId in ['1','2','3','4','5','6','7','8','9','10']\n      && c.examId in ['1st','2nd','final'] && id==c.classId+'_'+c.subjectId+'_'+c.examId\n",
"      && c.classId in ['1','2','3','4','5','6','7','8','9','10','11','12']\n      && c.examId in ['1st','2nd','3rd','final'] && id==c.classId+'_'+c.subjectId+'_'+c.examId\n"],
["            && s.schoolId == sid && s.class == classId && s.active == true;\n        }\n",
"            && s.schoolId == sid && s.class == classId && s.active == true;\n        }\n        // Classes 11/12: without a saved subject list the whole class takes the subject.\n        function takesSubject() {\n          let list = /databases/$(database)/documents/schools/$(sid)/elective_roster_manifests/$(classId + '_' + subjectId);\n          return !exists(list) || studentId in get(list).data.ids;\n        }\n"],
["            && (!(classId in ['9','10','11','12']) || enrolledUpper());\n",
"            && (classId in ['11','12'] ? takesSubject() : !(classId in ['9','10']) || enrolledUpper());\n"]
]);
export function classes1112CandidateRules(){
 let rules=assessmentDeleteCandidateRules();
 for(const [from,to] of classes1112Edits){
  if(rules.split(from).length!==2)throw Error('Reviewed Rules anchor changed');
  rules=rules.replace(from,()=>to);
 }
 return rules;
}
