// Reviewed Rules step after the letter registers (asked by the owner 2026-12-28): General and Technical students in
// one Class 9 or 10. A compulsory or technical subject may have a list of its students; without one the whole class
// takes it, as before. Optional I/II stay as they are: the list is required and must match today's class list.
import {letterBookCandidateRules} from './letter-book-candidate-rules.mjs';
export const streams910Edits=Object.freeze([
[`            && (d.classId in ['11','12'] || sub.name.lower().matches('.*(ऐच्छिक\\\\s*(द्वितीय|दोस्रो|२|2|प्रथम|पहिलो|१|1)|optional\\\\s*(ii|2|second|i|1|first)\\\\b|\\\\bopt\\\\.?\\\\s*(ii|i)\\\\b).*'))
`,""],
[`        // Classes 11/12: back to "the whole class takes this subject".
        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && resource.data.classId in ['11','12'];
`,`        // Back to "the whole class takes this subject". (An optional subject of Class 9/10 without a list stays closed.)
        allow delete: if smOpen() && resource.data.get('schoolId','') == sid && resource.data.classId in ['9','10','11','12'];
`],
[`    function rosterFor(d,r,sub){return d.classId in ['11','12'] ? upperIds(d,r) : isElective(d,sub) ? electiveIds(electiveDoc(d),r) : r.ids;}
`,`    // Classes 9/10 with a Technical stream: the same for the other subjects, but the list must be of today's class list.
    function streamIds(d,r){return exists(/databases/$(database)/documents/schools/$(sid)/elective_roster_manifests/$(d.classId+'_'+d.subjectId)) ? electiveIds(electiveDoc(d),r) : r.ids;}
    function rosterFor(d,r,sub){return d.classId in ['11','12'] ? upperIds(d,r) : isElective(d,sub) ? electiveIds(electiveDoc(d),r) : d.classId in ['9','10'] ? streamIds(d,r) : r.ids;}
`]
]);
export function streams910CandidateRules(){
 let rules=letterBookCandidateRules();
 for(const [from,to] of streams910Edits){
  if(rules.split(from).length!==2)throw Error('Subject list rules position changed');
  rules=rules.replace(from,()=>to);
 }
 return rules;
}
