import assert from 'node:assert/strict';
import {estimateSparkDay,estimateCompleteSubjectSaveDay,estimateReadyRosterReadFloor,estimateNamedReadyRosterFloor,estimatePinnedReadyWorkflowDay,estimateConsolidatedWorkflowDay,estimateCurrentPinnedWorkflowDay} from './spark-capacity.mjs';
import {loadPlatformSchoolCounts} from './super-admin-dashboard.mjs';
const input={schools:30,studentsPerSchool:500,attendancePerStudent:1,otherReadsPerSchool:1000,otherWritesPerSchool:50,dashboardUsersPerSchool:10,activityHours:1};
const result=estimateSparkDay(input);
assert.equal(result.attendanceWrites,15000);assert.equal(result.heartbeatWrites,1500);
assert.equal(result.writes,18000);assert.equal(result.reads,30000);assert.equal(result.withinEstimatedDailyQuota,true);
assert.equal(estimateSparkDay({...input,studentsPerSchool:1500}).withinEstimatedDailyQuota,false);
assert.equal(estimateSparkDay({...input,activityHours:0}).heartbeatWrites,0);
assert.throws(()=>estimateSparkDay({...input,activityHours:25}),/hours/);
assert.throws(()=>estimateSparkDay({...input,schools:-1}),/Invalid/);
let reads=0;
const opts={db:{},actor:{uid:'root',role:'super_admin',active:true},assertSession:()=>{},
 api:{collection:()=> 'schools',where:(...a)=>a,query:(...a)=>a,getCountFromServer:async q=>{reads++;return {data:()=>({count:q==='schools'?42:37})}}}};
assert.deepEqual(await loadPlatformSchoolCounts(opts),{totalSchools:42,activeSchools:37,inactiveSchools:5});
assert.equal(reads,2);
await assert.rejects(loadPlatformSchoolCounts({...opts,actor:{uid:'x',role:'school_admin',active:true}}),/Super Admin/);
assert.equal(reads,2);
console.log('PASS Spark capacity scenario and unpaginated platform school counts');

const completeSubject=estimateCompleteSubjectSaveDay({schools:30,studentsPerSchool:500,classesPerSchool:10,subjectsPerStudent:8});
assert.deepEqual(completeSubject,{classSubjectSaves:2400,studentSubjectRows:120000,minimumRosterReads:240000,draftWrites:2400,minimumRosterReadDays:5,exceedsDailyReadQuota:true,exceedsDailyWriteQuota:false,liveQuotaVerified:false,publicationIncluded:false});
const smallSave=estimateCompleteSubjectSaveDay({schools:1,studentsPerSchool:192,classesPerSchool:10,subjectsPerStudent:8});
assert.equal(smallSave.minimumRosterReads,3072);
assert.equal(smallSave.draftWrites,80);
for(const invalid of [{schools:0},{studentsPerSchool:1501},{classesPerSchool:16},{subjectsPerStudent:0}])assert.throws(()=>estimateCompleteSubjectSaveDay({schools:30,studentsPerSchool:500,classesPerSchool:10,subjectsPerStudent:8,...invalid}));
console.log('PASS actual complete-subject Draft operation lower-bound scenario; full roster reads, not draft writes, exceed Spark for simultaneous large-school workloads.');

assert.deepEqual(estimateReadyRosterReadFloor({schools:30,studentsPerSchool:500,classesPerSchool:10,subjectsPerStudent:8}),{classSubjectSaves:2400,initialStudentProfileReads:120000,manifestReads:9600,minimumDirectRosterReads:129600,exceedsDailyReadQuota:true,liveQuotaVerified:false,publicationIncluded:false});
console.log('PASS ready-mode roster read floor: initial full student profiles still exceed the project-wide daily free read allowance in the large scenario.');

const scenario={schools:30,studentsPerSchool:500,classesPerSchool:10,subjectsPerStudent:8};
assert.deepEqual(estimateNamedReadyRosterFloor(scenario),{classSubjectSaves:2400,studentSubjectRows:120000,adminSaves:2400,teacherSaves:0,manifestReads:12000,rosterRegistryReads:9600,minimumDirectRosterSourceReads:21600,draftWrites:2400,remainingReadAllowanceBeforeOtherOperations:28400,exceedsDailyReadQuota:false,liveQuotaVerified:false,publicationIncluded:false});
assert.equal(estimateNamedReadyRosterFloor({...scenario,adminShare:0}).minimumDirectRosterSourceReads,16800);
assert.equal(estimateNamedReadyRosterFloor({...scenario,adminShare:0.5}).minimumDirectRosterSourceReads,19200);
assert.throws(()=>estimateNamedReadyRosterFloor({...scenario,adminShare:1.1}),/Invalid/);
console.log('PASS named ready roster-source floor: 16,800–21,600 direct reads, 2,400 Draft writes; remaining dependencies and billing unverified.');

assert.deepEqual(estimatePinnedReadyWorkflowDay(scenario),{classSubjectSaves:2400,studentSubjectRows:120000,adminSaves:2400,teacherSaves:0,saveReadOperations:31200,loadAndCheckReadOperations:50400,explicitReadOperations:81600,draftWrites:2400,exceedsDailyReadAllowanceIfAllBilled:true,minimumDaysIfAllBilled:2,liveQuotaVerified:false,publicationIncluded:false});
assert.equal(estimatePinnedReadyWorkflowDay({...scenario,adminShare:0}).explicitReadOperations,108000);
assert.equal(estimatePinnedReadyWorkflowDay({...scenario,adminShare:0.5}).explicitReadOperations,94800);
assert.equal(estimatePinnedReadyWorkflowDay({...scenario,adminShare:0}).minimumDaysIfAllBilled,3);
console.log('PASS current UI workflow operation model: 81,600–108,000 explicit reads if all billed, before rule dependencies and other activity; not quota acceptance.');

assert.equal(estimateConsolidatedWorkflowDay(scenario).explicitReadOperations,67200);
assert.equal(estimateConsolidatedWorkflowDay({...scenario,adminShare:0}).explicitReadOperations,64800);
assert.equal(estimateConsolidatedWorkflowDay({...scenario,adminShare:0.5}).explicitReadOperations,66000);
console.log('PASS consolidated Load/Check operation estimate; still not capacity acceptance');

assert.equal(estimateCurrentPinnedWorkflowDay(scenario).explicitReadOperations,64800);
assert.equal(estimateCurrentPinnedWorkflowDay({...scenario,adminShare:0}).explicitReadOperations,62400);
assert.equal(estimateCurrentPinnedWorkflowDay({...scenario,adminShare:0.5}).explicitReadOperations,63600);
console.log('PASS current pinned workload model; billing and 30-school acceptance remain unverified');
