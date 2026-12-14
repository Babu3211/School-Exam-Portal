// Local process only. Receives the scoped private inventory via stdin, never logs it.
// Existing validated planner is the sole source of candidate writes.
import {readFileSync} from 'node:fs';
import {planHistoricalNonMarkCreates,reviewedHistoricalCreateBatches,compareHistoricalArchiveCoverage} from '../historical-nonmark-migration-plan.mjs';
const sid='300160003',project='smss-exam-portal-v47';
try {
 if(process.env.CI||process.env.GITHUB_ACTIONS)throw Error('Private inventory forbidden in CI');
 const input=JSON.parse(readFileSync(0,'utf8'));
 if(input.schoolId!==sid)throw Error('Wrong school');
 const plan=planHistoricalNonMarkCreates(input);
 const batches=plan.creates.length?reviewedHistoricalCreateBatches({plan,expectedDigest:plan.digest,expectedCount:plan.creates.length,projectId:project}):[];
 // This pipe is captured in private local process memory by the caller.
 process.stdout.write(JSON.stringify({summary:plan.summary,reviewDigest:plan.reviewDigest,snapshotDigest:plan.digest,batches}));
}catch{process.stderr.write('Private historical planner refused input\n');process.exitCode=1}
