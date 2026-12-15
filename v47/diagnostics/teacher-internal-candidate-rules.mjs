// Candidate Rules are intentionally identical to the canonical V47 Rules.
// Teacher marks remain private, unapproved drafts. Only the existing Admin
// review path may create spark_reviewed_class_saves. No alternate Teacher
// write path is added here.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\\0').update(b).digest('hex')};
export const baselineBlob='7233b17c6848e1623597db554a811f472835df99';
export const candidateBlob=baselineBlob;
export function teacherInternalCandidateRules(){
 const baseline=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 if(hash(baseline)!==baselineBlob)throw Error('Exact currently activated Rules required');
 return baseline;
}
