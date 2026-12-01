// Historical attendance and CDC create-only migration planner.
// No production executor, Firebase credentials, database connection, marks, or publication.
// Input must come from an independently verified private snapshot.
import {createHash} from 'node:crypto';
const collections=['attendance','cdc_observations'];
const stable=x=>Array.isArray(x)?x.map(stable):x!==null&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const canonical=x=>JSON.stringify(stable(x));
const same=(a,b)=>canonical(a)===canonical(b);
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
const str=s=>({stringValue:s});
const val=v=>v?.stringValue;
const int=v=>typeof v?.integerValue==='string'&&/^-?\d+$/.test(v.integerValue)?Number(v.integerValue):NaN;
const arr=v=>Array.isArray(v?.arrayValue?.values)?v.arrayValue.values:null;
const classOf=v=>typeof v==='string'?v.trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(?:class|कक्षा)\s*/i,''):null;
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const validId=x=>typeof x==='string'&&x.length>0&&Buffer.byteLength(x)<=1500&&!x.includes('/')&&x!=='.'&&x!=='..'&&!/^__.*__$/.test(x);
const dates=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
function inventory(rows,cap){
 if(!Array.isArray(rows)||rows.length>cap)throw Error('Bounded complete inventory required');
 const out=new Map();
 for(const r of rows){
  if(!validId(r?.id)||!r.fields||typeof r.fields!=='object'||Array.isArray(r.fields)||out.has(r.id))throw Error('Invalid or duplicate record identity');
  out.set(r.id,r.fields);
 }
 return out;
}
function identity(name,f){
 const c=classOf(val(f.className)),year=val(f.academicYear),date=val(f.date),section=norm(val(f.section));
 if(year!=='2083'||!c||!dates(date))throw Error('Unverified legacy year, class or date');
 if(name==='attendance'){
  const type=val(f.attendanceType),subject=norm(val(f.subject));
  if(!/^(?:[1-9]|1[012])$/.test(c)||!['daily','subject'].includes(type)||type==='subject'&&!subject)throw Error('Unverified attendance scope');
  return canonical([year,c,section,date,type,type==='subject'?subject:'']);
 }
 const student=val(f.studentId),subject=norm(val(f.subject)),unit=norm(val(f.unit)),topic=norm(val(f.topic)),stage=val(f.stage)??'';
 if(!/^[1-5]$/.test(c)||!validId(student)||!subject||!unit||!topic||!['','regular','support'].includes(stage))throw Error('Unverified CDC scope');
 return canonical([year,c,section,student,subject,unit,topic,stage,date]);
}
function verifyShape(name,f,students){
 const c=classOf(val(f.className));
 const check=id=>{
  if(!validId(id)||!students.has(id)||classOf(val(students.get(id).class))!==c)throw Error('Unverified student dependency');
 };
 if(name==='cdc_observations'){
  check(val(f.studentId));const level=int(f.level);
  if(!Number.isInteger(level)||level<1||level>4)throw Error('Invalid original CDC level');
  return;
 }
 const rows=arr(f.students),counts={present:0,absent:0,leave:0},seen=new Set();
 if(!rows?.length||rows.length>1500)throw Error('Invalid original attendance batch');
 for(const r of rows){
  const item=r?.mapValue?.fields,id=val(item?.studentId),status=val(item?.status);
  if(seen.has(id)||!Object.hasOwn(counts,status))throw Error('Invalid original attendance row');
  check(id);seen.add(id);counts[status]++;
 }
 if(int(f.totalStudents)!==rows.length||int(f.presentCount)!==counts.present||int(f.absentCount)!==counts.absent||int(f.leaveCount)!==counts.leave)throw Error('Original attendance totals differ');
}
export function planHistoricalNonMarkCreates({schoolId,school,source,target,students,sourceReadTime,archiveDigest}){
 if(!/^\d{5,20}$/.test(schoolId)||val(school?.id)!==schoolId||school?.active?.booleanValue!==true||val(school?.rosterManifestMode)!=='ready')throw Error('Verified active ready school required');
 if(typeof sourceReadTime!=='string'||!Number.isFinite(Date.parse(sourceReadTime))||!/^[a-f0-9]{64}$/.test(archiveDigest??''))throw Error('Private snapshot evidence required');
 const studentMap=inventory(students,1500);
 for(const f of studentMap.values())if(val(f.schoolId)!==schoolId)throw Error('Foreign student');
 if(Object.keys(source??{}).sort().join()!==collections.slice().sort().join()||Object.keys(target??{}).sort().join()!==collections.slice().sort().join())throw Error('Only attendance and ordinary CDC are allowed');
 const creates=[],summary={};
 for(const name of collections){
  const s=inventory(source[name],name==='attendance'?100:1000),t=inventory(target[name],name==='attendance'?100:1000);
  const sourceKeys=new Set(),targetKeys=new Map();
  for(const [id,f] of t){
   if(val(f.schoolId)!==schoolId)throw Error('Foreign target record');
   const k=identity(name,f); // unknown operational schemas must be separately reconciled
   if(targetKeys.has(k))throw Error('Ambiguous target identity');
   targetKeys.set(k,id);
  }
  let matched=0,missing=0;
  for(const [id,f] of s){
   if(Object.hasOwn(f,'schoolId')&&val(f.schoolId)!==schoolId)throw Error('Foreign source record');
   const k=identity(name,f);
   if(sourceKeys.has(k))throw Error('Ambiguous original identity');
   sourceKeys.add(k);
   const expected={...structuredClone(f),schoolId:str(schoolId)};
   if(t.has(id)){
    if(!same(t.get(id),expected))throw Error('Existing historical record differs; no overwrite');
    matched++;continue;
   }
   if(targetKeys.has(k))throw Error('Alternate target identity requires review');
   verifyShape(name,f,studentMap);
   creates.push({collection:name,id,fields:expected});missing++;
  }
  summary[name]={source:s.size,target:t.size,matched,missing,targetOnly:[...t.keys()].filter(id=>!s.has(id)).length};
 }
 creates.sort((a,b)=>a.collection.localeCompare(b.collection)||a.id.localeCompare(b.id));
 if(creates.length>800)throw Error('Reviewed migration cap exceeded');
 // Bind complete relevant inventories, including target-only records, not just counts.
 const ordered=rows=>[...rows].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const inventoryDigest=hash({school:{id:school.id,active:school.active,rosterManifestMode:school.rosterManifestMode},students:ordered(students.map(r=>({id:r.id,schoolId:r.fields.schoolId,class:r.fields.class??null}))),source:Object.fromEntries(collections.map(k=>[k,ordered(source[k])])),target:Object.fromEntries(collections.map(k=>[k,ordered(target[k])]))});
 const reviewDigest=hash({format:'historical-nonmark-content-v2',schoolId,archiveDigest,inventoryDigest,summary,creates});
 const digest=hash({format:'historical-nonmark-snapshot-v2',reviewDigest,sourceReadTime});
 return {schoolId,sourceReadTime,archiveDigest,inventoryDigest,summary,creates,reviewDigest,digest,writeAuthorized:false,publicationAuthorized:false};
}
// Construct exact typed Firestore create-only write batches. The digest is
// recomputed from an immutable review input; this is not a live executor.
export function reviewedHistoricalCreateBatches({plan,expectedDigest,expectedCount,projectId}){
 if(!['demo-smss-v47-history-test','smss-exam-portal-v47'].includes(projectId)||projectId==='smss-exam-portal-v47'&&plan?.schoolId!=='300160003')throw Error('Wrong target project');
 if(!plan||plan.writeAuthorized!==false||plan.publicationAuthorized!==false||!Array.isArray(plan.creates)||!Number.isInteger(expectedCount)||expectedCount<1||expectedCount>800||plan.creates.length!==expectedCount||expectedDigest!==plan.digest||!(/^[a-f0-9]{64}$/.test(plan.inventoryDigest??'')&&hash({format:'historical-nonmark-content-v2',schoolId:plan.schoolId,archiveDigest:plan.archiveDigest,inventoryDigest:plan.inventoryDigest,summary:plan.summary,creates:plan.creates})===plan.reviewDigest&&hash({format:'historical-nonmark-snapshot-v2',reviewDigest:plan.reviewDigest,sourceReadTime:plan.sourceReadTime})===expectedDigest))throw Error('Exact reviewed plan required');
 const seen=new Set(),writes=plan.creates.map(x=>{
  if(!collections.includes(x.collection)||!validId(x.id)||val(x.fields?.schoolId)!==plan.schoolId)throw Error('Wrong destination scope');
  const name='projects/'+projectId+'/databases/(default)/documents/schools/'+plan.schoolId+'/'+x.collection+'/'+x.id;
  if(seen.has(name))throw Error('Duplicate destination');seen.add(name);
  return {update:{name,fields:structuredClone(x.fields)},currentDocument:{exists:false}};
 });
 // Keep a conservative serialized request bound as well as the 40-write cap.
 const limit=4*1024*1024, bytes=batch=>Buffer.byteLength(JSON.stringify({writes:batch}),'utf8');
 const batches=[];let batch=[];
 for(const write of writes){
  if(bytes([write])>limit)throw Error('Individual migration write exceeds request budget');
  if(batch.length===40||bytes([...batch,write])>limit){batches.push(batch);batch=[]}
  batch.push(write);
 }
 if(batch.length)batches.push(batch);
 return batches;
}

// Revalidate against an independently obtained, current, complete read-only plan.
// Matching content is necessary but never sufficient for real migration.
// This does not establish private backup recovery, quota, authorization or locking.
export function revalidateHistoricalReview({freshPlan,expectedReviewDigest,expectedCount,projectId,now=Date.now()}){
 const stamp=Date.parse(freshPlan?.sourceReadTime??'');
 if(!Number.isFinite(now)||!Number.isFinite(stamp)||stamp>now||now-stamp>120000)throw Error('Fresh snapshot required');
 if(!/^[a-f0-9]{64}$/.test(expectedReviewDigest??'')||freshPlan.reviewDigest!==expectedReviewDigest)throw Error('Reviewed content changed');
 const batches=reviewedHistoricalCreateBatches({plan:freshPlan,expectedDigest:freshPlan.digest,expectedCount,projectId});
 return {reviewDigest:expectedReviewDigest,snapshotDigest:freshPlan.digest,count:expectedCount,batchCount:batches.length,writeAuthorized:false,publicationAuthorized:false,currentBackupVerified:false,quotaVerified:false};
}

// Compare only the two scoped historical collections against the already
// verified private archive. This is not a full backup or restore verification.
export function compareHistoricalArchiveCoverage({source,archive}){
 if(Object.keys(source??{}).sort().join()!==collections.slice().sort().join()||Object.keys(archive??{}).sort().join()!==collections.slice().sort().join())throw Error('Only attendance and ordinary CDC are allowed');
 const byCollection={};
 for(const name of collections){
  const cap=name==='attendance'?100:1000;
  const live=inventory(source[name],cap),saved=inventory(archive[name],cap);
  let exact=0,changed=0,missing=0,archiveOnly=0;
  for(const [id,fields] of live){
   if(!saved.has(id))missing++;
   else if(same(fields,saved.get(id)))exact++;
   else changed++;
  }
  for(const id of saved.keys())if(!live.has(id))archiveOnly++;
  byCollection[name]={source:live.size,archived:saved.size,exact,changed,missing,archiveOnly};
 }
 const currentScopedFieldsCovered=Object.values(byCollection).every(r=>r.changed===0&&r.missing===0);
 return {byCollection,currentScopedFieldsCovered,fullBackupVerified:false,restoreVerified:false,writeAuthorized:false};
}
