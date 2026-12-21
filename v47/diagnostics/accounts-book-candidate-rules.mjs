// V47 school accounts Rules. Canonical v47/firestore.rules = Salary Book candidate +
// these exact edits. Candidate only: building it never deploys Rules.
import {salaryBookCandidateRules} from './salary-book-candidate-rules.mjs';
const anchor="          && resource.data.schoolId==sid && request.resource.data.version==resource.data.version+1;\n        allow delete: if false;\n      }\n";
const add=[
"      // V47 school accounts (विद्यालय लेखाङ्कन दिग्दर्शन, २०७६). School Admin only; auditors\n",
"      // receive printouts. One settings document per fiscal year plus one document of\n",
"      // vouchers per month. Closed months cannot change.\n",
"      match /account_books/{fy} {\n",
"        function validAccountBook(d) {\n",
"          return d.keys().size()==6 && d.keys().hasOnly(['schoolId','fiscalYear','version','book','updatedBy','updatedAt'])\n",
"            && d.schoolId==sid && fy.matches('^20[0-9]{2}-[0-9]{2}$') && d.fiscalYear==fy\n",
"            && d.version is int && d.book is map\n",
"            && d.book.keys().hasOnly(['heads','banks','budget','incomeEstimate','opening','school','nextNo','closedMonths'])\n",
"            && d.book.nextNo is int && d.book.nextNo>=1 && d.book.closedMonths is list && d.book.closedMonths.size()<=12\n",
"            && d.updatedBy==request.auth.uid && d.updatedAt==request.time;\n",
"        }\n",
"        allow get,list: if memberRole(sid,'school_admin');\n",
"        allow create: if memberRole(sid,'school_admin') && validAccountBook(request.resource.data)\n",
"          && request.resource.data.version==1;\n",
"        allow update: if memberRole(sid,'school_admin') && validAccountBook(request.resource.data)\n",
"          && resource.data.schoolId==sid && request.resource.data.version==resource.data.version+1\n",
"          && request.resource.data.book.nextNo>=resource.data.book.nextNo;\n",
"        allow delete: if false;\n",
"        match /months/{mm} {\n",
"          function closedAfter(m) {\n",
"            return m in getAfter(/databases/$(database)/documents/schools/$(sid)/account_books/$(fy)).data.book.closedMonths;\n",
"          }\n",
"          function validMonth(d) {\n",
"            return d.keys().size()==7 && d.keys().hasOnly(['schoolId','fiscalYear','month','version','vouchers','updatedBy','updatedAt'])\n",
"              && d.schoolId==sid && d.fiscalYear==fy && d.month is int && d.month>=1 && d.month<=12\n",
"              && mm==(d.month<10 ? '0'+string(d.month) : string(d.month))\n",
"              && d.version is int && d.vouchers is list && d.vouchers.size()<=600\n",
"              && d.updatedBy==request.auth.uid && d.updatedAt==request.time;\n",
"          }\n",
"          allow get,list: if memberRole(sid,'school_admin');\n",
"          allow create: if memberRole(sid,'school_admin') && validMonth(request.resource.data)\n",
"            && request.resource.data.version==1 && !closedAfter(request.resource.data.month);\n",
"          allow update: if memberRole(sid,'school_admin') && validMonth(request.resource.data)\n",
"            && resource.data.month==request.resource.data.month\n",
"            && request.resource.data.version==resource.data.version+1 && !closedAfter(request.resource.data.month);\n",
"          allow delete: if false;\n",
"        }\n",
"        // Stock (जिन्सी) registers for the year: one document.\n",
"        match /stock/{doc} {\n",
"          function validStock(d) {\n",
"            return doc=='register' && d.keys().size()==6 && d.keys().hasOnly(['schoolId','fiscalYear','version','stock','updatedBy','updatedAt'])\n",
"              && d.schoolId==sid && d.fiscalYear==fy && d.version is int && d.stock is map\n",
"              && d.stock.keys().hasOnly(['items','moves','nextNo','inspection'])\n",
"              && d.stock.items is list && d.stock.items.size()<=800 && d.stock.moves is list && d.stock.moves.size()<=2500\n",
"              && d.updatedBy==request.auth.uid && d.updatedAt==request.time;\n",
"          }\n",
"          allow get: if memberRole(sid,'school_admin');\n",
"          allow create: if memberRole(sid,'school_admin') && validStock(request.resource.data) && request.resource.data.version==1;\n",
"          allow update: if memberRole(sid,'school_admin') && validStock(request.resource.data)\n",
"            && request.resource.data.version==resource.data.version+1;\n",
"          allow list,delete: if false;\n",
"        }\n",
"      }\n"].join('');
export const accountsBookEdits=Object.freeze([[anchor,anchor+add]]);
export function accountsBookCandidateRules(){
 let out=salaryBookCandidateRules();
 for(const [before,after] of accountsBookEdits){
  if(out.split(before).length!==2)throw Error('Unexpected accounts Rules anchor');
  out=out.replace(before,()=>after);
 }
 return out;
}
