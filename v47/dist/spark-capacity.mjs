// Scenario estimator, not real usage telemetry or a guarantee of capacity.
// Firestore Standard free quotas apply to the entire project, not each school.
// https://firebase.google.com/docs/firestore/quotas
export const SPARK_LIMITS=Object.freeze({reads:50000,writes:20000,storageGiB:1});
export function estimateSparkDay({schools,studentsPerSchool,attendancePerStudent,otherReadsPerSchool,otherWritesPerSchool,dashboardUsersPerSchool,activityHours}){
 const inputs={schools,studentsPerSchool,attendancePerStudent,otherReadsPerSchool,otherWritesPerSchool,dashboardUsersPerSchool,activityHours};
 for(const [key,value] of Object.entries(inputs))if(!Number.isSafeInteger(value)||value<0||value>1000000)throw Error('Invalid '+key);
 if(activityHours>24)throw Error('Activity hours must be 0–24');
 const attendanceWrites=schools*studentsPerSchool*attendancePerStudent;
 // Upper bound for foreground activity during the indicated window, including
 // a possible initial heartbeat at the start. No activity means zero.
 const heartbeatWrites=schools*dashboardUsersPerSchool*(activityHours===0?0:activityHours*4+1);
 const reads=schools*otherReadsPerSchool;
 const writes=attendanceWrites+heartbeatWrites+schools*otherWritesPerSchool;
 if(!Number.isSafeInteger(reads)||!Number.isSafeInteger(writes))throw Error('Scenario too large');
 return {attendanceWrites,heartbeatWrites,reads,writes,readBudgetRemaining:SPARK_LIMITS.reads-reads,
  writeBudgetRemaining:SPARK_LIMITS.writes-writes,withinEstimatedDailyQuota:reads<=SPARK_LIMITS.reads&&writes<=SPARK_LIMITS.writes};
}

// Minimum direct document operations of the EXISTING complete-subject
// Admin/Teacher Draft save services, not the separate publication experiment.
// Both loadCompleteClassRoster before commit and after acknowledgement.
// Assume each class/subject is saved once, all classes populated, and every
// student takes the modeled number of subjects. Exclude UI loading, lookahead,
// session/assignment/settings/transaction reads, rule reads and retries.
// Do not claim observed billing or capacity from a synthetic scenario.
export function estimateCompleteSubjectSaveDay({schools,studentsPerSchool,classesPerSchool,subjectsPerStudent}){
 for(const [key,value,max] of [['schools',schools,1000],['studentsPerSchool',studentsPerSchool,1500],['classesPerSchool',classesPerSchool,15],['subjectsPerStudent',subjectsPerStudent,30]]){
  if(!Number.isSafeInteger(value)||value<1||value>max)throw Error('Invalid '+key);
 }
 if(classesPerSchool>studentsPerSchool)throw Error('Classes exceed students');
 const classSubjectSaves=schools*classesPerSchool*subjectsPerStudent;
 const studentSubjectRows=schools*studentsPerSchool*subjectsPerStudent;
 const minimumRosterReads=2*studentSubjectRows;
 const draftWrites=classSubjectSaves;
 return Object.freeze({classSubjectSaves,studentSubjectRows,minimumRosterReads,draftWrites,
  minimumRosterReadDays:Math.ceil(minimumRosterReads/SPARK_LIMITS.reads),
  exceedsDailyReadQuota:minimumRosterReads>SPARK_LIMITS.reads,
  exceedsDailyWriteQuota:draftWrites>SPARK_LIMITS.writes,
  liveQuotaVerified:false,publicationIncluded:false});
}

// Ready-mode direct roster reads only. No billing telemetry. Initial UI load
// still queries actual student profiles; Admin Check uses one compact doc,
// Save uses preflight, transaction and post-ack manifest reads. Excludes all
// other dependencies, rule reads, retries, imports, reviews and publication.
export function estimateReadyRosterReadFloor(input){
 const legacy=estimateCompleteSubjectSaveDay(input);
 const initialStudentProfileReads=legacy.studentSubjectRows;
 const manifestReads=legacy.classSubjectSaves*4;
 const minimumDirectRosterReads=initialStudentProfileReads+manifestReads;
 return Object.freeze({classSubjectSaves:legacy.classSubjectSaves,initialStudentProfileReads,manifestReads,minimumDirectRosterReads,
  exceedsDailyReadQuota:minimumDirectRosterReads>SPARK_LIMITS.reads,liveQuotaVerified:false,publicationIncluded:false});
}

// Named ready manifest path: each subject is loaded, checked and saved once.
// Admin: display + inspection + preflight + transaction + post-commit = 5
// manifest reads. Teacher: display + preflight + transaction + post-commit = 4.
// Each non-transaction roster load also reads the registry (4 Admin, 3 Teacher).
// This is ONLY the roster-source subset of total billable document reads.
// Excludes all other school/session/assignment/subject/settings/draft reads,
// rules dependency reads, UI/options, retries, attendance and publication.
export function estimateNamedReadyRosterFloor(input){
 const base=estimateCompleteSubjectSaveDay(input);
 const adminShare=input.adminShare??1;
 if(typeof adminShare!=='number'||!Number.isFinite(adminShare)||adminShare<0||adminShare>1)throw Error('Invalid Admin save share');
 const adminSaves=Math.ceil(base.classSubjectSaves*adminShare),teacherSaves=base.classSubjectSaves-adminSaves;
 const manifestReads=5*adminSaves+4*teacherSaves;
 const rosterRegistryReads=4*adminSaves+3*teacherSaves;
 const minimumDirectRosterSourceReads=manifestReads+rosterRegistryReads;
 return Object.freeze({classSubjectSaves:base.classSubjectSaves,studentSubjectRows:base.studentSubjectRows,adminSaves,teacherSaves,manifestReads,rosterRegistryReads,minimumDirectRosterSourceReads,draftWrites:base.draftWrites,remainingReadAllowanceBeforeOtherOperations:SPARK_LIMITS.reads-minimumDirectRosterSourceReads,exceedsDailyReadQuota:minimumDirectRosterSourceReads>SPARK_LIMITS.reads,liveQuotaVerified:false,publicationIncluded:false});
}

// Current complete named-ready UI path with an existing or non-prefilled
// Draft. Explicit successful SDK operations, not Firestore billing telemetry.
// Admin Load: 2 session checks in settings discovery (4), settings query (1),
// named roster (2), prior Draft (1), final session (2) = 10.
// Admin Check: initial session (2), discovery (5), roster (2), final (2) = 11.
// Teacher Load: 2 assignment checks (8 each), settings discovery (5),
// roster (2), prior Draft (1), three further session checks (6) = 30.
// Teacher Validate is local. UI-pinned Save: emulator confirmed 13 / 15.
// Exclude initial login/options, legacy prefill, rules reads, query index
// entries, retries, idle/activity, Excel, attendance and official publication.
// Cached SDK reads may bill differently; these are operation counts, not a
// proven billable lower bound or guarantee of remaining quota.
export function estimatePinnedReadyWorkflowDay(input){
 const base=estimateNamedReadyRosterFloor(input);
 const adminReadOperations=base.adminSaves*34;
 const teacherReadOperations=base.teacherSaves*45;
 const explicitReadOperations=adminReadOperations+teacherReadOperations;
 const saveReadOperations=base.adminSaves*13+base.teacherSaves*15;
 return Object.freeze({classSubjectSaves:base.classSubjectSaves,studentSubjectRows:base.studentSubjectRows,adminSaves:base.adminSaves,teacherSaves:base.teacherSaves,saveReadOperations,loadAndCheckReadOperations:explicitReadOperations-saveReadOperations,explicitReadOperations,draftWrites:base.draftWrites,exceedsDailyReadAllowanceIfAllBilled:explicitReadOperations>SPARK_LIMITS.reads,minimumDaysIfAllBilled:Math.ceil(explicitReadOperations/SPARK_LIMITS.reads),liveQuotaVerified:false,publicationIncluded:false});
}

// After explicit initial/final server verification replaced redundant nested
// membership checks on Load/Check. Legacy prefill is excluded (extra checks).
// Admin Load 8, Check 7, Save 13. Teacher Load 12, Save 15. Counts are
// source-derived SDK operations, not observed billing; no rule reads included.
export function estimateConsolidatedWorkflowDay(input){
 const base=estimatePinnedReadyWorkflowDay(input);
 const loadAndCheckReadOperations=15*base.adminSaves+12*base.teacherSaves;
 const explicitReadOperations=loadAndCheckReadOperations+base.saveReadOperations;
 return Object.freeze({...base,loadAndCheckReadOperations,explicitReadOperations,exceedsDailyReadAllowanceIfAllBilled:explicitReadOperations>SPARK_LIMITS.reads,minimumDaysIfAllBilled:Math.ceil(explicitReadOperations/SPARK_LIMITS.reads)});
}

// Current pinned Save removes the redundant registry probe; the transaction
// still validates the registry and post-commit reads independently verify it.
export function estimateCurrentPinnedWorkflowDay(input){
 const base=estimateConsolidatedWorkflowDay(input);
 const saveReadOperations=12*base.adminSaves+14*base.teacherSaves;
 const explicitReadOperations=base.loadAndCheckReadOperations+saveReadOperations;
 return Object.freeze({...base,saveReadOperations,explicitReadOperations,exceedsDailyReadAllowanceIfAllBilled:explicitReadOperations>SPARK_LIMITS.reads,minimumDaysIfAllBilled:Math.ceil(explicitReadOperations/SPARK_LIMITS.reads)});
}
