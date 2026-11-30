// Exact one-time owner-approved V47 metadata operation. Never re-run.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createApprovedFirstTermProposal} from '../server-approved-first-term-proposal.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
const digest='4e2ba6ca27e35c178be150c6e1935738d452d62ce9d76b388be64520f56ac765';
const expectedRows=[
 [
  "1",
  "Computer Science",
  "review_candidate"
 ],
 [
  "1",
  "English",
  "review_candidate"
 ],
 [
  "1",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "1",
  "Hamro serofero",
  "review_candidate"
 ],
 [
  "1",
  "Mathematics",
  "review_candidate"
 ],
 [
  "1",
  "Nepali",
  "review_candidate"
 ],
 [
  "2",
  "Computer Science",
  "review_candidate"
 ],
 [
  "2",
  "English",
  "review_candidate"
 ],
 [
  "2",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "2",
  "Hamro Serofero",
  "manual_review_required"
 ],
 [
  "2",
  "Mathematics",
  "review_candidate"
 ],
 [
  "2",
  "Nepali",
  "review_candidate"
 ],
 [
  "3",
  "Computer Science",
  "review_candidate"
 ],
 [
  "3",
  "English",
  "review_candidate"
 ],
 [
  "3",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "3",
  "Hamro Serofero",
  "review_candidate"
 ],
 [
  "3",
  "Mathematics",
  "review_candidate"
 ],
 [
  "3",
  "Nepali",
  "review_candidate"
 ],
 [
  "3",
  "Science",
  "manual_review_required"
 ],
 [
  "4",
  "Computer Science",
  "review_candidate"
 ],
 [
  "4",
  "English",
  "review_candidate"
 ],
 [
  "4",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "4",
  "Hamro Serofero",
  "review_candidate"
 ],
 [
  "4",
  "Health, Physical and Creative Arts",
  "manual_review_required"
 ],
 [
  "4",
  "Mathematics",
  "review_candidate"
 ],
 [
  "4",
  "Nepali",
  "review_candidate"
 ],
 [
  "4",
  "अनिवार्य विज्ञान तथा प्रविधि",
  "manual_review_required"
 ],
 [
  "5",
  "Computer Science",
  "review_candidate"
 ],
 [
  "5",
  "English",
  "review_candidate"
 ],
 [
  "5",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "5",
  "Hamro Serofero",
  "review_candidate"
 ],
 [
  "5",
  "Health & Physical",
  "review_candidate"
 ],
 [
  "5",
  "Mathematics",
  "review_candidate"
 ],
 [
  "5",
  "Nepali",
  "review_candidate"
 ],
 [
  "6",
  "Computer Science",
  "existing_protected"
 ],
 [
  "6",
  "English",
  "review_candidate"
 ],
 [
  "6",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "6",
  "Health, Physical and Creative Arts",
  "review_candidate"
 ],
 [
  "6",
  "Mathematics",
  "review_candidate"
 ],
 [
  "6",
  "Nepali",
  "review_candidate"
 ],
 [
  "6",
  "Science and Technology",
  "review_candidate"
 ],
 [
  "6",
  "Social Studies and Human Values Education",
  "review_candidate"
 ],
 [
  "7",
  "Computer Science",
  "existing_protected"
 ],
 [
  "7",
  "English",
  "review_candidate"
 ],
 [
  "7",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "7",
  "Health, Physical and Creative Arts",
  "review_candidate"
 ],
 [
  "7",
  "Mathematics",
  "review_candidate"
 ],
 [
  "7",
  "Nepali",
  "review_candidate"
 ],
 [
  "7",
  "Science and Technology",
  "review_candidate"
 ],
 [
  "7",
  "Social Studies and Human Values Education",
  "review_candidate"
 ],
 [
  "8",
  "Computer Science",
  "review_candidate"
 ],
 [
  "8",
  "English",
  "review_candidate"
 ],
 [
  "8",
  "Hamro Dhunibeshi",
  "review_candidate"
 ],
 [
  "8",
  "Health, Physical and Creative Arts",
  "review_candidate"
 ],
 [
  "8",
  "Mathematics",
  "review_candidate"
 ],
 [
  "8",
  "Nepali",
  "review_candidate"
 ],
 [
  "8",
  "Science and Technology",
  "review_candidate"
 ],
 [
  "8",
  "Social Studies and Human Values Education",
  "review_candidate"
 ],
 [
  "9",
  "अनिवार्य अंग्रेजी",
  "review_candidate"
 ],
 [
  "9",
  "अनिवार्य गणित",
  "review_candidate"
 ],
 [
  "9",
  "अनिवार्य नेपाली",
  "review_candidate"
 ],
 [
  "9",
  "अनिवार्य विज्ञान तथा प्रविधि",
  "review_candidate"
 ],
 [
  "9",
  "अनिवार्य सामाजिक अध्ययन",
  "review_candidate"
 ],
 [
  "9",
  "ऐच्छिक द्वितीय: कम्प्युटर विज्ञान",
  "review_candidate"
 ],
 [
  "9",
  "ऐच्छिक प्रथम: अतिरिक्त गणित",
  "review_candidate"
 ],
 [
  "9",
  "ऐच्छिक प्रथम: वातावरण विज्ञान",
  "review_candidate"
 ],
 [
  "10",
  "अनिवार्य अंग्रेजी",
  "review_candidate"
 ],
 [
  "10",
  "अनिवार्य गणित",
  "review_candidate"
 ],
 [
  "10",
  "अनिवार्य नेपाली",
  "review_candidate"
 ],
 [
  "10",
  "अनिवार्य विज्ञान तथा प्रविधि",
  "review_candidate"
 ],
 [
  "10",
  "अनिवार्य सामाजिक अध्ययन",
  "review_candidate"
 ],
 [
  "10",
  "ऐच्छिक द्वितीय: कम्प्युटर विज्ञान",
  "review_candidate"
 ],
 [
  "10",
  "ऐच्छिक प्रथम: अतिरिक्त गणित",
  "review_candidate"
 ],
 [
  "10",
  "ऐच्छिक प्रथम: वातावरण विज्ञान",
  "review_candidate"
 ]
];
const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH??'','utf8'));
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||event.before!=='7729d87bc681994422c8cfd3c83aafed251f2a02'||event.after!==process.env.GITHUB_SHA||event.created!==false||event.deleted!==false||event.forced!==false||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-owner-approved-68-settings-once.yml@refs/heads/smss-v47-multischool-work'||process.env.V47_SETTINGS_APPROVAL!=='CREATE EXACT REVIEWED 68 FIRST TERM SETTINGS ONLY'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact owner-approved one-time scope required');
const raw=process.env.V47_TARGET_SETTINGS_CREDENTIAL;delete process.env.V47_TARGET_SETTINGS_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'owner-approved-68-settings');
try{
 const result=await createApprovedFirstTermProposal({firestore:getFirestore(app),projectId,schoolId,expectedDigest:digest,expectedRows,approval:'CREATE EXACT REVIEWED 68 FIRST TERM SETTINGS ONLY'});
 console.log('V47 SETTINGS ONLY: '+JSON.stringify(result));
 console.log('CREATE ONLY; NO MARKS, STUDENTS, RULES, AUTH, V46 OR PUBLICATION WRITES');
}catch(e){console.error('Settings operation stopped; inspect before any retry: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
