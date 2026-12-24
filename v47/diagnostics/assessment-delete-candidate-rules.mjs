// Reviewed Rules step after student delete: the School Admin may delete saved Classes 1–5
// assessments of the own school (asked by the owner 2026-12-24). Nothing else changes.
import {studentDeleteCandidateRules} from './student-delete-candidate-rules.mjs';
const observations='      match /cdc_observations/{id} {\n',before="        allow delete: if goneStudentRecord(resource.data);\n",after="        allow delete: if cdcAdminDelete(resource.data) || goneStudentRecord(resource.data);\n";
export const assessmentDeleteEdits=Object.freeze([
[observations,
"      // The School Admin may remove a saved assessment that is not needed (asked by the owner 2026-12-24).\n      function cdcAdminDelete(d) {\n        return smOpen() && d.get('schoolId','') == sid;\n      }\n"+observations],
["        allow create: if validObservation();\n        allow update: if false;\n"+before,"        allow create: if validObservation();\n        allow update: if false;\n"+after],
["        allow create: if validIndicator();\n        allow update: if false;\n"+before,"        allow create: if validIndicator();\n        allow update: if false;\n"+after]
]);
export function assessmentDeleteCandidateRules(){
 let rules=studentDeleteCandidateRules();
 for(const [from,to] of assessmentDeleteEdits){
  if(rules.split(from).length!==2)throw Error('Reviewed Rules anchor changed');
  rules=rules.replace(from,()=>to);
 }
 return rules;
}
