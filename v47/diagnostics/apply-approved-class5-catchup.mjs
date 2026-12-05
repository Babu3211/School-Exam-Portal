// One-time approved historical catch-up, not official publication.
// Raw typed REST fields preserve the source, including integer/double distinctions.
// Existing records are never updated/deleted; source is never written.
// No automatic retry or private artifact. Keep original source as recovery evidence.
import {createRequire} from 'node:module';
import {approvedClass5CreatePlan} from './review-class5-historical-catchup.mjs';
const sid='300160003',source='exam-portal-smss-95016',target='smss-exam-portal-v47',repo='Babu3211/School-Exam-Portal',branch='smss-v47-multischool-work',parent='4e93a76c3d8653521c69b5df5d192b1faeb79fea',digest='2f0b8b0ae68fa879d952e422116ee1f029445c527d92d8bbd8cc81ef67cbed11';
const wf=repo+'/.github/workflows/v47-approved-class5-catchup-20261205.yml@refs/heads/'+branch;
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!=='refs/heads/'+branch||process.env.GITHUB_WORKFLOW_REF!==wf||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.APPROVED_PARENT!==parent||process.env.APPROVAL!=='MIGRATE APPROVED CLASS5 HISTORICAL MARKS 19'||process.env.REVIEW_DIGEST!==digest||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact one-time approved scope required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url)),{cert}=req('firebase-admin/app');
const root=p=>'projects/'+p+'/databases/(default)/documents',base=root(target)+'/schools/'+sid,api='https://firestore.googleapis.com/v1/';
const str=stringValue=>({stringValue});
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const canonical=v=>JSON.stringify(stable(v)),equal=(a,b)=>canonical(a)===canonical(b);
let transaction=null,commitAttempted=false,tt,stage='credentials',requests=0;
const slots={source:0,target:0},caps={source:2000,target:4800};
async function token(env,p){
 const raw=process.env[env];delete process.env[env];const k=JSON.parse(raw??'null');
 if(k?.project_id!==p||k?.type!=='service_account')throw Error('Wrong project credential');
 return (await cert(k).getAccessToken()).access_token;
}
async function request(path,auth,method='GET',params={},body){
 if(++requests>65)throw Error('Request budget');
 if(!path.startsWith(root(source)+'/')&&!path.startsWith(base)&&![root(target)+':beginTransaction',root(target)+':rollback',root(target)+':commit'].includes(path))throw Error('Foreign request');
 if(method!=='GET'&&(![root(target)+':beginTransaction',root(target)+':rollback',root(target)+':commit'].includes(path)||auth!==tt))throw Error('Write route refused');
 const side=auth===tt?'target':'source';
 if(method==='GET'){
  if(side==='source'&&!path.startsWith(root(source)+'/')||side==='target'&&!path.startsWith(base))throw Error('Credential scope mismatch');
  const n=Number(params.pageSize??1);if(!Number.isSafeInteger(n)||n<1||n>250||slots[side]+n>caps[side])throw Error('Read budget');slots[side]+=n;
 }
 const u=new URL(api+path);u.search=new URLSearchParams(params).toString();
 const response=await fetch(u,{method,headers:{Authorization:'Bearer '+auth,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
async function list(path,auth,cap,selector){
 const rows=new Map();let pageToken;
 do{
  const remaining=cap+1-rows.size;if(remaining<=0)throw Error('Record cap');
  const r=await request(path,auth,'GET',{...selector,pageSize:String(Math.min(250,remaining)),...(pageToken?{pageToken}:{})});
  if(!Array.isArray(r.documents??[]))throw Error('Invalid page');
  for(const d of r.documents??[]){
   const id=d.name?.slice(path.length+1);
   if(!d.name?.startsWith(path+'/')||!id||id.includes('/')||rows.has(id)||!d.fields)throw Error('Invalid document identity');
   rows.set(id,d.fields);
  }
  if(rows.size>cap||r.nextPageToken&&r.nextPageToken===pageToken)throw Error('Inventory bound');
  pageToken=r.nextPageToken;
 }while(pageToken);
 return rows;
}
async function readTarget(selector){
 const s=await request(base,tt,'GET',selector);
 if(s.name!==base||!equal(s.fields?.id,str(sid))||s.fields?.active?.booleanValue!==true||s.fields?.rosterManifestMode?.stringValue!=='ready')throw Error('School not ready');
 const inventory={school:s.fields};
 for(const [k,col,cap] of [['target','marks',800],['targetClasses','classes',250],['subjects','subjects',250],['settings','mark_settings',250],['students','students',250],['exams','exams',100]])inventory[k]=await list(base+'/'+col,tt,cap,selector);
 return inventory;
}
const asObjects=i=>Object.fromEntries(Object.entries(i).map(([k,v])=>[k,v instanceof Map?Object.fromEntries(v):v]));
try{
 const st=await token('SOURCE_KEY',source);tt=await token('TARGET_KEY',target);
 stage='source snapshot';const selector={readTime:new Date(Date.now()-10000).toISOString()};
 const schools=await list(root(source)+'/school_settings',st,20,selector);
 if([...schools.values()].filter(f=>equal(f.iemisCode,str(sid))||equal(f.iemisCode,{integerValue:sid})).length!==1)throw Error('Source school identity');
 const original={source:await list(root(source)+'/marks',st,800,selector),sourceClasses:await list(root(source)+'/classes',st,250,selector)};
 stage='begin target read-write transaction';
 const started=await request(root(target)+':beginTransaction',tt,'POST',{}, {options:{readWrite:{}}});
 transaction=started.transaction;if(typeof transaction!=='string'||!transaction)throw Error('Transaction missing');
 stage='fresh locked target review';
 const before=await readTarget({transaction});
 if(original.source.size!==445||before.target.size!==426)throw Error('Reviewed inventory changed');
 for(const [id,f] of before.target){
  const src=original.source.get(id);
  if(!src||Object.keys(src).some(k=>!equal(src[k],f[k])))throw Error('Existing source fields changed');
 }
 const {summary,creates}=approvedClass5CreatePlan({...original,...before},digest);
 if(summary.candidates!==19||summary.validPrefill!==19||summary.absent!==3)throw Error('Reviewed scope changed');
 const expected=new Map(before.target),writes=[];
 for(const c of creates){
  const f=original.source.get(c.id);
  if(!f||expected.has(c.id)||!/^[A-Za-z0-9_:-]{1,256}$/.test(c.id)||Object.keys(f).some(k=>!equal(f[k],c.fields[k]))||Object.keys(c.fields).some(k=>!Object.hasOwn(f,k)&&!['schoolId','class','term','subjectId'].includes(k))||c.fields.schoolId?.stringValue!==sid||c.fields.class?.stringValue!=='5'||c.fields.term?.stringValue!=='1st')throw Error('Candidate write guard');
  expected.set(c.id,c.fields);writes.push({update:{name:base+'/marks/'+c.id,fields:c.fields},currentDocument:{exists:false}});
 }
 if(writes.length!==19||Buffer.byteLength(JSON.stringify(writes))>2*1024*1024)throw Error('Atomic commit bound');
 // All target dependencies and existing marks read inside the same transaction.
 // The only pre-state of each destination is absence; retain source unchanged.
 console.log('EXACT APPROVED CREATE-ONLY PREFLIGHT: '+JSON.stringify({digest,count:19,source:445,targetBefore:426,sourceSnapshot:selector.readTime,settingsUnchanged:true,publicationAuthorized:false}));
 stage='atomic create-only commit';commitAttempted=true;
 const result=await request(root(target)+':commit',tt,'POST',{}, {transaction,writes});
 transaction=null;
 if(result.writeResults?.length!==19||typeof result.commitTime!=='string')throw Error('Uncertain commit response');
 stage='independent exact postflight';
 const after=await readTarget({readTime:result.commitTime});
 const expectedInventory={...before,target:expected};
 if(!equal(asObjects(after),asObjects(expectedInventory)))throw Error('Postflight differs');
 console.log('VERIFIED APPROVED CLASS5 HISTORICAL CATCHUP: '+JSON.stringify({schoolId:sid,created:19,targetTotal:after.target.size,exactOriginalFields:19,existingMarksUnchanged:426,settingsUnchanged:true,rosterUnchanged:true,classesUnchanged:true,subjectsUnchanged:true,examsUnchanged:true,atomic:true,sourceWrites:0,otherDocumentWrites:0,officialPublicationWrites:0,commitTime:result.commitTime,requestedSlots:slots}));
}catch(e){
 console.error('Class5 catch-up stopped at '+stage+'; '+(/^HTTP [0-9]{3}$/.test(e.message)?e.message:'guard or verification failure')+'; commitAttempted='+commitAttempted);
 if(transaction&&!commitAttempted)try{await request(root(target)+':rollback',tt,'POST',{}, {transaction})}catch{}
 process.exitCode=1;
}
