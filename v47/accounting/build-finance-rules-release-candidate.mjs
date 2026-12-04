import {readAcademicRulesBase} from './read-academic-rules-base.mjs';
// Offline only. Creates separate review files, never active configuration.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {buildFinanceRulesCandidate} from './finance-rules-release-candidate.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
try{
 if(process.argv.length!==3||process.env.GITHUB_ACTIONS||process.env.CI)throw Error('Private local review only');
 const result=buildFinanceRulesCandidate({...readAcademicRulesBase(),fragment:read('./finance-access-rules.fragment'),candidateIndexes:JSON.parse(read('./finance-intake-indexes.candidate.json'))});
 const dest=resolve(process.argv[2]);
 // New directory only. Never overwrite an existing file or active configuration.
 mkdirSync(dest,{mode:0o700});
 for(const [name,body] of [['firestore.review.rules',result.rules],['firestore.review.indexes.json',result.indexText],['manifest.review.json',JSON.stringify(result.manifest,null,2)+'\n']])writeFileSync(join(dest,name),body,{flag:'wx',mode:0o600});
 console.log(JSON.stringify(result.manifest));
}catch{console.error('Finance release candidate stopped; no deployment performed.');process.exitCode=1;}
