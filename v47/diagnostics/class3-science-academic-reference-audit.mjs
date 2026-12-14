// Service-account diagnostic ONLY. Not a School Admin login or a write path.
// Never log document contents, IDs, names, marks, or unsanitized exceptions.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {buildSubjectCascadeMutations} from '../../src/v47/subject-member-cascade-mutations.mjs';
const schoolId='300160003',root='schools/'+schoolId,project='smss-exam-portal-v47';
const flat=new Set(['members','dashboard_activity','students','staff','subjects','exams','classes','school_settings','teacher_assignments','subject_assignments','class_roster_manifests','class_mark_drafts','marks','component_marks','attendance','cdc_observations','cdc_serofero_indicators','certificates','primary_local_curricula','school_public_branding','school_gallery','user_roles','audit_logs','public_result_exams','public_result_lookup','public_results','mark_settings','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views']);
const nested=new Map([['teacher_mark_drafts',['class_drafts']],['class_mark_draft_reviews',['revisions']],['subject_attendance',['subjects','days','students']],['teacher_assessment_drafts',['classes','subjects','students','themes']],['admin_assessment_drafts',['classes','subjects','students','themes']],['marks_staging',['batches']]]);
const normalize=x=>typeof x==='string'?x.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const names=new Set(['science','environment science']);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const plain=x=>x!==null&&typeof x==='object'&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
function legacyReferences(value,cls,depth=0){
 if(depth>40)throw Error('Legacy reference depth exceeded');
 if(Array.isArray(value))return value.some(v=>legacyReferences(v,cls,depth+1));
 if(!plain(value))return false;
 const local=String(value.classId??value.class??value.grade??cls??'');
 for(const [key,v] of Object.entries(value)){
  if(['subject','subjectName','subjectTitle','subjectEnglish','optionalSubject1','optionalSubject2'].includes(key)&&names.has(normalize(v))&&(local===''||local==='3'))return true;
  if(legacyReferences(v,local,depth+1))return true;
 }
 return false;
}
export async function inspectAcademicReferences({school,db,maxDocuments=2400,maxMetadata=5500}){
 if(school?.path!==root||typeof db?.getAll!=='function'||!Number.isInteger(maxDocuments)||maxDocuments<1||maxDocuments>2400||!Number.isInteger(maxMetadata)||maxMetadata<1||maxMetadata>5500)throw Error('Exact bounded school scope required');
 const first=await school.get();
 if(!first.exists||first.data()?.id!==schoolId||first.data()?.active!==true)throw Error('Active school required');
 const q=await school.collection('subjects').where('class','==','3').select('schoolId','class','name','active').limit(51).get();
 if(q.size>50||q.docs.some(d=>d.data().schoolId!==schoolId||d.data().class!=='3'))throw Error('Unexpected catalogue');
 const targets=q.docs.filter(d=>normalize(d.data().name)==='science');
 if(targets.length!==1||targets[0].data().active!==true||!id(targets[0].id))throw Error('Exact Science required');
 const target=targets[0].id,records=[],visited=new Set(),collections=new Set();
 let documentVisits=0,metadata=0,unknown=0,finance=0,unverified=0,legacy=0,missingParents=0;
 const spend=()=>{if(++metadata>maxMetadata)throw Error('Metadata budget exceeded')};
 const levels=(parent,c)=>{
  if(parent===root)return flat.has(c)||nested.has(c);
  const p=parent.slice(root.length+1).split('/');return nested.get(p[0])?.[p.length/2-1]===c;
 };
 const pool=async(items,fn)=>{
  // Bounded concurrency; never start another batch after a failed batch.
  for(let i=0;i<items.length;i+=8)await Promise.all(items.slice(i,i+8).map(fn));
 };
 // Traverse in breadth-first batches. Discover child collections even below
 // missing parent documents, but never fetch unknown/finance contents.
 let parents=[school];
 while(parents.length){
  const nextCollections=[];
  await pool(parents,async ref=>{
   spend();const children=await ref.listCollections();
   if(!Array.isArray(children)||children.length>100)throw Error('Collection cap');
   for(const c of children){
    if(c.path!==ref.path+'/'+c.id||collections.has(c.path))throw Error('Unexpected collection scope');
    collections.add(c.path);
    if(ref.path===root&&c.id.startsWith('accounting_')){finance++;continue}
    if(!levels(ref.path,c.id)){unknown++;continue}
    nextCollections.push(c);
   }
  });
  const refs=[];
  await pool(nextCollections,async c=>{
   spend();const docs=await c.listDocuments();
   if(!Array.isArray(docs)||docs.length>maxDocuments-documentVisits)throw Error('Document budget exceeded');
   for(const d of docs){
    if(++documentVisits>maxDocuments||d.path!==c.path+'/'+d.id||visited.has(d.path))throw Error('Unexpected document scope or cap');
    visited.add(d.path);refs.push(d);
   }
  });
  for(let i=0;i<refs.length;i+=75){
   spend();const slice=refs.slice(i,i+75),snaps=await db.getAll(...slice);
   if(snaps.length!==slice.length)throw Error('Incomplete document read');
   for(let k=0;k<snaps.length;k++){
    const s=snaps[k],p=slice[k].path;
    if(s.ref.path!==p)throw Error('Document identity changed');
    if(!s.exists){missingParents++;continue}
    const d=s.data();
    if(!d||d.schoolId!==schoolId){unverified++;continue}
    records.push({path:p,data:d});
    if(p!==root+'/subjects/'+target&&p.split('/')[2]!=='subjects'&&legacyReferences(d,''))legacy++;
   }
  }
  parents=refs;
 }
 const last=await school.get();
 if(!last.exists||!last.updateTime?.isEqual(first.updateTime))throw Error('School changed during audit');
 let candidate='BLOCKED',deleteCount=null,replaceCount=null;
 if(!unknown&&!unverified&&!legacy){
  try{
   const p=buildSubjectCascadeMutations({schoolId,classId:'3',subjectId:target,records,confirmation:'DELETE SUBJECT '+schoolId+'/'+target});
   deleteCount=p.mutations.filter(m=>m.operation==='delete').length;replaceCount=p.mutations.filter(m=>m.operation==='replace').length;
   candidate='ACADEMIC_PLAN_ONLY';
  }catch{candidate='DEPENDENCY_SCHEMA_OR_RESIDUAL_REFERENCE_BLOCKED'}
 }
 return {schoolId,classId:'3',target:'Science',documentVisits,academicRecords:records.length,missingParents,metadataRequests:metadata,unknownCollections:unknown,financeExcluded:finance,unverifiedSchoolRecords:unverified,legacyNameReferences:legacy,candidate,deleteCount,replaceCount,inventoryComplete:false,financeReviewRequired:finance>0,concurrentWritersExcluded:false,quotaVerified:false,writeAuthorized:false};
}
async function selfTest(){
 const stamp={isEqual:x=>x===stamp};
 const rows=new Map([[root,{id:schoolId,active:true}],[root+'/subjects/sci',{schoolId,class:'3',name:'Science',active:true}],[root+'/subjects/cs',{schoolId,class:'3',name:'Computer Science',active:true}],[root+'/marks/math',{schoolId,class:'3',subjectId:'math',subject:'Math'}]]);
 const list=(prefix,depth)=>[...new Set([...rows.keys()].filter(p=>p.startsWith(prefix+'/')).map(p=>p.split('/').slice(0,depth).join('/')).filter(p=>p.split('/').length===depth))];
 const mkDoc=p=>({path:p,id:p.split('/').at(-1),get:async()=>snap(p),listCollections:async()=>list(p,p.split('/').length+1).map(mkCol),collection:n=>mkCol(p+'/'+n)});
 const snap=p=>({ref:mkDoc(p),id:p.split('/').at(-1),exists:rows.has(p),data:()=>rows.get(p),updateTime:stamp});
 const mkCol=p=>({path:p,id:p.split('/').at(-1),listDocuments:async()=>list(p,p.split('/').length+1).map(mkDoc),where:()=>({select:()=>({limit:()=>({get:async()=>({size:2,docs:[snap(root+'/subjects/sci'),snap(root+'/subjects/cs')]})})})})});
 const db={getAll:async(...refs)=>refs.map(r=>snap(r.path))};
 const args={school:mkDoc(root),db};
 const a=await inspectAcademicReferences(args);assert.equal(a.candidate,'ACADEMIC_PLAN_ONLY');assert.equal(a.deleteCount,1);assert.equal(a.writeAuthorized,false);
 rows.set(root+'/accounting_settings/private',{private:'untouched'});
 rows.set(root+'/marks/legacy',{schoolId,class:'3',subject:'Environment Science'});
 const b=await inspectAcademicReferences(args);assert.equal(b.financeExcluded,1);assert.equal(b.legacyNameReferences,1);assert.equal(b.candidate,'BLOCKED');
 await assert.rejects(inspectAcademicReferences({...args,maxDocuments:1}));
 await assert.rejects(inspectAcademicReferences({...args,school:mkDoc('schools/other')}));
 console.log('PASS bounded private academic reference audit, finance exclusion, legacy and budget guards');
}
async function main(){
 if(process.argv[2]==='--self-test')return selfTest();
 const repo='Babu3211/School-Exam-Portal',ref='refs/heads/smss-v47-multischool-work';
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!==ref||process.env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-science-academic-reference-audit.yml@'+ref||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact read-only V47 workflow required');
 const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const app=initializeApp({projectId:project,credential:cert(key)},'science-academic-reference-audit');
 try{const db=getFirestore(app);console.log('V47 SCIENCE ACADEMIC REFERENCE AUDIT: '+JSON.stringify(await inspectAcademicReferences({school:db.doc(root),db})));}
 finally{await deleteApp(app)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main().catch(e=>{console.error('Academic audit stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40));process.exitCode=1});
