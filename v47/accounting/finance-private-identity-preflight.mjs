// Private production identity preflight only: no posting, no HTTP endpoint.
// Called from an authorized private machine, never from public CI or Hosting.
import {financeStoragePaths} from './finance-storage-plan.mjs';
const PROJECT='smss-exam-portal-v47';
const deny=()=>{throw Error('Private finance identity preflight refused');};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const token=x=>typeof x==='string'&&x.length<=16384&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
export function validPrivateFinanceProvider(firebase){
 const provider=firebase?.sign_in_provider;
 return typeof provider==='string'&&provider.length>0&&provider===provider.trim()&&provider!=='anonymous'&&firebase.tenant===undefined;
}
export function requirePrivateIdentityEnvironment(env){
 if(env.V47_FIREBASE_PROJECT_ID!==PROJECT||env.GITHUB_ACTIONS||env.CI||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST||env.FIREBASE_EMULATOR_HUB)deny();
 for(const k of ['GCLOUD_PROJECT','GOOGLE_CLOUD_PROJECT','GCP_PROJECT'])if(env[k]&&env[k]!==PROJECT)deny();
}
export async function inspectPrivateFinanceIdentities({auth,db,input,env}){
 requirePrivateIdentityEnvironment(env);
 if(auth?.app?.options?.projectId!==PROJECT||db?.projectId!==PROJECT||!exact(input,['schoolId','fiscalYear','makerToken','approverToken'])||typeof input.schoolId!=='string'||!/^\d{9}$/.test(input.schoolId)||input.fiscalYear!=='2083/84'||!token(input.makerToken)||!token(input.approverToken)||input.makerToken===input.approverToken)deny();
 const {schoolId,fiscalYear}=input,p=financeStoragePaths(schoolId,fiscalYear);
 const [maker,approver]=await Promise.all([auth.verifyIdToken(input.makerToken,true),auth.verifyIdToken(input.approverToken,true)]);
 const valid=u=>id(u?.uid)&&u.aud===PROJECT&&u.iss==='https://securetoken.google.com/'+PROJECT&&u.sub===u.uid&&validPrivateFinanceProvider(u.firebase);
 if(!valid(maker)||!valid(approver)||maker.uid===approver.uid)deny();
 return db.runTransaction(async tx=>{
  const [s,m,a,y]=await tx.getAll(...[p.school,p.grants+'/'+maker.uid,p.grants+'/'+approver.uid,p.year].map(path=>db.doc(path)));
  const school=s.data(),mg=m.data(),ag=a.data(),year=y.data();
  const grant=(g,u,role)=>exact(g,['schoolId','uid','role','active'])&&g.schoolId===schoolId&&g.uid===u.uid&&g.role===role&&g.active===true;
  if(school?.id!==schoolId||school.active!==true||!grant(mg,maker,'accountant')||!grant(ag,approver,'approver'))deny();
  const yearPresent=y.exists===true;
  if(yearPresent&&(year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear))deny();
  // No identifiers, tokens, amounts, school data or grant details in output.
  // An existing sandbox year is not a production ledger.
  return {format:'smss-private-finance-identity-preflight-v1',projectId:PROJECT,distinctVerifiedIdentities:true,activeSchoolVerified:true,activeFinanceGrantsVerified:true,yearPresent,yearOpen:yearPresent&&year.status==='open',productionLedgerVerified:false,postingAuthorized:false,executionAllowed:false};
 },{readOnly:true});
}
