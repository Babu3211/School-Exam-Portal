// Read-only readiness inspection for the existing, disabled-by-default Rules candidate.
// No Rules creation, release update, school opt-in, academic writes or billing changes.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {integratedCandidateRules} from '../experiments/spark-reviewed-class-save/integrated-candidate-rules.mjs';
const repo='Babu3211/School-Exam-Portal',ref='refs/heads/smss-v47-multischool-work';
const project='smss-exam-portal-v47',root='projects/'+project,schoolId='300160003';
const baseline='f0b324aedbdd72a1217d55dad3ff1802ed0e1d32';
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
const rulesetName=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.slice((root+'/rulesets/').length));
const candidate=integratedCandidateRules();
const candidateBlob=blob(candidate);
if(candidateBlob===baseline)throw Error('Candidate must differ from baseline');
export function readinessState(data,{assignedEnabledCount=0,frozenSchoolCount=0}={}){
 const targetSharedLedgerEnabled=data?.sparkReviewedClassSavesEnabled===true;
 const targetAssignedTeacherEnabled=data?.sparkAssignedTeacherInternalSaveEnabled===true;
 const targetRosterReady=data?.rosterManifestMode==='ready';
 const targetFreezeClear=data?.academicWriteFrozen===undefined||data?.academicWriteFrozen===false;
 const anyOtherAssignedTeacherEnabledSchool=assignedEnabledCount>(targetAssignedTeacherEnabled?1:0);
 const anyFrozenSchool=frozenSchoolCount>0;
 const alreadyEnabled=targetSharedLedgerEnabled&&targetAssignedTeacherEnabled&&targetRosterReady&&targetFreezeClear&&!anyOtherAssignedTeacherEnabledSchool&&!anyFrozenSchool;
 const readyForActivation=targetSharedLedgerEnabled&&!targetAssignedTeacherEnabled&&targetRosterReady&&targetFreezeClear&&!anyOtherAssignedTeacherEnabledSchool&&!anyFrozenSchool;
 return {targetRosterReady,targetSharedLedgerEnabled,targetAssignedTeacherEnabled,targetFreezeClear,anyOtherAssignedTeacherEnabledSchool,anyFrozenSchool,alreadyEnabled,readyForActivation,quotaVerified:false,activationAuthorized:false,changed:false};
}
if(process.argv.includes('--offline')){
 const ready=readinessState({sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:false,rosterManifestMode:'ready',academicWriteFrozen:false});
 if(!ready.readyForActivation||ready.alreadyEnabled||ready.quotaVerified||ready.activationAuthorized)throw Error('Expected exact one-school pre-activation state');
 const enabled=readinessState({sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,rosterManifestMode:'ready',academicWriteFrozen:false},{assignedEnabledCount:1});
 if(!enabled.alreadyEnabled||enabled.readyForActivation)throw Error('Expected already-enabled exact school state');
 const blocked=[readinessState({sparkReviewedClassSavesEnabled:false,sparkAssignedTeacherInternalSaveEnabled:false,rosterManifestMode:'ready'}),readinessState({sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:false,rosterManifestMode:'ready'},{assignedEnabledCount:1}),readinessState({sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:false,rosterManifestMode:'ready',academicWriteFrozen:true}),readinessState({sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:false,rosterManifestMode:'stale'})];
 if(blocked.some(x=>x.readyForActivation||x.alreadyEnabled))throw Error('Unsafe activation precondition accepted');
 console.log('PASS exact school shared-ledger flag, assigned-teacher flag, ready-roster, freeze, and no-other-school gates');
 console.log('PASS offline reviewed Rules fingerprint: '+candidateBlob);
}else{
 const env=process.env;
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!==ref||env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-reviewed-save-rules-readiness.yml@'+ref||env.GITHUB_EVENT_NAME!=='push'||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??''))throw Error('Exact V47 read-only workflow context required');
 const key=JSON.parse(env.V47_TARGET_AUDIT_CREDENTIAL??'null');delete env.V47_TARGET_AUDIT_CREDENTIAL;
 if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const credential=cert(key),app=initializeApp({projectId:project,credential},'reviewed-save-readiness');
 try{
  async function getRules(name){
   if(name!==root+'/releases/cloud.firestore'&&!rulesetName(name))throw Error('Invalid Rules resource');
   const {access_token}=await credential.getAccessToken();
   const response=await fetch('https://firebaserules.googleapis.com/v1/'+name,{method:'GET',headers:{Authorization:'Bearer '+access_token},redirect:'error',signal:AbortSignal.timeout(30000)});
   if(!response.ok)throw Error('Rules GET HTTP '+response.status);
   return response.json();
  }
  const release=root+'/releases/cloud.firestore';
  const active=(await getRules(release)).rulesetName;
  if(!rulesetName(active))throw Error('Unexpected active Rules resource');
  const files=(await getRules(active)).source?.files;
  if(active!==root+'/rulesets/f695f077-62e7-4daa-8905-c450e03c3dc6'||!Array.isArray(files)||files.length!==1||typeof files[0].content!=='string'||blob(files[0].content)!==candidateBlob)throw Error('Live activated Rules mismatch');
  const priorFiles=(await getRules(root+'/rulesets/db1e01ee-c65a-4a91-9157-5e98e10e98c2')).source?.files;
  if(!Array.isArray(priorFiles)||priorFiles.length!==1||typeof priorFiles[0].content!=='string'||blob(priorFiles[0].content)!==baseline)throw Error('Prior rollback source mismatch');
  const db=getFirestore(app),schools=db.collection('schools');
  // One exact school document plus two bounded count-only queries; no marks, students or Auth reads.
  const [school,assigned,frozen]=await Promise.all([schools.doc(schoolId).get(),schools.where('sparkAssignedTeacherInternalSaveEnabled','==',true).limit(2).count().get(),schools.where('academicWriteFrozen','==',true).limit(1).count().get()]);
  const data=school.data();
  if(!school.exists||data.id!==schoolId||data.active!==true)throw Error('Target school unavailable or inactive');
  if((await getRules(release)).rulesetName!==active)throw Error('Rules changed during inspection');
  const report={project,activeRuleset:active,baselineBlob:baseline,candidateBlob,baselineSourceVerified:true,activeCandidateVerified:true,rollbackSourceAvailable:true,...readinessState(data,{assignedEnabledCount:assigned.data().count,frozenSchoolCount:frozen.data().count})};
  console.log('V47 REVIEWED SAVE READINESS: '+JSON.stringify(report));
  if(!report.readyForActivation&&!report.alreadyEnabled)throw Error('Exact-school activation preconditions need review; no changes made');
  console.log('PASS read-only active candidate and rollback source inspection; quota evidence and exact owner approval still required; no changes made.');
 }finally{await deleteApp(app)}
}
