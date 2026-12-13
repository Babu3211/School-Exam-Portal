// Private owner-local pipe only; no network or credentials.
import {readFileSync} from 'node:fs';
import {privateHistoricalMarksCandidates,planHistoricalMarksReview} from '../historical-marks-review-plan.mjs';
try{
 if(process.env.CI||process.env.GITHUB_ACTIONS||process.argv[2]!=='--private-apply-pipe'||process.argv.length!==3)throw Error('Private local mode required');
 const raw=JSON.parse(readFileSync(0,'utf8'));
 const input={schoolId:raw.schoolId,review:{existingSettingValidated:38,scopes:[{classId:'2',subject:'Hamro Serofero',term:'1st',validated:16,missingStudents:16,status:'existing_setting_matches_source'},{classId:'6',subject:'Social Studies and Human Values Education',term:'1st',validated:22,missingStudents:22,status:'existing_setting_matches_source'}]}};
 for(const key of ['source','target','subjects','settings','students','exams'])input[key]=new Map(Object.entries(raw[key]));
 const diagnostic=planHistoricalMarksReview(input);
 // Safe aggregate only: never print private records or identifiers.
 if(diagnostic.digest!=='549026f21a4f8c5547b96d36e0babf2a27818b45e4726f49a6f1951cb8a9c185')process.stderr.write('REVIEW AGGREGATE: '+JSON.stringify(diagnostic)+'\n');
 const result=privateHistoricalMarksCandidates(input,{expectedDigest:'549026f21a4f8c5547b96d36e0babf2a27818b45e4726f49a6f1951cb8a9c185',expectedCount:38});
 if(result.summary.portableDigest!=='5f012c6f4ce7c6a5e7b6a8260f3d34e151d33cf8ea92fa17be9c47207b8bcbcb'||result.summary.scopeCount!==2)throw Error('Reviewed inventory changed');
 process.stdout.write(JSON.stringify(result));
}catch(e){const safe=['Bounded exact school inventory required','Strict settings review required','Foreign destination','Foreign or duplicate original mark','Duplicate target mark','Existing source fields differ','Duplicate reviewed subject','Alternate ID already exists','Subject identity changed','Settings identity changed','Original dependency changed','Original field collision','Exact review candidate count differs','Reviewed candidate digest or count changed','Reviewed inventory changed'];process.stderr.write('Exact catchup review refused: '+(safe.includes(e.message)?e.message:'guard')+'\n');process.exitCode=1}
