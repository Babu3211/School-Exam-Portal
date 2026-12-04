import {readAcademicRulesBase} from './read-academic-rules-base.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildFinanceRulesCandidate} from './finance-rules-release-candidate.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const input={...readAcademicRulesBase(),fragment:read('./finance-access-rules.fragment'),candidateIndexes:JSON.parse(read('./finance-intake-indexes.candidate.json'))};
const r=buildFinanceRulesCandidate(input);
assert.equal(r.rules.replace('    match /schools/{sid} {\n'+input.fragment,'    match /schools/{sid} {'),input.baseRules);
assert.deepEqual(JSON.parse(r.indexText).indexes.slice(0,input.baseIndexes.indexes.length),input.baseIndexes.indexes);
assert.deepEqual(JSON.parse(r.indexText).fieldOverrides.slice(0,input.baseIndexes.fieldOverrides.length),input.baseIndexes.fieldOverrides);
assert.equal(r.manifest.financeIndexesAdded,2);
assert.equal(r.manifest.ledgerLocked,true);
assert.equal(r.manifest.salaryIntakeLocked,true);
assert.equal(r.manifest.productionPayrollLocked,true);
for(const n of ["accounting_salary_draft_control","accounting_salary_drafts","accounting_salary_draft_reviews","accounting_salary_draft_activation_receipts","accounting_payroll_years"]){
 const lock='match /'+n+'/{document=**} {\n  allow read, write: if false;\n}';
 assert.ok(r.rules.includes(lock));
 assert.throws(()=>buildFinanceRulesCandidate({...input,fragment:input.fragment.replace(lock,lock.replace('false','true'))}));
 assert.throws(()=>buildFinanceRulesCandidate({...input,fragment:input.fragment.replace(lock,'')}));
}
for(const k of ['deploymentAuthorized','postingAuthorized','executionAllowed'])assert.equal(r.manifest[k],false);
assert.deepEqual(buildFinanceRulesCandidate(input),r);
assert.throws(()=>buildFinanceRulesCandidate({...input,baseRules:r.rules}));
assert.throws(()=>buildFinanceRulesCandidate({...input,fragment:input.fragment.replace('allow read, write: if false;','allow read, write: if true;')}));
assert.throws(()=>buildFinanceRulesCandidate({...input,baseIndexes:JSON.parse(r.indexText)}));
assert.throws(()=>buildFinanceRulesCandidate({...input,candidateIndexes:{...input.candidateIndexes,indexes:[input.candidateIndexes.indexes[0],input.candidateIndexes.indexes[0]]}}));
console.log('PASS combined finance rules candidate preserves academic rules and indexes, locks ledger, rejects collisions and does not authorize deployment');
