// Invented school records only; exercise actual V47 Rules and private device state.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,verify,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {pgStorage,prepareDatabase} from '../pg-storage.mjs';
import {encode} from '../values.mjs';
import {createExperimentalOfflineDevices,privateDevicePath} from '../offline-device-server.mjs';
import {DEVICE_REQUEST,checkedGrant,textBytes,asHex,fromHex} from '../offline-device-contract.mjs';
const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8'),schoolId='999990097',base='schools/'+schoolId,uid='invented_device_admin',teacherUid='invented_device_teacher';
const user=uid=>({auth:{uid,token:{sub:uid,email:uid+'@example.invalid',email_verified:true}}}),admin=user(uid),teacher=user(teacherUid),boss={unrestricted:true,auth:null};
const scope=u=>({schoolId,uid:u.auth.uid});
let pool,storage,now=Date.now();
if(process.env.SMSS_OFFLINE_TEST_PG==='1'){
 const pg=createRequire(import.meta.url)('pg');pool=new pg.Pool({host:'127.0.0.1',port:5432,user:'postgres',password:'postgres',database:'smss_offline_ci',max:6});await prepareDatabase(pool);storage=pgStorage(pool);
}else storage=memoryStorage();
const backend=createBackend({rules,storage,now:()=>now}),seed=(path,data)=>backend.commit(boss,[{op:'set',path,data:encode(data)}]);
const keyPair=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'}),serverKey=keyPair(),opts={storage,rules,signingKey:serverKey.privateKey,allowSchool:s=>s===schoolId,now:()=>now,grantTtlMs:60000},devices=createExperimentalOfflineDevices(opts);
const device=()=>{const pair=keyPair();return {...pair,deviceId:randomUUID(),point:asHex(pair.publicKey.export({type:'spki',format:'der'}).subarray(-65))};};
const d=device(),teacherDevice=device(),other=device(),code=x=>e=>e?.code===x;
const signed=(u,d,action='enroll',selection={classId:'8',includeStaff:true})=>{
 const body={schema:DEVICE_REQUEST,action,scope:scope(u),deviceId:d.deviceId,publicKey:d.point,selection,issuedAt:++now,nonce:randomUUID()};
 return {...body,proof:asHex(sign('sha256',textBytes(body),{key:d.privateKey,dsaEncoding:'ieee-p1363'}))};
};
const school=()=>seed(base,{id:schoolId,active:true,rosterManifestMode:'ready',name:'Invented School',iemisCode:schoolId});
const member=(u,role,active=true)=>seed(base+'/members/'+u,{schoolId,uid:u,role,active});
const duty=active=>seed(base+'/teacher_assignments/'+schoolId+':'+teacherUid+':8:math',{schoolId,uid:teacherUid,classId:'8',subjectId:'math',active});
try{
 await school();await member(uid,'school_admin');await member(teacherUid,'teacher');await member('invented_viewer','viewer');
 await seed(base+'/class_roster_manifests/8',{schoolId,classId:'8',version:1,ids:['pupil_a','pupil_b']});
 await seed(base+'/class_roster_manifests/9',{schoolId,classId:'9',version:1,ids:['pupil_c']});
 for(const [id,cls] of [['pupil_a','8'],['pupil_b','8'],['pupil_c','9']])await seed(base+'/students/'+id,{schoolId,class:cls,name:'Invented '+id,rollNo:'1',phone:'sensitive_phone',guardianName:'sensitive_guardian',permanentAddress:'sensitive_address',active:true});
 await seed(base+'/staff/staff_a',{schoolId,name:'Invented Teacher',position:'Teacher',subject:'Math',status:'Active',email:'sensitive_email',phone:'sensitive_phone',authUid:'sensitive_uid'});
 await seed(base+'/subjects/math',{schoolId,class:'8',name:'Math',active:true});await duty(true);
 const req=signed(admin,d),g=await devices.issue(admin,req),body=checkedGrant(g);
 assert(verify('sha256',textBytes(body),{key:serverKey.publicKey,dsaEncoding:'ieee-p1363'},fromHex(g.signature,64)));
 const webKey=await crypto.subtle.importKey('raw',fromHex(devices.publicKey,65),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 assert(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},webKey,fromHex(g.signature,64),textBytes(body)));
 assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},webKey,fromHex(g.signature,64),textBytes({...body,role:'teacher'})),false);
 assert.equal(g.students.length,2);assert.equal(g.staff.length,1);assert(!JSON.stringify(g).includes('sensitive_'));assert.equal(g.role,'school_admin');
 await assert.rejects(devices.issue(admin,req),code('aborted')); // one signed request only
 await assert.rejects(devices.issue(teacher,signed(admin,d)),code('permission-denied'));
 await assert.rejects(devices.issue(admin,{...signed(admin,d,'renew'),selection:{classId:'9',includeStaff:true}}),code('permission-denied'));
 await assert.rejects(devices.issue(admin,signed(admin,other)),code('failed-precondition'));
 await assert.rejects(backend.get(admin,[privateDevicePath(scope(admin))]),code('invalid-argument'));
 await assert.rejects(backend.commit(admin,[{op:'set',path:privateDevicePath(scope(admin)),data:encode({active:false})}]),code('invalid-argument'));
 const next=await devices.issue(admin,signed(admin,d,'renew',{classId:'9',includeStaff:false}));assert.equal(next.serial,2);assert.deepEqual(next.students.map(x=>x.id),['pupil_c']);assert.equal(next.staff.length,0);
 const expiry=signed(admin,d,'renew');now+=300001;await assert.rejects(devices.issue(admin,expiry),code('failed-precondition'));
 const t=await devices.issue(teacher,signed(teacher,teacherDevice,'enroll',{classId:'8',includeStaff:false}));assert.equal(t.role,'teacher');assert.equal(t.staff.length,0);
 await assert.rejects(devices.issue(teacher,signed(teacher,teacherDevice,'renew',{classId:'9',includeStaff:false})),code('permission-denied'));
 await assert.rejects(devices.issue(teacher,signed(teacher,teacherDevice,'renew',{classId:'8',includeStaff:true})),code('permission-denied'));
 await duty(false);await assert.rejects(devices.issue(teacher,signed(teacher,teacherDevice,'renew',{classId:'8',includeStaff:false})),code('permission-denied'));await duty(true);
 await member(teacherUid,'viewer');await assert.rejects(devices.issue(teacher,signed(teacher,teacherDevice,'renew',{classId:'8',includeStaff:false})),code('permission-denied'));
 await assert.rejects(devices.issue(user('invented_viewer'),signed(user('invented_viewer'),device(),'enroll',{classId:'8',includeStaff:false})),code('permission-denied'));
 const oldRequest=signed(admin,d,'renew');now+=5;
 assert.deepEqual(await devices.revoke(admin,{scope:scope(admin),confirmed:true}),{revoked:true});
 await assert.rejects(devices.issue(admin,oldRequest),code('permission-denied'));
 await assert.rejects(devices.issue(admin,signed(admin,d)),code('permission-denied'));
 const replacement=await devices.issue(admin,signed(admin,other));assert.equal(replacement.serial,3);
 await member(uid,'school_admin',false);await assert.rejects(devices.issue(admin,signed(admin,other,'renew')),code('permission-denied'));
 assert.deepEqual(await devices.revoke(admin,{scope:scope(admin),confirmed:true}),{revoked:true});
 console.log('PASS device scope, signed proof, one active device, renewal, revoke, replay/role/assignment rejection, private record, minimal student/staff snapshot ('+(pool?'PostgreSQL':'memory')+')');
}finally{await pool?.end();}
