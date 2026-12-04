// Trusted emulator rehearsal only. Not a browser API or production authorization.
import {transitionChartDraft} from './finance-common-chart-draft.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const project='demo-smss-v47-accounting';
const fail=()=>{throw Error('परीक्षण सेटअप सुरक्षित भएन।');};
// Firestore forbids arrays directly nested in arrays; store rows as maps.
function storedDraft(d){
 const {mappingRows,budgetRows,...refs}=d.source;
 return {...d,source:{...refs,mappingRows:mappingRows.map(cells=>({cells})),budgetRows:budgetRows.map(cells=>({cells}))}};
}
function loadedDraft(d){
 const {mappingRows,budgetRows,...refs}=d.source??{};
 const rows=x=>{if(!Array.isArray(x)||x.some(r=>!r||Object.keys(r).join(',')!=='cells'||!Array.isArray(r.cells)))fail();return x.map(r=>r.cells);};
 return {...d,source:{...refs,mappingRows:rows(mappingRows),budgetRows:rows(budgetRows)}};
}
export async function transactSyntheticChartDraft({db,api,schoolId,fiscalYear,actorUid,command}){
 if(process.env.GCLOUD_PROJECT!==project||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||db?.app?.options?.projectId!==project||db?._databaseId?.projectId!==project)fail();
 if(fiscalYear!=='2083/84'||typeof actorUid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(actorUid)||!command||!['save','review','return'].includes(command.action))fail();
 const p=financeStoragePaths(schoolId,fiscalYear),ref=x=>api.doc(db,x);
 const yearRef=ref(p.year+'/chart_demo/year'),draftRef=ref(p.year+'/chart_demo/draft');
 const cmd=JSON.parse(JSON.stringify(command));
 return api.runTransaction(db,async tx=>{
  const [schoolSnap,grantSnap,yearSnap,draftSnap]=await Promise.all([tx.get(ref(p.school)),tx.get(ref(p.grants+'/'+actorUid)),tx.get(yearRef),tx.get(draftRef)]);
  if(!schoolSnap.exists()||!grantSnap.exists()||!yearSnap.exists())fail();
  const envelope=yearSnap.data(),grant=grantSnap.data(),school=schoolSnap.data();
  if(envelope.syntheticOnly!==true||envelope.year?.schoolId!==schoolId||envelope.year?.fiscalYear!==fiscalYear||Object.keys(grant).sort().join(',')!=='active,role,schoolId,uid')fail();
  const old=draftSnap.exists()?loadedDraft(draftSnap.data()):null;
  const next=transitionChartDraft({year:envelope.year,school,grant,actorUid,old,expectedRevision:cmd.expectedRevision,action:cmd.action,source:cmd.source??null,reason:cmd.reason??''});
  const auditRef=ref(p.year+'/chart_demo_audit/r'+next.revision);
  if((await tx.get(auditRef)).exists())fail();
  const before=old?storedDraft(old):null,after=storedDraft(next);
  tx.set(draftRef,after);
  tx.set(auditRef,{schoolId,fiscalYear,actorUid,role:grant.role,action:cmd.action,previousRevision:old?.revision??0,revision:next.revision,previousStatus:old?.status??null,status:next.status,previousDraft:before,nextDraft:after,ordinaryRevision:next.ordinaryRevision,reason:next.reason,createdAt:api.serverTimestamp(),syntheticOnly:true,postingAuthorized:false});
  return next;
 });
}
