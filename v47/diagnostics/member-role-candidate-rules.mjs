// Reviewed Rules step after Classes 11/12 (asked by the owner 2026-12-28): the School Admin may change
// a member between Teacher and View Only. Never the Admin role, never the own membership.
import {classes1112CandidateRules} from './classes-11-12-candidate-rules.mjs';
export const FROM=`            && request.resource.data.role == resource.data.role
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['active']);
`;
export const TO=`            // One thing at a time: turned on or off, or changed between Teacher and View Only.
            && (request.resource.data.diff(resource.data).affectedKeys().hasOnly(['active'])
              || request.resource.data.diff(resource.data).affectedKeys().hasOnly(['role']));
`;
export function memberRoleCandidateRules(){
 const base=classes1112CandidateRules();
 if(base.split(FROM).length!==2)throw Error('Member rules position changed');
 return base.replace(FROM,()=>TO);
}
