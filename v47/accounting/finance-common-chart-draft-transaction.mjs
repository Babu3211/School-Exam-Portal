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
  if(cmd.action!=='return'&&(!Number.isSafeInteger(cmd.expectedOrdinaryRevision)||cmd.expectedOrdinaryRevision!==envelope.year.revision))fail();
  if(cmd.expectedRole!==undefined&&cmd.expectedRole!==grant.role)fail();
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

// Local trusted harness only. Session identity is supplied by the trusted host,
// not by an untrusted browser request. No HTTP endpoint or production access.
export function createSyntheticChartDraftService({db,api,verifiedSession}){
 if(process.env.GCLOUD_PROJECT!==project||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||db?.app?.options?.projectId!==project||db?._databaseId?.projectId!==project||typeof verifiedSession!=='function')fail();
 const fiscalYear='2083/84';
 const session=async schoolId=>{const u=await verifiedSession();if(u?.schoolId!==schoolId||typeof u.uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(u.uid)||!['accountant','approver'].includes(u.role))fail();return u;};
 const same=(a,b)=>a.uid===b.uid&&a.role===b.role&&a.schoolId===b.schoolId;
 async function load(schoolId){
  const u=await session(schoolId),p=financeStoragePaths(schoolId,fiscalYear);
  const result=await api.runTransaction(db,async tx=>{
   const [s,g,y,d]=await Promise.all([p.school,p.grants+'/'+u.uid,p.year+'/chart_demo/year',p.year+'/chart_demo/draft'].map(path=>tx.get(api.doc(db,path))));
   if(!s.exists()||!g.exists()||!y.exists())fail();
   const school=s.data(),grant=g.data(),envelope=y.data();
   if(school.id!==schoolId||school.active!==true||Object.keys(grant).sort().join(',')!=='active,role,schoolId,uid'||grant.schoolId!==schoolId||grant.uid!==u.uid||grant.role!==u.role||grant.active!==true||envelope.syntheticOnly!==true||envelope.year?.schoolId!==schoolId||envelope.year?.fiscalYear!==fiscalYear)fail();
   const draft=d.exists()?loadedDraft(d.data()):null;
   if(draft&&(draft.schoolId!==schoolId||draft.fiscalYear!==fiscalYear||draft.syntheticOnly!==true||draft.executionAllowed!==false||draft.approvalVerified!==false||u.role==='accountant'&&draft.makerUid!==u.uid))fail();
   return {draft,year:envelope.year};
  });
  if(!same(u,await session(schoolId)))fail();return result;
 }
 return Object.freeze({
  async read(schoolId){return (await load(schoolId)).draft;},
  async loadSnapshot(schoolId){return {syntheticOnly:true,year:(await load(schoolId)).year};},
  async execute(schoolId,command){
   const u=await session(schoolId);
   if(!command||Object.keys(command).some(k=>!['action','expectedRevision','expectedOrdinaryRevision','source','reason'].includes(k)))fail();
   const next=await transactSyntheticChartDraft({db,api,schoolId,fiscalYear,actorUid:u.uid,command:{...command,expectedRole:u.role}});
   if(!same(u,await session(schoolId)))fail();return next;
  }
 });
}
