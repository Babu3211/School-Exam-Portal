// Offline construction of the review-only combined finance rules and indexes.
// Never changes the active rules, firebase.json, or deployed index inventory.
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const deny=()=>{throw Error('Finance rules candidate inputs conflict or are incomplete');};
const anchor='    match /schools/{sid} {';
const lockedNames=['accounting_years','accounting_audit','accounting_salary_draft_control','accounting_salary_drafts','accounting_salary_draft_reviews','accounting_salary_draft_activation_receipts','accounting_payroll_years'];
const matchNames=['accounting_members','accounting_intake','accounting_intake_decisions',...lockedNames];
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const indexKey=x=>JSON.stringify([x.collectionGroup,x.queryScope,x.fields]);
const overrideKey=x=>JSON.stringify([x.collectionGroup,x.fieldPath]);
export function buildFinanceRulesCandidate({baseRules,fragment,baseIndexes,candidateIndexes}){
 if(typeof baseRules!=='string'||typeof fragment!=='string'||baseRules.split(anchor).length!==2||matchNames.some(n=>baseRules.includes('match /'+n+'/'))||matchNames.some(n=>fragment.split('match /'+n+'/').length!==2))deny();
 if(lockedNames.some(n=>!fragment.includes('match /'+n+'/{document=**} {\n  allow read, write: if false;\n}')))deny();
 if(!exact(baseIndexes,['indexes','fieldOverrides'])||!exact(candidateIndexes,['indexes','fieldOverrides'])||![baseIndexes.indexes,baseIndexes.fieldOverrides,candidateIndexes.indexes,candidateIndexes.fieldOverrides].every(Array.isArray))deny();
 if(candidateIndexes.indexes.length!==2||candidateIndexes.fieldOverrides.length!==1||candidateIndexes.indexes.some(x=>x.collectionGroup!=='accounting_intake'||x.queryScope!=='COLLECTION')||candidateIndexes.fieldOverrides.some(x=>x.collectionGroup!=='accounting_intake'||x.fieldPath!=='source'||!Array.isArray(x.indexes)||x.indexes.length!==0))deny();
 if(baseIndexes.indexes.some(x=>matchNames.includes(x.collectionGroup))||baseIndexes.fieldOverrides.some(x=>matchNames.includes(x.collectionGroup)))deny();
 const indexes=[...baseIndexes.indexes,...candidateIndexes.indexes],fieldOverrides=[...baseIndexes.fieldOverrides,...candidateIndexes.fieldOverrides];
 if(new Set(indexes.map(indexKey)).size!==indexes.length||new Set(fieldOverrides.map(overrideKey)).size!==fieldOverrides.length)deny();
 const rules=baseRules.replace(anchor,()=>anchor+'\n'+fragment);
 if(rules.replace(anchor+'\n'+fragment,anchor)!==baseRules)deny();
 const indexText=JSON.stringify({indexes,fieldOverrides},null,2)+'\n';
 return {rules,indexText,manifest:{format:'smss-finance-rules-release-candidate-v1',baseRulesSha256:hash(baseRules),fragmentSha256:hash(fragment),candidateRulesSha256:hash(rules),candidateIndexesSha256:hash(indexText),academicIndexesPreserved:baseIndexes.indexes.length,academicFieldOverridesPreserved:baseIndexes.fieldOverrides.length,financeIndexesAdded:2,financeFieldOverridesAdded:1,ledgerLocked:true,salaryIntakeLocked:true,productionPayrollLocked:true,proposalOnly:true,deploymentAuthorized:false,postingAuthorized:false,executionAllowed:false}};
}
