// Pure guards for the separately owner-approved, Rules-only activation.
export const reviewedTargetBlob='69f20aff0abae49a3aee137bd9b758122733c3d8';
export const reviewedIndexesBlob='1215325722c720586d685b6f1b3197e2d7159a4d';
export const fieldName='projects/smss-exam-portal-v47/databases/(default)/collectionGroups/accounting_salary_full_profile_inbox/fields/profileJson';
const branch='refs/heads/smss-v47-multischool-work';
const workflow='Babu3211/School-Exam-Portal/.github/workflows/v47-approved-salary-draft-rules.yml@'+branch;
const stop=()=>{throw Error('Salary activation refused: exact approval or preflight evidence missing');};
export function assertActivationContext(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||e.GITHUB_WORKFLOW_REF!==workflow||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_REF!==branch||!/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')||e.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 SALARY DRAFT RULES '+e.GITHUB_SHA||e.V47_EXPECTED_RULES_BLOB!==reviewedTargetBlob||e.V47_EXPECTED_INDEXES_BLOB!==reviewedIndexesBlob||e.V47_OWNER_EVIDENCE!=='BACKUP QUOTA AND CLOSED PILOT VERIFIED'||e.FIRESTORE_EMULATOR_HOST||e.FIREBASE_AUTH_EMULATOR_HOST)stop();
}
export function assertIndexExemption(field){
 const c=field?.indexConfig;
 if(field?.name!==fieldName||field.ttlConfig!=null||!c||typeof c!=='object'||Array.isArray(c)||(c.usesAncestorConfig!==undefined&&c.usesAncestorConfig!==false)||(c.reverting!==undefined&&c.reverting!==false)||!Array.isArray(c.indexes??[])||(c.indexes??[]).length!==0)stop();
}
export function assertClosedControls(rows){
 if(!Array.isArray(rows)||rows.length!==1)stop();
 for(const r of rows){const c=r.data;if(r.path!=='schools/300160003/accounting_salary_full_profile_control/2083-84'||!c||Object.keys(c).sort().join(',')!=='fiscalYear,schema,schoolId,status'||c.schoolId!=='300160003'||c.fiscalYear!=='2083/84'||c.status!=='closed'||c.schema!=='browser-full-salary-inbox-v1')stop();}
}
