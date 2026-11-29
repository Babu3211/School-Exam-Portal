// Operator-only, exact reviewed single-school roster activation.
// No source/marks/student/role writes, no IAM or Rules changes.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {commitReviewedLegacyRoster} from '../named-roster-bootstrap.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
const reviewedPlan='6670f46ab2344bca9f3c0506b1aeb377c86f1beae39e311906f5707a4998d43a',reviewedRules='089874e0e441a5555de2d1142e7a180841faf6d7';
// Single explicit owner-approved push; manual workflow remains separate.
const manual=process.env.GITHUB_EVENT_NAME==='workflow_dispatch'&&process.env.GITHUB_WORKFLOW_REF==='Babu3211/School-Exam-Portal/.github/workflows/v47-reviewed-roster-activation.yml@refs/heads/smss-v47-multischool-work';
function approvedOnce(){
 if(process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-owner-approved-roster-once.yml@refs/heads/smss-v47-multischool-work')return false;
 const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 return event.ref==='refs/heads/smss-v47-multischool-work'&&event.before==='cd32d39b833741b876594d32e8eee3baa552f034'&&event.after===process.env.GITHUB_SHA&&event.created===false&&event.deleted===false&&event.forced===false;
}
if(process.env.GITHUB_ACTIONS!=='true'||(!manual&&!approvedOnce())||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.V47_ROSTER_APPROVAL!=='ACTIVATE REVIEWED V47 ROSTER 300160003'||process.env.V47_ROSTER_CONFIRMATION!==reviewedPlan)throw Error('Separate explicit approval for exact V47 roster required');
const raw=process.env.V47_TARGET_ROSTER_CREDENTIAL;delete process.env.V47_TARGET_ROSTER_CREDENTIAL;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const credential=cert(key),app=initializeApp({projectId,credential},'v47-reviewed-roster-activation');
const gitBlob=value=>{const b=Buffer.from(value,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
async function getRules(path){
 const {access_token}=await credential.getAccessToken();
 const response=await fetch('https://firebaserules.googleapis.com/v1/'+path,{headers:{Authorization:'Bearer '+access_token},redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('Rules API verification failed');
 return response.json();
}
try{
 if(gitBlob(readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'))!==reviewedRules)throw Error('Local Rules mismatch');
 const release=await getRules('projects/'+projectId+'/releases/cloud.firestore');
 if(!/^projects\/smss-exam-portal-v47\/rulesets\/[A-Za-z0-9_-]+$/.test(release.rulesetName??''))throw Error('Wrong Rules project');
 const rules=await getRules(release.rulesetName),files=rules.source?.files??[];
 if(files.length!==1||typeof files[0].content!=='string'||gitBlob(files[0].content)!==reviewedRules)throw Error('Live Rules mismatch');
 console.log('Exact reviewed V47 live Rules verified');
 const db=getFirestore(app);
 if(db.projectId!==projectId)throw Error('Wrong Firestore project');
 const result=await commitReviewedLegacyRoster({firestore:db,schoolId,confirmation:reviewedPlan,expectedStudents:192});
 console.log('REVIEWED V47 ROSTER VERIFIED (aggregate only): '+JSON.stringify(result));
 console.log('ONLY 15 ROSTER CREATES AND REGISTRY MODE UPDATE; NO STUDENT, MARK, AUTH, V46, RULES OR BILLING CHANGES');
}catch(e){
 // Never print SDK error details containing student document identities.
 console.error('V47 roster operation stopped or requires inspection; no automatic retry or rollback. Code: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));
 process.exitCode=1;
}finally{await deleteApp(app)}
