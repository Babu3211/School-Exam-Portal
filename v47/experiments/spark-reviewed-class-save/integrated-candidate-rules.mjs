// Reconstruct the reviewed candidate from the preserved exact prior Rules.
// The current canonical source must be byte-identical to the activated candidate.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const baseline=readFileSync(new URL('../../diagnostics/reviewed-save-prior-firestore.rules',import.meta.url),'utf8');
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\\0').update(b).digest('hex')};
export function integratedCandidateRules(){
 if(blob(baseline)!=='f0b324aedbdd72a1217d55dad3ff1802ed0e1d32')throw Error('Archived reviewed baseline hash mismatch');
 const candidate=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');
 if(blob(candidate)!=='732d5de565833334d04128ebc3e5eb2d501a6eec')throw Error('Canonical exact reviewed candidate hash mismatch');
 return candidate;
}
