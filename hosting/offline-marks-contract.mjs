// Browser-side checks for the encrypted signed-basis packet. Its HMAC is checked
// by the original replay server; local checks bind it to the verified directory.
import {canonicalJson} from './offline-replay-contract.mjs';
import {isLedgerClass,LEDGER_TERMS,hasSubjectLists} from '../v47/class-scope.mjs';
import {validateConfiguredMarkComponents,inspectConfiguredClassMarks} from '../v47/configured-mark-preflight.mjs';
const equal=(a,b)=>canonicalJson(a)===canonicalJson(b);
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function marksSelection(sel,classId){
 if(!sel||Object.keys(sel).sort().join(',')!=='classId,examId,subjectId'||sel.classId!==classId||!isLedgerClass(classId)||!LEDGER_TERMS.includes(sel.examId)||!idOK(sel.subjectId))throw Error('Invalid verified marks selection');
 return sel;
}
export function checkedMarksCatalog(data,grant){
 if(!data||data.classId!==grant.selection.classId||data.role!==grant.role||!Array.isArray(data.subjects)||data.subjects.length>100||
  data.subjects.some(s=>!s||!idOK(s.id)||typeof s.name!=='string'||!s.name.trim()||s.name.length>160)||new Set(data.subjects.map(s=>s.id)).size!==data.subjects.length)throw Error('Invalid class subjects');
 return data.subjects;
}
export function checkedMarksPacket(packet,grant,{now=Date.now(),skew=60000}={}){
 const {basis:b,module,subjectName}=packet||{};
 const isAdmin=grant.role==='school_admin';
 if(module!==(isAdmin?'admin-marks':'marks')||typeof subjectName!=='string'||!subjectName.trim()||subjectName.length>160||!b||
    b.schema!==(isAdmin?'smss-v47-offline-admin-marks-basis-v1':'smss-v47-offline-assigned-teacher-marks-basis-v1')||
    !equal(b.scope,grant.scope)||!(/^[a-f0-9]{64}$/.test(b.signature))||!Number.isSafeInteger(b.issuedAt)||!Number.isSafeInteger(b.expiresAt)||
    b.issuedAt>now+skew||b.expiresAt<=now||b.expiresAt<=b.issuedAt||b.expiresAt-b.issuedAt>86400000)throw Error('Invalid or expired marks basis');
 const selection=marksSelection(b.selection,grant.selection.classId),e=isAdmin?b.evidence:b;
 const ids=e?.studentIds,context=e?.loadedContext,roster=grant.students.map(x=>x.id).sort();
 if(!Array.isArray(ids)||!ids.length||!ids.every(id=>idOK(id)&&roster.includes(id))||new Set(ids).size!==ids.length||!context)throw Error('Invalid marks roster');
 if(context.electiveStudentIds!==undefined){
  if(!hasSubjectLists(selection.classId)||!equal([...ids].sort(),[...context.electiveStudentIds].sort()))throw Error('Invalid optional subject roster');
 }else if(!equal([...ids].sort(),roster))throw Error('Incomplete marks roster');
 const full={schoolId:grant.scope.schoolId,...selection},settings={...full,active:true,components:context.components},components=validateConfiguredMarkComponents(settings,full);
 const sourceRows=isAdmin?e.sourceRows:[],savedRows=isAdmin?e.savedRows:e.rows;
 for(const rows of [sourceRows,savedRows]){
  if(!Array.isArray(rows)||rows.length&& !inspectConfiguredClassMarks({...full,settings,expectedStudentIds:ids,drafts:rows}).complete)throw Error('Invalid previous marks');
 }
 return {packet,selection,module,subjectName,components,settings,ids,sourceRows,savedRows};
}
