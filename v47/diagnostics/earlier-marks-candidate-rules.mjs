// Reviewed Rules step after the member role change (asked by the owner 2026-12-28): all marks of the
// earlier portal must come into the Main Ledger, also where only a part of the class has marks.
// Only the School Admin's first Save of a subject may hold fewer students; later Saves are as before.
import {memberRoleCandidateRules} from './member-role-candidate-rules.mjs';
export const earlierMarksEdits=Object.freeze([
["    function adminRosterOk(d,ids){return d.draft.rosterCount==ids.size() && d.draft.entries.size()==ids.size();}\n",
`    function adminRosterOk(d,ids){return d.draft.rosterCount==ids.size() && d.draft.entries.size()==ids.size();}
    // The first Save of a subject may bring in the marks of only a part of the class (marks kept
    // from the earlier portal). Every later Save must hold exactly today's students.
    function firstPartOk(d,ids){return resource==null && d.draft.rosterCount==d.draft.entries.size() && d.draft.entries.size()>=1 && d.draft.entries.size()<ids.size();}
`],
["&& adminRosterOk(d,rosterFor(d,r,sub));","&& (adminRosterOk(d,rosterFor(d,r,sub)) || firstPartOk(d,rosterFor(d,r,sub)));"]
]);
export function earlierMarksCandidateRules(){
 let rules=memberRoleCandidateRules();
 for(const [from,to] of earlierMarksEdits){
  if(rules.split(from).length!==2)throw Error('Main Ledger rules position changed');
  rules=rules.replace(from,()=>to);
 }
 return rules;
}
