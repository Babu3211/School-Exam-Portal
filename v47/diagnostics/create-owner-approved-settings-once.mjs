// Owner-approved one-time operation, not ordinary push CI, migration or publication.
// No credentials or pupil data in output.
import {createRequire} from 'node:module';
import {createReviewedFirstTermSettings} from '../server-reviewed-first-term-settings-create.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
const digest='7b2e9b62362f5acd17a2beab382b0f2807fc541921a014331c1f37b471576619';
// One authorized push only, bound to the previously tested parent and exact workflow.
import {readFileSync} from 'node:fs';
const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH??'', 'utf8'));
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||event.before!=='102051242e8652f24184c4829fac15519ff8755b'||event.after!==process.env.GITHUB_SHA||event.created!==false||event.deleted!==false||event.forced!==false||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-owner-approved-settings-once.yml@refs/heads/smss-v47-multischool-work'||process.env.V47_SETTINGS_APPROVAL!=='CREATE REVIEWED FIRST TERM SETTINGS ONLY 300160003'||process.env.V47_SETTINGS_DIGEST!==digest||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact owner-approved one-time V47 Settings execution required');
const raw=process.env.V47_TARGET_SETTINGS_CREDENTIAL;delete process.env.V47_TARGET_SETTINGS_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-reviewed-settings-only');
try{
 const result=await createReviewedFirstTermSettings({firestore:getFirestore(app),projectId,schoolId,expectedDigest:digest,expectedScopes:[{classId:'6',subject:'Computer Science'},{classId:'7',subject:'Computer Science'}],approval:'CREATE REVIEWED FIRST TERM SETTINGS ONLY'});
 console.log('V47 SETTINGS ONLY: '+JSON.stringify(result));
 console.log('CREATE ONLY; NO MARKS, DRAFTS, RULES, AUTH OR PUBLICATION WRITES; V46 SOURCE PARITY NOT CERTIFIED');
}catch(e){console.error('Settings operation stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
