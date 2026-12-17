// Test helper: return the exact canonical V47 Rules used by production and Emulator.
import {readFileSync} from 'node:fs';
export function teacherInternalCandidateRules(){
 const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 for(const marker of [
  'function teacherInternalEnabled()',
  'function teacherDirectLookup()',
  'function validTeacherDirect(d)',
  "memberRole(sid,'teacher') && teacherDirectLookup()",
  'validTeacherDirect(request.resource.data)'
 ])if(!rules.includes(marker))throw Error('Canonical V47 Rules do not include the verified Teacher Main Ledger policy: '+marker);
 return rules;
}
