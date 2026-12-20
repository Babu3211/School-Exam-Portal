// Classes 9/10 elective (optional subject) roster Rules, V46 parity.
// Canonical v47/firestore.rules = teacher candidate + these exact, reversible edits.
// Candidate only: building it never activates or deploys Rules.
import {teacherInternalCandidateRules} from './teacher-internal-candidate-rules.mjs';
export const electiveRosterEdits=Object.freeze([
 [
  "          && student.name==after.names[id] && get(p).data.name!=student.name;\n",
  "          && student.name==after.names[id] && get(p).data.name!=student.name;\n      }\n      // Classes 9/10 elective (optional) subject roster, V46 parity: the\n      // students who chose this optional subject. School Admin writes it from\n      // student optionalSubject1/2 choices; ids must be a subset of the current\n      // class roster manifest version. Saves for that subject must match it.\n      match /elective_roster_manifests/{eid} {\n        function electiveWritesOpen() {return get(schoolPath(sid)).data.get('academicWriteFrozen',false)==false;}\n        function validElectiveManifest() {\n          let d=request.resource.data;\n          let r=get(classRosterPath(d.classId)).data;\n          let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(d.subjectId)).data;\n          return d.keys().hasOnly(['schoolId','classId','subjectId','classVersion','version','ids','updatedBy','updatedAt'])\n            && d.keys().hasAll(['schoolId','classId','subjectId','classVersion','version','ids','updatedBy','updatedAt'])\n            && d.schoolId==sid && d.classId in ['9','10']\n            && d.subjectId is string && d.subjectId.matches('^[A-Za-z0-9_-]{1,128}$')\n            && eid==d.classId+'_'+d.subjectId\n            && sub.schoolId==sid && sub.class==d.classId && sub.active==true && sub.name is string\n            && sub.name.lower().matches('.*(ऐच्छिक\\\\s*(द्वितीय|दोस्रो|२|2|प्रथम|पहिलो|१|1)|optional\\\\s*(ii|2|second|i|1|first)\\\\b|\\\\bopt\\\\.?\\\\s*(ii|i)\\\\b).*')\n            && r.schoolId==sid && r.classId==d.classId && r.version==d.classVersion\n            && r.ids is list && d.ids is list && d.ids.size()>=1 && d.ids.size()<=100\n            && d.ids.toSet().size()==d.ids.size() && r.ids.hasAll(d.ids)\n            && d.version is int && d.version>=1 && d.version<=1000000000\n            && d.updatedBy==request.auth.uid && d.updatedAt==request.time;\n        }\n        allow get: if activeMember(sid) && rosterMode()=='ready';\n        allow create: if readyRosterAdmin() && electiveWritesOpen() && validElectiveManifest() && request.resource.data.version==1;\n        allow update: if readyRosterAdmin() && electiveWritesOpen() && validElectiveManifest()\n          && resource.data.schoolId==sid\n          && request.resource.data.version==resource.data.version+1;\n        allow list,delete: if false;\n"
 ],
 [
  "    function enabled(){\n",
  "    // Classes 9/10 optional subjects use the elective roster (must match the current\n    // class roster version), all others the class roster. Evaluated once per write.\n    function isElective(d,sub){return d.classId in ['9','10'] && sub.name.lower().matches('.*(ऐच्छिक\\\\s*(द्वितीय|दोस्रो|२|2|प्रथम|पहिलो|१|1)|optional\\\\s*(ii|2|second|i|1|first)\\\\b|\\\\bopt\\\\.?\\\\s*(ii|i)\\\\b).*');}\n    function electiveDoc(d){return get(/databases/$(database)/documents/schools/$(sid)/elective_roster_manifests/$(d.classId+'_'+d.subjectId)).data;}\n    function electiveIds(e,r){return e.classVersion==r.version ? e.ids : null;}\n    function rosterFor(d,r,sub){return isElective(d,sub) ? electiveIds(electiveDoc(d),r) : r.ids;}\n    function adminRosterOk(d,ids){return d.draft.rosterCount==ids.size() && d.draft.entries.size()==ids.size();}\n    function teacherRosterOk(d,ids){return d.draft.rosterCount==ids.size() && d.draft.entries is map && d.draft.entries.size()==ids.size() && d.draft.entries.keys().hasOnly(ids);}\n    function enabled(){\n"
 ],
 [
  "       && (!(d.classId in ['9','10']) || !sub.name.matches('.*([Oo][Pp][Tt]|ऐच्छिक).*'))\n       && d.schoolId==sid && d.classId in ['1','2','3','4','5','6','7','8','9','10']\n",
  "       && d.schoolId==sid && d.classId in ['1','2','3','4','5','6','7','8','9','10']\n"
 ],
 [
  "       && d.draft.rosterCount==r.ids.size() && d.draft.entries.size()==r.ids.size()\n",
  "       && adminRosterOk(d,rosterFor(d,r,sub))\n"
 ],
 [
  "      && d.keys().hasAll(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n      && d.keys().hasOnly(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n",
  "      // Exact key set: unique map keys, size equal and subset (cheaper than hasAll+hasOnly).\n      && d.keys().size()==11 && d.keys().hasOnly(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n"
 ],
 [
  "      && (!(d.classId in ['9','10']) || !sub.name.matches('.*([Oo][Pp][Tt]|[Oo][Pp][Tt][Ii][Oo][Nn][Aa][Ll]|ऐच्छिक).*'))\n      && d.draft.keys().hasAll(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])\n      && d.draft.keys().hasOnly(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])\n",
  "      && d.draft.keys().size()==12 && d.draft.keys().hasOnly(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])\n"
 ],
 [
  "      && d.draft.rosterCount==r.ids.size()\n      && d.draft.entries is map && d.draft.entries.size()==r.ids.size()\n      && d.draft.entries.keys().hasOnly(r.ids);\n",
  "      && teacherRosterOk(d,rosterFor(d,r,sub));\n"
 ]
]);
export function electiveRosterCandidateRules(){
 const base=teacherInternalCandidateRules();
 let out=base;
 for(const [before,after] of electiveRosterEdits){
  if(out.split(before).length!==2)throw Error('Unexpected elective Rules anchor');
  out=out.replace(before,()=>after);
 }
 return out;
}
