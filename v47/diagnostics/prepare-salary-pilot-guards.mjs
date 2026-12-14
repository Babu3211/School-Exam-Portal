// Pure, fail-closed guard for an owner-approved single-field exemption and closed pilot control.
export const project='smss-exam-portal-v47',schoolId='300160003',year='2083/84';
export const fieldName='projects/'+project+'/databases/(default)/collectionGroups/accounting_salary_full_profile_inbox/fields/profileJson';
export const controlPath='schools/'+schoolId+'/accounting_salary_full_profile_control/2083-84';
export const control={schoolId,fiscalYear:year,status:'closed',schema:'browser-full-salary-inbox-v1'};
export const priorRules='1933b4ed308e780b5c63db5fa2717395a40d29f3';
export const targetRules='69f20aff0abae49a3aee137bd9b758122733c3d8',targetIndexes='1215325722c720586d685b6f1b3197e2d7159a4d';
const stop=()=>{throw Error('Pilot preparation refused: scope or state differs');};
const branch='refs/heads/smss-v47-multischool-work';
export function assertContext(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||e.GITHUB_REF!==branch||e.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-prepare-closed-salary-pilot.yml@'+branch||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??'')||e.V47_PILOT_APPROVAL!=='PREPARE CLOSED SALARY PILOT 300160003 '+e.GITHUB_SHA||e.V47_EVIDENCE!=='BACKUP AND SPARK QUOTA VERIFIED'||e.FIRESTORE_EMULATOR_HOST||e.FIREBASE_AUTH_EMULATOR_HOST)stop();
}
export function fieldAction(f){
 const c=f?.indexConfig;
 if(f?.name!==fieldName||!c||typeof c!=='object'||Array.isArray(c)||c.reverting===true||f.ttlConfig!=null||!Array.isArray(c.indexes??[]))stop();
 if((c.usesAncestorConfig===false||c.usesAncestorConfig===undefined)&&(c.indexes??[]).length===0)return 'already-exempt';
 if(c.usesAncestorConfig===true)return 'exempt-inherited-only';
 stop(); // Never overwrite a custom index or retention policy.
}
export function controlAction(value){
 if(value==null)return 'create-closed';
 if(Object.keys(value).sort().join(',')!==Object.keys(control).sort().join(',')||Object.keys(control).some(k=>value[k]!==control[k]))stop();
 return 'already-closed';
}
export function assertEmptyPilot({school,grants,assignments,drafts,controls}){
 if(school?.id!==schoolId||school.active!==true||![grants,assignments,drafts,controls].every(Array.isArray)||grants.length||assignments.length||drafts.length||controls.length>1)stop();
 if(controls.length){if(controls[0].path!==controlPath)stop();controlAction(controls[0].data);}
}
