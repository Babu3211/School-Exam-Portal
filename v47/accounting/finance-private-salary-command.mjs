// Exact private command contract. No automatic activation, retries or posting.
import {requirePrivateFinanceWriteRelease} from './finance-private-write-boundary.mjs';
import {commitPrivateSalaryDraft} from './finance-private-salary-draft-candidate.mjs';
import {commitPrivateSalaryDraftReview} from './finance-private-salary-draft-review.mjs';
export function validatePrivateSalaryCommand(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!=='action,idToken,request'||!['save-draft','review-draft'].includes(input.action)||typeof input.idToken!=='string'||input.idToken.length>16384||!input.request||typeof input.request!=='object'||Array.isArray(input.request)||Buffer.byteLength(JSON.stringify(input))>98304)throw Error('Invalid private salary command');
 return input;
}
export async function runPrivateSalaryCommand({auth,db,input,env}){
 requirePrivateFinanceWriteRelease(env);
 const {action,idToken,request}=validatePrivateSalaryCommand(input);
 const fn=action==='save-draft'?commitPrivateSalaryDraft:commitPrivateSalaryDraftReview;
 return fn({auth,db,idToken,request,env});
}
