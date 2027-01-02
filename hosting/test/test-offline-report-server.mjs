import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,verify,randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {pgStorage,prepareDatabase} from '../pg-storage.mjs';
import {encode,decode} from '../values.mjs';
import {createExperimentalAdminMarksReplay} from '../offline-admin-marks-replay.mjs';
import {createExperimentalOfflineDevices} from '../offline-device-server.mjs';
import {createExperimentalOfflineReports} from '../offline-report-server.mjs';
import {DEVICE_REQUEST,textBytes,asHex,fromHex} from '../offline-device-contract.mjs';
import {REPORT_REQUEST,checkedReportSnapshot,checkedReportData} from '../offline-report-contract.mjs';
const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8'),schoolId='999990094',root='schools/'+schoolId,uid='invented_report_admin',scope={schoolId,uid};
const admin={auth:{uid,token:{sub:uid,email:uid+'@example.invalid',email_verified:true}}},foreign={auth:{uid:'someone_else'}},boss={unrestricted:true,auth:null};
let pool,storage,now=Date.now();
if(process.env.SMSS_OFFLINE_TEST_PG==='1'){
 const pg=createRequire(import.meta.url)('pg');pool=new pg.Pool({host:'127.0.0.1',port:5432,user:'postgres',password:'postgres',database:'smss_offline_ci',max:6});await prepareDatabase(pool);storage=pgStorage(pool);
}else storage=memoryStorage();
const backend=createBackend({rules,storage,now:()=>now}),seed=(p,d)=>backend.commit(boss,[{op:'set',path:p,data:encode(d)}]),read=async p=>(await backend.get(boss,[p]))[0];
const server=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),deviceId=randomUUID(),publicKey=asHex(pair.publicKey.export({type:'spki',format:'der'}).subarray(-65));
const options={storage,rules,signingKey:server.privateKey,allowSchool:s=>s===schoolId,now:()=>now},devices=createExperimentalOfflineDevices({...options,grantTtlMs:60000}),reports=createExperimentalOfflineReports(options),marks=createExperimentalAdminMarksReplay({...options,signingKey:new Uint8Array(32).fill(48)});
let grant;
const signed=body=>asHex(sign('sha256',textBytes(body),{key:pair.privateKey,dsaEncoding:'ieee-p1363'}));
async function enroll(classId,action='enroll'){
 const body={schema:DEVICE_REQUEST,action,scope,deviceId,publicKey,selection:{classId,includeStaff:false},issuedAt:++now,nonce:randomUUID()};
 grant=await devices.issue(admin,{...body,proof:signed(body)});
}
const request=(classId,term)=>{const b={schema:REPORT_REQUEST,scope,deviceId,publicKey,serial:grant.serial,selection:{classId,term},issuedAt:now,nonce:randomUUID()};return {...b,proof:signed(b)};};
const code=x=>e=>e?.code===x;
const seedSubject=async(classId,examId,subjectId,name,components,entries)=>{
 await seed(root+'/subjects/'+subjectId,{schoolId,class:classId,name,creditHour:4,active:true});
 const selection={classId,subjectId,examId},id=[classId,subjectId,examId].join('_');
 await seed(root+'/mark_settings/'+id,{schoolId,...selection,id,active:true,components});
 const basis=await marks.adminMarksBasis(admin,{scope,selection});
 await marks.replayAdminMarks(admin,{schema:1,id:randomUUID(),scope,module:'admin-marks',createdAt:now,basis,payload:{selection,drafts:entries,confirmedDraft:true,confirmedReview:true,confirmedSave:true}});
 return root+'/spark_reviewed_class_saves/'+id;
};
try{
 await seed(root,{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,name:'Invented School',iemisCode:schoolId});
 await seed(root+'/members/'+uid,{schoolId,uid,role:'school_admin',active:true});
 await seed(root+'/school_settings/profile',{schoolId,nameEnglish:'Invented School',addressEnglish:'Invented Address'});
 await seed(root+'/login_branding/main',{schoolId,version:1,logo:'data:image/png;base64,AA=='});
 for(const cls of ['3','8','9']){
  const ids=['pupil'+cls+'a','pupil'+cls+'b'];
  await seed(root+'/class_roster_manifests/'+cls,{schoolId,classId:cls,version:1,ids});
  for(const [i,id] of ids.entries())await seed(root+'/students/'+id,{schoolId,class:cls,active:true,name:'Invented Pupil '+cls+(i?' B':' A'),rollNo:String(i+1),studentIemisId:'synthetic'+i,dob:'synthetic DOB',fatherName:'private father',motherName:'private mother',phone:'private phone',permanentAddress:'private address',...(cls==='9'?{optionalSubject1:i?'Not Taken':'Optional I Mathematics'}:{})});
 }
 const primary=[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'obt',name:'Obtained Learning Achievement',fullMarks:20}];
 const secondary=[{key:'part',name:'Participation',fullMarks:5},{key:'pr',name:'Practical',fullMarks:20},{key:'term',name:'Term Examination',fullMarks:25}];
 const annual=[...secondary,{key:'th',name:'Theory',fullMarks:50}];
 const path3=await seedSubject('3','1st','math3','Mathematics',primary,[{studentId:'pupil3a',values:{count:5,obt:18}},{studentId:'pupil3b',values:{count:5,obt:16}}]);
 const path8=await seedSubject('8','final','math8','Mathematics',annual,[{studentId:'pupil8a',values:{part:5,pr:18,term:20,th:45}},{studentId:'pupil8b',values:{part:4,pr:16,term:18,th:42}}]);
 await seedSubject('9','2nd','math9','Mathematics',secondary,[{studentId:'pupil9a',values:{part:5,pr:18,term:20}},{studentId:'pupil9b',values:{part:4,pr:16,term:18}}]);
 await seed(root+'/elective_roster_manifests/9_opt9',{schoolId,classId:'9',subjectId:'opt9',version:1,classVersion:1,ids:['pupil9a']});
 const path9=await seedSubject('9','2nd','opt9','Optional I Mathematics',secondary,[{studentId:'pupil9a',values:{part:5,pr:20,term:25}}]);
 const paths=[path3,path8,path9],versions=await Promise.all(paths.map(async p=>(await read(p)).version));
 for(const [classId,term] of [['3','1st'],['8','final'],['9','2nd']]){
  await enroll(classId,classId==='3'?'enroll':'renew');
  const rq=request(classId,term),result=await reports.snapshot(admin,rq),signedBody=checkedReportSnapshot(result);
  assert(verify('sha256',textBytes(signedBody),{key:server.publicKey,dsaEncoding:'ieee-p1363'},fromHex(result.signature,64)));
  const data=checkedReportData(JSON.parse(gunzipSync(Buffer.from(result.data,'base64')).toString()));
  assert.equal(data.sheets.length,2);assert.equal(data.logo,'data:image/png;base64,AA==');
  assert(data.ledger.head.includes('Roll / Symbol No.'));assert(!data.ledger.head.includes('Father Name'));assert(!JSON.stringify(data).includes('private father'));assert(!JSON.stringify(data).includes('private phone'));
  assert(data.sheets.every(s=>s.html.includes('OFFLINE COPY')&&s.html.includes('NOT OFFICIAL')&&s.html.includes('Invented School')&&s.html.includes('preview-signatures')));
  if(classId==='9')assert(data.ledger.body.includes('N/A'));
  if(term==='final')assert(data.sheets[0].html.includes('synthetic DOB'));
  else assert(!data.sheets[0].html.includes('synthetic DOB'));
  await assert.rejects(reports.snapshot(foreign,rq),code('permission-denied'));
  await assert.rejects(reports.snapshot(admin,{...rq,selection:{classId,term:'3rd'}}),code('permission-denied'));
  await assert.rejects(reports.snapshot(admin,request(classId==='3'?'8':'3',term)),code('permission-denied'));
 }
 assert.deepEqual(await Promise.all(paths.map(async p=>(await read(p)).version)),versions);
 await seed(root+'/subjects/missing9',{schoolId,class:'9',name:'Science',creditHour:4,active:true});
 await assert.rejects(reports.snapshot(admin,request('9','2nd')),code('failed-precondition'));
 await devices.revoke(admin,{scope,confirmed:true});await assert.rejects(reports.snapshot(admin,request('9','2nd')),code('permission-denied'));
 console.log('PASS reviewed Grade Ledger/Sheet original loader, Classes 3/8/9 and electives, private cross-school/device, incomplete refusal, no writes ('+(pool?'PostgreSQL':'memory')+')');
}finally{await pool?.end();}
