// Exact target-only live inspection; never stage or publish.
import {createRequire} from 'node:module';
import {prepareOperatorPublicationPackets} from '../server-operator-publication-packets.mjs';
import {buildGithubPublicationApprovalRequest} from '../server-github-publication-approval-request.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-operator-publication-packets.yml@refs/heads/smss-v47-multischool-work'||!['push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME)||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 review workflow required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app'),{getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-operator-publication-packets');
try{
 const db=getFirestore(app);if(db.projectId!==projectId)throw Error('Wrong project');
 const result=await prepareOperatorPublicationPackets({firestore:db,schoolId,afterDraftId:process.env.V47_AFTER_DRAFT_ID||null});
 console.log('V47 OPERATOR REVIEW PACKETS (scope and fingerprints only): '+JSON.stringify(result));
 const issuedAt=new Date().toISOString();
 const approvalRequests=result.packets.map(packet=>buildGithubPublicationApprovalRequest({packet,projectId,reviewedCommit:process.env.GITHUB_SHA,issuedAt}));
 console.log('V47 OWNER APPROVAL REQUESTS (UNAPPROVED): '+JSON.stringify(approvalRequests));
 console.log('PENDING PRIVATE REVIEW SCOPES (academic metadata only): '+JSON.stringify(result.pendingReviews));
 console.log('OPERATOR REQUEST SUMMARY: '+JSON.stringify({inspected:result.inspected,ready:result.ready,blocked:result.blocked,more:result.more,nextDraftId:result.nextDraftId,unapprovedRequests:approvalRequests.length,writeAuthorized:false}));
 console.log('READ ONLY; ZERO WRITES; NO PUPIL MARKS OR IDENTITIES; NO PUBLICATION AUTHORITY');
}catch(e){console.error('Operator review stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
