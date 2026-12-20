// V47 simple Salary Book Rules. Canonical v47/firestore.rules = Online Result
// candidate + these exact edits. Candidate only: building it never deploys Rules.
import {onlineResultCandidateRules} from './online-result-candidate-rules.mjs';
const anchor="        allow delete: if memberRole(sid,'school_admin');\n        allow list: if false;\n      }\n";
export const salaryBookEdits=Object.freeze([
 [anchor,anchor+
"      // V47 Salary Book (Firebase Spark). One private document per school and fiscal\n"+
"      // year holds staff salary details, scales and settings: 1 read to open, 1 write\n"+
"      // per Save. School Admin only; teachers, viewers and the public cannot read it.\n"+
"      match /salary_books/{fy} {\n"+
"        function validSalaryBook(d) {\n"+
"          return d.keys().size()==6 && d.keys().hasOnly(['schoolId','fiscalYear','version','book','updatedBy','updatedAt'])\n"+
"            && d.schoolId==sid && fy.matches('^20[0-9]{2}-[0-9]{2}$') && d.fiscalYear==fy\n"+
"            && d.version is int && d.book is map\n"+
"            && d.book.keys().hasOnly(['settings','scales','staff','bank','school'])\n"+
"            && d.book.settings is map && d.book.scales is map && d.book.scales.size()<=40\n"+
"            && d.book.staff is list && d.book.staff.size()<=200\n"+
"            && d.updatedBy==request.auth.uid && d.updatedAt==request.time;\n"+
"        }\n"+
"        allow get,list: if memberRole(sid,'school_admin');\n"+
"        allow create: if memberRole(sid,'school_admin') && validSalaryBook(request.resource.data)\n"+
"          && request.resource.data.version==1;\n"+
"        allow update: if memberRole(sid,'school_admin') && validSalaryBook(request.resource.data)\n"+
"          && resource.data.schoolId==sid && request.resource.data.version==resource.data.version+1;\n"+
"        allow delete: if false;\n"+
"      }\n"]
]);
export function salaryBookCandidateRules(){
 let out=onlineResultCandidateRules();
 for(const [before,after] of salaryBookEdits){
  if(out.split(before).length!==2)throw Error('Unexpected salary book Rules anchor');
  out=out.replace(before,()=>after);
 }
 return out;
}
