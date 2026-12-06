// Native V47 demo tenant rehearsal. This module is intentionally emulator-only.
// No production credentials, live Firestore access, or reset of a real school.
export const DEMO=Object.freeze({project:'demo-smss-v47-browser',schoolId:'999999999',uid:'smss-public-demo-admin',email:'demo@smssportal.com',password:'SMSSDemo@2083',periodMs:86400000});
function assertEmulator(db){
 if(process.env.GCLOUD_PROJECT!==DEMO.project||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||db.projectId!==DEMO.project)throw Error('Refuse reset outside exact local demo emulator');
}
export async function initializeNativeDemo({db,auth,now=Date.now()}){
 assertEmulator(db);if(auth.app.options.projectId!==DEMO.project)throw Error('Wrong Auth project');
 const root=db.doc('schools/'+DEMO.schoolId),control=db.doc('native_demo_control/'+DEMO.schoolId);
 if((await root.get()).exists||(await control.get()).exists)throw Error('Demo already exists; do not overwrite');
 await auth.createUser({uid:DEMO.uid,email:DEMO.email,password:DEMO.password,displayName:'SMSS Demo Admin'});
 await root.set({id:DEMO.schoolId,iemisCode:DEMO.schoolId,name:'SMSS Demo School',active:false});
 await control.set({scope:'native-v47-synthetic-emulator',schoolId:DEMO.schoolId,uid:DEMO.uid,nextResetAt:now,resetting:false});
 await resetNativeDemo({db,now});
}
export async function resetNativeDemo({db,now=Date.now()}){
 assertEmulator(db);if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid clock');
 const root=db.doc('schools/'+DEMO.schoolId),control=db.doc('native_demo_control/'+DEMO.schoolId);
 const claimed=await db.runTransaction(async tx=>{
  const [s,c]=await Promise.all([tx.get(root),tx.get(control)]),d=c.data();
  if(!s.exists||s.data().id!==DEMO.schoolId||s.data().iemisCode!==DEMO.schoolId||d?.scope!=='native-v47-synthetic-emulator'||d.schoolId!==DEMO.schoolId||d.uid!==DEMO.uid)throw Error('Missing exact demo ownership marker; no deletion');
  if(d.resetting)throw Error('Reset already running or needs operator recovery');
  if(now<d.nextResetAt)return false;
  tx.update(root,{active:false});tx.update(control,{resetting:true});return true;
 });
 if(!claimed)return false;
 // School is disabled before clearing any descendants. Production use is blocked
 // until a separate dedicated backend and automated scheduler are verified.
 for(const collection of await root.listCollections())await db.recursiveDelete(collection);
 const batch=db.batch();
 batch.set(root.collection('members').doc(DEMO.uid),{uid:DEMO.uid,schoolId:DEMO.schoolId,role:'school_admin',active:true});
 for(const grade of ['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))]){
  for(let n=1;n<=3;n++)batch.set(root.collection('students').doc('demo-'+grade+'-'+n),{schoolId:DEMO.schoolId,class:grade,active:true,nameEnglish:'Demo Class '+grade+' Student '+n,roll:String(n)});
  batch.set(root.collection('subjects').doc('demo-math-'+grade),{schoolId:DEMO.schoolId,class:grade,name:'Mathematics',creditHour:4,active:true});
 }
 batch.set(root,{id:DEMO.schoolId,iemisCode:DEMO.schoolId,name:'SMSS Demo School',active:true});
 batch.update(control,{resetting:false,nextResetAt:now+DEMO.periodMs,lastResetAt:now});
 await batch.commit();return true;
}
