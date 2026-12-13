// Read-only workload model for the emulator-only one-row Spark proof.
// No production usage metric, writes, scheduling, or release approval.
export const SPARK_LIMITS=Object.freeze({reads:50000,writes:20000});
// Distinct rule dependencies: school, member, roster, settings, source, review.
// Candidate accesses these six plus the proof. Actual SDK traffic, retries,
// index reads and other features are excluded; the model is a lower estimate.
export function planSparkProofWorkload({schools,studentsPerSchool,subjectsPerStudent,classesPerSchool=10,reservePercent=30}){
 for(const [name,n,max] of [['schools',schools,1000],['studentsPerSchool',studentsPerSchool,1500],['subjectsPerStudent',subjectsPerStudent,30],['classesPerSchool',classesPerSchool,15]]){
  if(!Number.isSafeInteger(n)||n<1||n>max)throw Error('Invalid '+name);
 }
 if(classesPerSchool>studentsPerSchool||!Number.isSafeInteger(reservePercent)||reservePercent<0||reservePercent>=100)throw Error('Invalid class count or reserve');
 const rows=schools*studentsPerSchool*subjectsPerStudent;
 const proofs=schools*classesPerSchool*subjectsPerStudent;
 const reads=rows*6+proofs*13;
 const writes=rows+proofs*2;
 const budgetReads=Math.floor(SPARK_LIMITS.reads*(100-reservePercent)/100);
 const budgetWrites=Math.floor(SPARK_LIMITS.writes*(100-reservePercent)/100);
 return Object.freeze({rows,proofs,reads,writes,budgetReads,budgetWrites,
  minimumDays:Math.max(Math.ceil(reads/budgetReads),Math.ceil(writes/budgetWrites)),
  fitsOneDay:reads<=budgetReads&&writes<=budgetWrites,
  liveQuotaVerified:false,productionApproved:false});
}
