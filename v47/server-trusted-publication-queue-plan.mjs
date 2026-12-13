// Offline operator scheduling model for the existing trusted one-shot service.
// Estimates, not live billing measurements or authority to execute publication.
// Seven complete roster reads: preview, execution inspection, two stage snapshots,
// two preflight snapshots and one commit snapshot. Extra allowance for metadata,
// page verification, membership and pointer reads; excludes retries/index traffic.
// A class is never split across days. No Firebase import, network call or write.
export function planTrustedPublicationQueue({jobs,readBudget=35000,writeBudget=14000}){
 if(!Array.isArray(jobs)||jobs.length>10000||![readBudget,writeBudget].every(n=>Number.isSafeInteger(n)&&n>=1)||readBudget>35000||writeBudget>14000)throw Error('Invalid bounded daily budget');
 const seen=new Set(),days=[],deferred=[];let day=null;
 for(const job of jobs){
  if(!job||typeof job.schoolId!=='string'||!/^\d{5,20}$/.test(job.schoolId)||typeof job.classId!=='string'||!/^(?:ECD|LKG|UKG|[1-9]|1[012])$/.test(job.classId)||typeof job.subjectId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(job.subjectId)||!['1st','2nd','3rd','final'].includes(job.examId)||!Number.isSafeInteger(job.rosterCount)||job.rosterCount<1||job.rosterCount>1500)throw Error('Invalid job scope');
  const key=JSON.stringify([job.schoolId,job.classId,job.subjectId,job.examId]);
  if(seen.has(key))throw Error('Duplicate publication scope');seen.add(key);
  const pages=Math.ceil(job.rosterCount/100),reads=7*job.rosterCount+80+8*pages,writes=pages+5;
  const item={schoolId:job.schoolId,classId:job.classId,subjectId:job.subjectId,examId:job.examId,rosterCount:job.rosterCount,reads,writes};
  if(reads>readBudget||writes>writeBudget){deferred.push(item);continue}
  if(!day||day.reads+reads>readBudget||day.writes+writes>writeBudget){day={day:days.length+1,reads:0,writes:0,jobs:[]};days.push(day)}
  day.reads+=reads;day.writes+=writes;day.jobs.push(item);
 }
 return {days,deferred,readBudget,writeBudget,estimatedDays:days.length,liveQuotaVerified:false,writeAuthorized:false,productionApproved:false};
}
