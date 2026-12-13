import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const project='smss-exam-portal-v47',schoolId='300160003',root='schools/'+schoolId;
const known=new Set(['members','dashboard_activity','students','staff','subjects','exams','classes','school_settings','teacher_assignments','subject_assignments','class_roster_manifests','class_mark_drafts','marks','component_marks','attendance','cdc_observations','cdc_serofero_indicators','certificates','primary_local_curricula','school_public_branding','school_gallery','user_roles','audit_logs','public_result_exams','public_result_lookup','public_results','mark_settings','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views','teacher_mark_drafts','class_mark_draft_reviews','subject_attendance','teacher_assessment_drafts','admin_assessment_drafts','marks_staging']);
// Metadata only: identify exact target, top-level collections, bounded count
// estimates and unknown schemas before authorizing a costly full traversal.
// Counts cannot establish a complete nested inventory or a write permit.
export async function inspectSchool(school){
 if(school?.path!==root)throw Error('Exact school scope required');
 const snap=await school.get();if(!snap.exists||snap.data()?.id!==schoolId||snap.data()?.active!==true)throw Error('Active school required');
 const q=await school.collection('subjects').where('class','==','3').select('schoolId','class','name','active').limit(51).get();
 if(q.size>50||q.docs.some(d=>d.data().schoolId!==schoolId||d.data().class!=='3'))throw Error('Unexpected catalogue');
 const found=q.docs.filter(d=>String(d.data().name??'').normalize('NFC').trim().toLowerCase()==='science'&&d.data().active===true);
 if(found.length!==1||q.docs.filter(d=>String(d.data().name??'').normalize('NFC').trim().toLowerCase()==='science').length!==1)throw Error('Exact unique Science target required');
 const cols=await school.listCollections();
 if(cols.length>80||cols.some(c=>c.path!==root+'/'+c.id))throw Error('Unexpected collection metadata');
 const summaries=[];let directDocuments=0,unknown=0,finance=0,unavailable=0;
 for(const c of cols){
  if(c.id.startsWith('accounting_')){finance++;continue}
  if(!known.has(c.id)){unknown++;continue}
  try{
   const count=(await c.count().get()).data().count;
   if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(directDocuments+count))throw Error('Invalid count');
   summaries.push({collection:c.id,count});directDocuments+=count;
  }catch{unavailable++;summaries.push({collection:c.id,status:'UNAVAILABLE'})}
 }
 return {schoolId,classId:'3',target:'Science',targetVerified:true,collections:cols.length,directDocuments,unknownCollections:unknown,financeCollections:finance,unavailableCounts:unavailable,summaries,fullInventoryVerified:false,writeAuthorized:false,quotaVerified:false};
}
async function selfTest(){
 const doc={data:()=>({schoolId,class:'3',name:'Science',active:true})};
 const c={id:'marks',path:root+'/marks',count:()=>({get:async()=>({data:()=>({count:10})})})};
 const school={path:root,get:async()=>({exists:true,data:()=>({id:schoolId,active:true})}),collection:()=>({where:()=>({select:()=>({limit:()=>({get:async()=>({size:1,docs:[doc]})})})})}),listCollections:async()=>[c,{id:'accounting_private',path:root+'/accounting_private'},{id:'unknown',path:root+'/unknown'}]};
 const r=await inspectSchool(school);assert.equal(r.directDocuments,10);assert.equal(r.financeCollections,1);assert.equal(r.unknownCollections,1);assert.equal(r.writeAuthorized,false);assert.equal(r.fullInventoryVerified,false);
 await assert.rejects(inspectSchool({...school,path:'schools/other'}));
 console.log('PASS read-only school metadata, counts, unknown and finance blockers');
}
async function main(){
 if(process.argv[2]==='--self-test')return selfTest();
 const repo='Babu3211/School-Exam-Portal',ref='refs/heads/smss-v47-multischool-work';
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!==ref||process.env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-science-operator-inventory.yml@'+ref||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 read-only workflow required');
 const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const app=initializeApp({projectId:project,credential:cert(key)},'science-inventory-metadata');
 try{console.log('V47 SCIENCE OPERATOR INVENTORY: '+JSON.stringify(await inspectSchool(getFirestore(app).doc(root))));}
 finally{await deleteApp(app)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main().catch(e=>{console.error('Inventory preflight blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40));process.exitCode=1});
