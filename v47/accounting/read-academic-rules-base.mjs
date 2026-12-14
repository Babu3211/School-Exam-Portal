// Exact extraction for synthetic finance candidates only; never used for deployment.
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const fragment=read('./finance-full-draft-release.fragment'),anchor='    match /schools/{sid} {',insert=anchor+'\n'+fragment;
const override={collectionGroup:'accounting_salary_full_profile_inbox',fieldPath:'profileJson',indexes:[]};
export function extractAcademicRulesBase(rules,indexes){
 const reject=()=>{throw Error('Unexpected canonical finance rules or indexes');};
 if(typeof rules!=='string'||rules.split(anchor).length!==2||!Array.isArray(indexes?.indexes)||!Array.isArray(indexes?.fieldOverrides))reject();
 const parts=rules.split(insert);
 if(parts.length!==2)reject();
 const baseRules=parts.join(anchor);
 if(/match\s+\/accounting_/.test(baseRules)||rules!==baseRules.replace(anchor,()=>insert))reject();
 const financeOverrides=indexes.fieldOverrides.filter(v=>v.collectionGroup.startsWith('accounting_'));
 if(indexes.indexes.some(v=>v.collectionGroup.startsWith('accounting_'))||financeOverrides.length!==1||JSON.stringify(financeOverrides[0])!==JSON.stringify(override))reject();
 return {baseRules,baseIndexes:{...indexes,fieldOverrides:indexes.fieldOverrides.filter(v=>v!==financeOverrides[0])}};
}
export function readAcademicRulesBase(){return extractAcademicRulesBase(read('../firestore.rules'),JSON.parse(read('../firestore.indexes.json')));}
