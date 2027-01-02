// Real V47 Rules and original profile transactions, invented data only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {memoryStorage,createBackend} from '../backend.mjs';
import {pgStorage,prepareDatabase} from '../pg-storage.mjs';
import {encode,decode} from '../values.mjs';
import {createExperimentalOfflineDevices} from '../offline-device-server.mjs';
import {createExperimentalProfileEdits} from '../offline-profile-edit-replay.mjs';
import {DEVICE_REQUEST,textBytes,asHex} from '../offline-device-contract.mjs';
import {PROFILE_PROOF,profileBodyText} from '../offline-profile-edit-contract.mjs';
const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8'),schoolId='999990095',uid='invented_profile_admin',scope={schoolId,uid},base='schools/'+schoolId;
let pool,storage,now=Date.now();
if(process.env.SMSS_OFFLINE_TEST_PG==='1'){
 const pg=createRequire(import.meta.url)('pg');pool=new pg.Pool({host:'127.0.0.1',port:5432,user:'postgres',password:'postgres',database:'smss_offline_ci',max:6});await prepareDatabase(pool);storage=pgStorage(pool);
}else storage=memoryStorage();
const admin={auth:{uid,token:{sub:uid,email:uid+'@example.invalid',email_verified:true}}},boss={unrestricted:true,auth:null},outsider={auth:{uid:'other',token:{sub:'other'}}};
const backend=createBackend({rules,storage,now:()=>now}),seed=(path,data)=>backend.commit(boss,[{op:'set',path,data:encode(data)}]),read=async p=>decode((await backend.get(boss,[p]))[0].data);
const keyPair=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'}),server=keyPair(),opts={storage,rules,allowSchool:s=>s===schoolId,now:()=>now};
const devices=createExperimentalOfflineDevices({...opts,signingKey:server.privateKey,grantTtlMs:60000}),profiles=createExperimentalProfileEdits({...opts,signingKey:randomBytes(32)});
const makeDevice=()=>{const key=keyPair();return {...key,deviceId:randomUUID(),publicKeyHex:asHex(key.publicKey.export({type:'spki',format:'der'}).subarray(-65))};};
let device=makeDevice(),grant;
const signature=(body,d=device)=>asHex(sign('sha256',textBytes(body),{key:d.privateKey,dsaEncoding:'ieee-p1363'}));
async function enroll(selection={classId:'8',includeStaff:true},action='enroll'){
 const body={schema:DEVICE_REQUEST,action,scope,deviceId:device.deviceId,publicKey:device.publicKeyHex,selection,issuedAt:++now,nonce:randomUUID()};
 grant=await devices.issue(admin,{...body,proof:signature(body)});return grant;
}
function wrap(operation,body){
 const proof={schema:PROFILE_PROOF,operation,scope,deviceId:device.deviceId,publicKey:device.publicKeyHex,serial:grant.serial,issuedAt:now,nonce:randomUUID(),digest:createHash('sha256').update(profileBodyText(body)).digest('hex')};
 return {body,proof:{...proof,signature:signature(proof)}};
}
const basis=sel=>profiles.profileBasis(admin,wrap('profileBasis',{scope,selection:sel}));
const draft=(b,changes,confirmed=true)=>({schema:1,id:randomUUID(),scope,module:'profile-edit',createdAt:now,basis:b,payload:{selection:b.selection,changes,confirmed}});
const replay=d=>profiles.replayProfile(admin,wrap('profileReplay',d)),code=c=>e=>e?.code===c;
const pupil={kind:'student',id:'pupil_a',classId:'8'},upper={kind:'student',id:'pupil_c',classId:'9'},staff={kind:'staff',id:'staff_a'},studentPath=base+'/students/pupil_a',staffPath=base+'/staff/staff_a',rosterPath=base+'/class_roster_manifests/8',financePath=base+'/salary_records/immutable';
try{
 await seed(base,{id:schoolId,active:true,rosterManifestMode:'ready',name:'Invented School',iemisCode:schoolId});
 await seed(base+'/members/'+uid,{schoolId,uid,role:'school_admin',active:true});
 const student={schoolId,class:'8',name:'Invented Pupil',rollNo:'1',active:true,section:'A',studentNameNepali:'विद्यार्थी',phone:'private phone',guardianName:'private guardian',studentIemisId:'unchanged'};
 await seed(studentPath,student);
 await seed(base+'/students/pupil_b',{...student,name:'Another Pupil',rollNo:'2'});
 const manifest={schoolId,classId:'8',version:1,ids:['pupil_a','pupil_b'],names:{pupil_a:'Invented Pupil',pupil_b:'Another Pupil'}};
 await seed(rosterPath,manifest);
 await seed(base+'/students/pupil_c',{...student,name:'Upper Pupil',class:'9',optionalSubject1:'Math'});
 await seed(base+'/class_roster_manifests/9',{schoolId,classId:'9',version:1,ids:['pupil_c'],names:{pupil_c:'Upper Pupil'}});
 const personnel={schoolId,staffId:'staff001',name:'Invented Teacher',nameEnglish:'Invented Teacher',nameEn:'Invented Teacher',nameNepali:'शिक्षक',permanentAddress:'private address',levelCategory:'Teacher',position:'Teacher',appointmentDateBs:'2080/01/01',appointmentType:'Permanent',qualification:'B.Ed.',subject:'Math',phone:'private phone',status:'Active',email:'linked@example.invalid',authUid:'invented_teacher'};
 await seed(staffPath,personnel);
 await seed(base+'/staff/legacy',{schoolId,name:'Legacy Teacher',position:'Teacher',subject:'Math'});
 await seed(financePath,{schoolId,amount:12345,staffId:'staff001'});
 await enroll();
 const b=await basis(pupil);assert.deepEqual(b.evidence.editable,{name:'Invented Pupil',section:'A',studentNameNepali:'विद्यार्थी'});assert(!JSON.stringify(b).includes('private'));
 await assert.rejects(profiles.profileBasis(outsider,wrap('profileBasis',{scope,selection:pupil})),code('permission-denied'));
 const req=wrap('profileBasis',{scope,selection:pupil});await assert.rejects(profiles.profileBasis(admin,{...req,body:{scope,selection:{...pupil,id:'pupil_b'}}}),code('permission-denied'));
 await assert.rejects(profiles.profileBasis(admin,{...req,proof:{...req.proof,signature:'00'.repeat(64)}}),code('permission-denied'));
 await assert.rejects(basis(upper),code('permission-denied'));
 await assert.rejects(basis({...pupil,id:'unknown'}),code('permission-denied'));
 await assert.rejects(replay(draft(b,{section:'B'},false)),code('invalid-argument'));
 await assert.rejects(replay(draft(b,{rollNo:'5'})),code('invalid-argument'));
 const operation=draft(b,{name:'Renamed Pupil',studentNameNepali:'नयाँ नाम',section:'B'}),receipt=await replay(operation);
 assert.equal(receipt.result.manifestUpdated,true);assert.equal(receipt.result.publicationAllowed,false);
 assert.deepEqual(await read(studentPath),{...student,name:'Renamed Pupil',studentNameNepali:'नयाँ नाम',section:'B'});
 assert.deepEqual(await read(rosterPath),{...manifest,version:2,names:{...manifest.names,pupil_a:'Renamed Pupil'},lastRenamed:'pupil_a'});
 assert.deepEqual(await replay(operation),receipt);await assert.rejects(replay({...operation,payload:{...operation.payload,changes:{section:'C'}}}),code('aborted'));
 const staleDraft=draft(await basis(pupil),{section:'C'});await seed(studentPath,{...(await read(studentPath)),phone:'updated online'});await assert.rejects(replay(staleDraft),code('aborted'));assert.equal((await read(studentPath)).section,'B');
 const noop=await replay(draft(await basis(pupil),{section:'B'}));assert.equal(noop.result.unchanged,true);
 const sb=await basis(staff);assert(!JSON.stringify(sb).includes('linked@example.invalid'));assert(!JSON.stringify(sb).includes('private'));
 await assert.rejects(replay(draft(sb,{email:'new@example.invalid'})),code('invalid-argument'));
 const staffReceipt=await replay(draft(sb,{nameEnglish:'Renamed Teacher',nameNepali:'नयाँ शिक्षक',qualification:'M.Ed.',subject:'Science'}));assert.equal(staffReceipt.result.kind,'staff');
 assert.deepEqual(await read(staffPath),{...personnel,name:'Renamed Teacher',nameEnglish:'Renamed Teacher',nameEn:'Renamed Teacher',nameNepali:'नयाँ शिक्षक',qualification:'M.Ed.',subject:'Science'});
 assert.deepEqual(await read(financePath),{schoolId,amount:12345,staffId:'staff001'});
 const legacy={kind:'staff',id:'legacy'},legacyBefore=await read(base+'/staff/legacy');await assert.rejects(replay(draft(await basis(legacy),{subject:'Science'})),code('aborted'));assert.deepEqual(await read(base+'/staff/legacy'),legacyBefore);
 const beforeRenewal=draft(await basis(pupil),{section:'D'});await enroll({classId:'8',includeStaff:true},'renew');await replay(beforeRenewal);assert.equal((await read(studentPath)).section,'D');
 await enroll({classId:'9',includeStaff:false},'renew');
 const ub=await basis(upper);assert(!Object.hasOwn(ub.evidence.editable,'name'));await assert.rejects(replay(draft(ub,{name:'Other Name'})),code('invalid-argument'));
 await replay(draft(ub,{studentNameNepali:'माथिल्लो कक्षा'}));assert.equal((await read(base+'/students/pupil_c')).optionalSubject1,'Math');
 await assert.rejects(basis(staff),code('permission-denied'));
 const expire=draft(await basis(upper),{section:'E'});now+=60001;await assert.rejects(replay(expire),code('failed-precondition'));
 await enroll({classId:'9',includeStaff:false},'renew');await devices.revoke(admin,{scope,confirmed:true});await assert.rejects(replay(expire),code('permission-denied'));
 device=makeDevice();await enroll({classId:'9',includeStaff:false});await assert.rejects(replay(expire),code('permission-denied'));
 const current=draft(await basis(upper),{section:'F'});await seed(base+'/members/'+uid,{schoolId,uid,role:'viewer',active:true});await assert.rejects(replay(current),code('permission-denied'));
 console.log('PASS profile edit with original V47 Rules, exact device proof/expiry/revoke, safe student+named roster, staff aliases, unrelated records unchanged, conflict, no-op and idempotency ('+(pool?'PostgreSQL':'memory')+')');
}finally{await pool?.end();}
