// Reconstruct the reviewed candidate from the preserved exact prior Rules.
// The current canonical source must be byte-identical to the activated candidate.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const baseline=readFileSync(new URL('../../diagnostics/reviewed-save-prior-firestore.rules',import.meta.url),'utf8');
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
export function integratedCandidateRules(){
 if(blob(baseline)!=='f0b324aedbdd72a1217d55dad3ff1802ed0e1d32')throw Error('Archived reviewed baseline hash mismatch');
 const candidate=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');
 if(blob(candidate)!=='fb6d086e6c3d616d76fd69a3c98c052f6dc3d133')throw Error('Canonical exact reviewed candidate hash mismatch');
 return candidate;
}