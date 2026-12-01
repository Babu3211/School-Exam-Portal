// Local process pipe only; no private record output, no database writes.
import {readFileSync} from 'node:fs';
import {privateHistoricalMarksCandidates} from '../historical-marks-review-plan.mjs';
const expectedDigest='ff9106042e1bdf6d6c88277162eee23ae578ed4c09e4f168a21bb724fa6f1dd8';
const scopes=[['1','Hamro serofero',11],['1','Mathematics',11],['1','Nepali',11],['2','Nepali',16],['3','Computer Science',10],['3','Hamro Dhunibeshi',10],['3','Nepali',10],['4','Hamro Serofero',20],['4','Nepali',20],['5','Mathematics',19],['8','Social Studies and Human Values Education',23],['9','ऐच्छिक प्रथम: अतिरिक्त गणित',8],['10','ऐच्छिक द्वितीय: कम्प्युटर विज्ञान',18]];
try{
 if(process.env.CI||process.env.GITHUB_ACTIONS)throw Error('Private inventory refused in CI');
 const raw=JSON.parse(readFileSync(0,'utf8'));
 const input={schoolId:raw.schoolId,review:{existingSettingValidated:187,scopes:scopes.map(([classId,subject,validated])=>({classId,subject,term:'1st',validated,missingStudents:validated,status:'existing_setting_matches_source'}))}};
 for(const key of ['source','target','subjects','settings','students','exams'])input[key]=new Map(Object.entries(raw[key]));
 const result=privateHistoricalMarksCandidates(input,{expectedDigest,expectedCount:187});
 if(process.argv.length===2)process.stdout.write(JSON.stringify(result.summary));
 else if(process.argv.length===3&&process.argv[2]==='--private-apply-pipe')process.stdout.write(JSON.stringify(result));
 else throw Error('Unknown mode');
}catch{process.stderr.write('Exact reviewed historical marks inventory changed or refused\n');process.exitCode=1}
