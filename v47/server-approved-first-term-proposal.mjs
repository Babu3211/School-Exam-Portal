// Explicit owner-approved first-term settings metadata only. Separate from
// the historical-mark-evidence writer. No marks or student inventory reads.
import {buildFirstTermSettingsProposal,firstTermSettingsReviewSheet} from './diagnostics/first-term-settings-proposal.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
const approvalText='CREATE EXACT REVIEWED 68 FIRST TERM SETTINGS ONLY';
const settingsFields=['schoolId','id','classId','subjectId','examId','active','components','classGroup','className','subject','totalFullMarks','term','examName'];
const scopeRows=rows=>rows.map(r=>[r.classId,r.subject,r.status]);
const sortRows=rows=>rows.map(r=>JSON.stringify(r)).sort();
export async function createApprovedFirstTermProposal({firestore,projectId,schoolId,expectedDigest,expectedRows,approval}){
 const local=projectId==='smss-v47-marks-local-ci';
 if(!['smss-v47-marks-local-ci','smss-exam-portal-v47'].includes(projectId)||firestore?.projectId!==projectId||!/^\d{5,20}$/.test(schoolId)||approval!==approvalText||!/^[a-f0-9]{64}$/.test(expectedDigest))throw Error('Exact approved scope required');
 if(local?!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST):Boolean(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)||schoolId!=='300160003'||expectedDigest!=='4e2ba6ca27e35c178be150c6e1935738d452d62ce9d76b388be64520f56ac765')throw Error('Wrong execution environment');
 if(!Array.isArray(expectedRows)||expectedRows.length!==74||expectedRows.some(r=>!Array.isArray(r)||r.length!==3||!/^([1-9]|10)$/.test(r[0])||typeof r[1]!=='string'||!r[1].trim()||!['review_candidate','existing_protected','manual_review_required'].includes(r[2]))||new Set(expectedRows.map(r=>JSON.stringify(r.slice(0,2)))).size!==74||expectedRows.filter(r=>r[2]==='review_candidate').length!==68||expectedRows.filter(r=>r[2]==='existing_protected').length!==2||expectedRows.filter(r=>r[2]==='manual_review_required').length!==4)throw Error('Exact 74 reviewed subject scopes required');
 const root=firestore.doc('schools/'+schoolId);
 const read=async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Active ready school required');
  const list=async(name,cap,fields)=>{
   const snap=await tx.get(root.collection(name).limit(cap+1).select(...fields));
   if(snap.size>cap)throw Error('Inventory cap');
   return snap.docs.map(d=>({id:d.id,fields:d.data()}));
  };
  const [subjects,settings]=await Promise.all([list('subjects',1000,['schoolId','class','name','active']),list('mark_settings',4000,settingsFields)]);
  return {schoolId,subjects,settings};
 };
 const result=await firestore.runTransaction(async tx=>{
  const inventory=await read(tx);
  const plan=buildFirstTermSettingsProposal(inventory);
  const sheet=firstTermSettingsReviewSheet(inventory);
  if(plan.summary.digest!==expectedDigest||plan.proposed.length!==68||JSON.stringify(sortRows(scopeRows(sheet.rows)))!==JSON.stringify(sortRows(expectedRows)))throw Error('Reviewed plan changed; no Settings created');
  const createOnly=plan.proposed.map(x=>x.settings);
  if(new Set(createOnly.map(x=>x.id)).size!==68||createOnly.some(s=>s.schoolId!==schoolId||s.examId!=='1st'||s.active!==true||inventory.settings.some(r=>r.id===s.id)))throw Error('Invalid create-only targets');
  for(const s of createOnly)tx.create(root.collection('mark_settings').doc(s.id),s);
  return {createOnly,original:inventory.settings};
 });
 // Independent read-only postflight. If it fails after commit, inspect the
 // actual state; never blindly repeat a write with an uncertain outcome.
 await firestore.runTransaction(async tx=>{
  const inventory=await read(tx),byId=new Map(inventory.settings.map(r=>[r.id,r.fields]));
  if(result.createOnly.some(s=>!sameMarkJson(byId.get(s.id),s))||result.original.some(r=>!sameMarkJson(byId.get(r.id),r.fields)))throw Error('Postflight Settings mismatch; inspect before any retry');
  const actual=scopeRows(firstTermSettingsReviewSheet(inventory).rows);
  const expected=expectedRows.map(r=>[r[0],r[1],r[2]==='review_candidate'?'existing_protected':r[2]]);
  if(JSON.stringify(sortRows(actual))!==JSON.stringify(sortRows(expected)))throw Error('Postflight subject scope changed; inspect before any retry');
 },{readOnly:true});
 return {schoolId,term:'1st',createdCount:68,protectedBefore:2,protectedAfter:70,unresolved:4,verified:true,digest:expectedDigest,sourceV46Compared:false,publicationAuthorized:false,productionApproved:false};
}
