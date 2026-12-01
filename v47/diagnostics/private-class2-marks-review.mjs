// Private owner-local pipe only; no network or credentials.
import {readFileSync} from 'node:fs';
import {privateHistoricalMarksCandidates} from '../historical-marks-review-plan.mjs';
try{
 if(process.env.CI||process.env.GITHUB_ACTIONS||process.argv[2]!=='--private-apply-pipe'||process.argv.length!==3)throw Error('Private local mode required');
 const raw=JSON.parse(readFileSync(0,'utf8'));
 const input={schoolId:raw.schoolId,review:{existingSettingValidated:16,scopes:[{classId:'2',subject:'Hamro Serofero',term:'1st',validated:16,missingStudents:16,status:'existing_setting_matches_source'}]}};
 for(const key of ['source','target','subjects','settings','students','exams'])input[key]=new Map(Object.entries(raw[key]));
 const result=privateHistoricalMarksCandidates(input,{expectedDigest:'a159e37a0336326ae11714fb042dcfdbb0306f8adf8fc8cecb1671e14f8a3934',expectedCount:16});
 if(result.summary.source!==338||result.summary.target!==282||result.summary.remainingMissing!==40||result.summary.scopeCount!==1)throw Error('Reviewed inventory changed');
 process.stdout.write(JSON.stringify(result));
}catch{process.stderr.write('Exact Class 2 reviewed digest refused\n');process.exitCode=1}
