// Owner-approved final opening of the single existing closed draft-control document.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {project,schoolId,controlPath,fieldName,targetRules,targetIndexes,fieldAction} from './prepare-salary-pilot-guards.mjs';
import {assertOpenContext,assertPilotOpening} from './open-salary-pilot-guards.mjs';
assertOpenContext(process.env);
const blob=x=>{const b=Buffer.from(x);return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');};
if(blob(readFileSync(new URL('../firestore.rules',import.meta.url)))!==targetRules||blob(readFileSync(new URL('../firestore.indexes.json',import.meta.url)))!==targetIndexes)throw Error('Exact reviewed source required');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));if(key.type!=='service_account'||key.project_id!==project)throw Error('Wrong project');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
const credential=cert(key),app=initializeApp({projectId:project,credential},'open-reviewed-salary-pilot'),db=getFirestore(app),auth=getAuth(app);
async function get(base,path){const {access_token}=await credential.getAccessToken(),r=await fetch(base+path,{method:'GET',headers:{Authorization:'Bearer '+access_token},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Required preflight GET failed HTTP '+r.status);return r.json();}
async function livePolicy(){
 const root='projects/'+project,base='https://firebaserules.googleapis.com/v1/',r=await get(base,root+'/releases/cloud.firestore');
 if(!new RegExp('^'+root+'/rulesets/[A-Za-z0-9_-]+$').test(r.rulesetName??''))throw Error('Unexpected live release');
 const f=(await get(base,r.rulesetName)).source?.files;
 if(f?.length!==1||typeof f[0].content!=='string'||blob(f[0].content)!==targetRules)throw Error('Live Rules fingerprint mismatch');
 if(fieldAction(await get('https://firestore.googleapis.com/v1/',fieldName))!=='already-exempt')throw Error('Index exemption not ready');
}
const schoolRef=db.doc('schools/'+schoolId),controlRef=db.doc(controlPath);
const rows=s=>s.docs.map(d=>({id:d.id,path:d.ref.path,data:d.data()}));
async function inspect(reader){
 const [school,controls,grants,assignments,drafts,members]=await Promise.all([reader(schoolRef),reader(db.collectionGroup('accounting_salary_full_profile_control').limit(2)),reader(db.collectionGroup('accounting_members').limit(101)),reader(db.collectionGroup('accounting_salary_draft_access').limit(101)),reader(db.collectionGroup('accounting_salary_full_profile_inbox').limit(1)),reader(schoolRef.collection('members').limit(101))]);
 if(grants.size>100||assignments.size>100||members.size>100)throw Error('Bounded scope exceeded');
 const active=grants.docs.filter(d=>d.data()?.active===true).map(d=>d.id);if(active.length>100||new Set(active).size!==active.length||active.some(u=>!/^[A-Za-z0-9_-]{1,128}$/.test(u)))throw Error('Invalid active role metadata');
 const users=active.length?(await auth.getUsers(active.map(uid=>({uid})))).users:[];
 return {school:school.data(),controls:rows(controls),grants:rows(grants),assignments:rows(assignments),drafts:rows(drafts),members:rows(members),authUsers:users.map(u=>({uid:u.uid,disabled:u.disabled}))};
}
try{
 await livePolicy();assertPilotOpening(await inspect(q=>q.get()));
 await livePolicy();
 await db.runTransaction(async tx=>{assertPilotOpening(await inspect(q=>tx.get(q)));tx.update(controlRef,{status:'open'});},{maxAttempts:1});
 const confirmed=(await controlRef.get()).data();
 if(confirmed?.schoolId!==schoolId||confirmed.status!=='open'||confirmed.fiscalYear!=='2083/84'||confirmed.schema!=='browser-full-salary-inbox-v1')throw Error('Opening receipt not confirmed; inspect before retry');
 console.log('Verified one school draft intake OPEN; no actual salary records, grant changes, approvals, posting or payment.');
}finally{await deleteApp(app);}
