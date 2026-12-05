import {readAcademicRulesBase} from './read-academic-rules-base.mjs';
// Offline review candidate for the smallest direct-browser salary intake.
// This file never installs rules, grants, controls or financial data.
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const fragment=readFileSync(new URL('./finance-full-draft-release.fragment',import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const anchor='    match /schools/{sid} {';
const deny=()=>{throw Error('Salary draft-only review candidate conflicts with the current base');};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...keys].sort().join(',');
export function buildFullDraftReleaseCandidate({baseRules,baseIndexes}){
 if(typeof baseRules!=='string'||baseRules.split(anchor).length!==2||/match\s+\/accounting_/.test(baseRules)||!baseRules.includes('match /{document=**} { allow read, write: if false; }'))deny();
 if(!exact(baseIndexes,['indexes','fieldOverrides'])||![baseIndexes.indexes,baseIndexes.fieldOverrides].every(Array.isArray))deny();
 if([...baseIndexes.indexes,...baseIndexes.fieldOverrides].some(x=>typeof x?.collectionGroup!=='string'||x.collectionGroup.startsWith('accounting_')))deny();
 const indexes=structuredClone(baseIndexes);
 indexes.fieldOverrides.push({collectionGroup:'accounting_salary_full_profile_inbox',fieldPath:'profileJson',indexes:[]});
 const rules=baseRules.replace(anchor,()=>anchor+'\n'+fragment);
 if(rules.replace(anchor+'\n'+fragment,anchor)!==baseRules)deny();
 const indexText=JSON.stringify(indexes,null,2)+'\n';
 return {rules,indexText,manifest:{format:'smss-v47-salary-draft-only-review-v1',baseRulesSha256:hash(baseRules),baseIndexesSha256:hash(JSON.stringify(baseIndexes)),fragmentSha256:hash(fragment),candidateRulesSha256:hash(rules),candidateIndexesSha256:hash(indexText),academicIndexesPreserved:baseIndexes.indexes.length,academicFieldOverridesPreserved:baseIndexes.fieldOverrides.length,financeCompositeIndexesAdded:0,financeFieldOverridesAdded:1,draftIntakeOnly:true,requiresScopedPrivilegedProvisioning:true,serverFinancialValidation:false,profileActivated:false,ledgerLocked:true,postingAuthorized:false,paymentAuthorized:false,deploymentAuthorized:false}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  if(process.argv.length!==3||process.env.CI||process.env.GITHUB_ACTIONS)deny();
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
  const result=buildFullDraftReleaseCandidate({...readAcademicRulesBase()});
  const dir=resolve(process.argv[2]);mkdirSync(dir,{mode:0o700});
  for(const [name,body] of [['firestore.salary-draft.review.rules',result.rules],['firestore.salary-draft.review.indexes.json',result.indexText],['manifest.salary-draft.review.json',JSON.stringify(result.manifest,null,2)+'\n']])writeFileSync(join(dir,name),body,{flag:'wx',mode:0o600});
  console.log(JSON.stringify(result.manifest));
 }catch{console.error('Review candidate stopped. No deployment performed.');process.exitCode=1;}
}
