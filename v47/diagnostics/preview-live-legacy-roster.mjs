// Dedicated live read-only transaction; no write or activation entrypoint.
import {createRequire} from 'node:module';
import {previewLegacyRosterPlan} from '../named-roster-bootstrap.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Dedicated real V47 branch required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-legacy-roster-plan');
try{
 const plan=await previewLegacyRosterPlan({firestore:getFirestore(app),schoolId});
 console.log('V47 EXACT ROSTER PLAN (aggregate only): '+JSON.stringify(plan));
 console.log('READ ONLY TRANSACTION; ZERO WRITES; NO PRIVATE STUDENT IDENTITIES OR NAMES; NO LIVE ACTIVATION AUTHORIZATION');
}finally{await deleteApp(app)}
