// Canonical Rules = member role candidate (on Classes 11/12) + Leave and remarks beside daily attendance.
import {readFileSync} from 'node:fs';
import {earlierMarksCandidateRules} from './earlier-marks-candidate-rules.mjs';
export const NEXT='      // Subject attendance is independent from daily boolean and legacy batch attendance.\n';
export const BLOCK=readFileSync(new URL('./attendance-notes.rules.fragment',import.meta.url),'utf8');
export function attendanceNotesCandidateRules(){
 const base=earlierMarksCandidateRules();
 if(base.split(NEXT).length!==2)throw Error('Attendance rules position changed');
 return base.replace(NEXT,()=>BLOCK+NEXT);
}
