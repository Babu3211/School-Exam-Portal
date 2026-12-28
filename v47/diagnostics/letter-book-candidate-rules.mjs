// Canonical Rules = attendance notes candidate + the Darta / Chalani registers beside the school accounts.
import {readFileSync} from 'node:fs';
import {attendanceNotesCandidateRules} from './attendance-notes-candidate-rules.mjs';
export const NEXT='      // Subject manager (School Admin): edit subjects/settings and cascade delete.\n';
export const BLOCK=readFileSync(new URL('./letter-books.rules.fragment',import.meta.url),'utf8');
export function letterBookCandidateRules(){
 const base=attendanceNotesCandidateRules();
 if(base.split(NEXT).length!==2)throw Error('Accounts rules position changed');
 return base.replace(NEXT,()=>BLOCK+NEXT);
}
