import assert from 'node:assert/strict';
import {matchTeacherStaff,addLinkedTeacherMember,readTeacherStaffRoster} from './teacher-staff-link.mjs';
const schoolId='12345',actor={uid:'admin123',role:'school_admin',active:true,schoolId};
const row={row:2,name:'Teacher One',email:'one@example.invalid',password:'test-only-password'};
const staff={id:'staff1',schoolId,name:'Teacher One',position:'Teacher'};
const match=matchTeacherStaff([row],[staff],schoolId)[0];
assert.equal(match.status,'matched');assert.equal(match.staffId,'staff1');assert.ok(!('password' in match));
assert.equal(matchTeacherStaff([row],[],schoolId)[0].status,'unmatched');
assert.equal(matchTeacherStaff([row],[staff,{...staff,id:'staff2'}],schoolId)[0].status,'conflict');
assert.equal(matchTeacherStaff([row],[{...staff,email:'different@example.invalid'}],schoolId)[0].status,'conflict');
assert.equal(matchTeacherStaff([row],[{...staff,authUid:'existing123'}],schoolId)[0].status,'conflict');
assert.throws(()=>matchTeacherStaff([row],[{...staff,schoolId:'99999'}],schoolId));
assert.equal(matchTeacherStaff([row],[{...staff,email:'ONE@example.invalid'}],schoolId)[0].status,'matched');
assert.equal((await readTeacherStaffRoster({store:{schoolId,listPage:async()=>({records:[staff],hasMore:false})},assertCurrent:()=>{}})).length,1);
await assert.rejects(readTeacherStaffRoster({store:{schoolId,listPage:async()=>({records:[staff],hasMore:true,cursor:{id:'wrong'}})},assertCurrent:()=>{}}));
const writes=[];let current=staff;
const api={doc:(_db,path)=>path,runTransaction:async(_db,fn)=>fn({get:async path=>({exists:()=>path.includes('/staff/'),data:()=>current}),set:(ref,data)=>writes.push({ref,data}),update:(ref,data)=>writes.push({ref,data})})};
const args={db:{},api,actor,schoolId,uid:'teacher123',match,assertCurrent:()=>{}};
assert.deepEqual(await addLinkedTeacherMember(args),{uid:'teacher123',schoolId,role:'teacher',active:false});
assert.equal(writes.length,2);assert.deepEqual(writes[1].data,{email:row.email,authUid:'teacher123'});assert.ok(!JSON.stringify(writes).includes(row.password));
current={...staff,authUid:'other123'};writes.length=0;
await assert.rejects(addLinkedTeacherMember(args));assert.equal(writes.length,0);
await assert.rejects(addLinkedTeacherMember({...args,actor:{...actor,schoolId:'99999'}}));
console.log('Teacher Staff matching and atomic inactive membership link passed');

{
 const {verifiedMemberDisplayNames}=await import('./teacher-staff-link.mjs');
 const sid='300160003',r=(id,uid,name)=>({id,schoolId:sid,authUid:uid,nameEn:name});
 assert.deepEqual([...verifiedMemberDisplayNames([r('a','uid1','Synthetic A'),r('b','uid2','Synthetic B'),{id:'c',schoolId:sid,nameEn:'Unlinked'}],sid)],[['uid1','Synthetic A'],['uid2','Synthetic B']]);
 assert.equal(verifiedMemberDisplayNames([r('a','uid1','A'),r('b','uid1','B')],sid).size,0);
 assert.equal(verifiedMemberDisplayNames([r('a','uid1','A'),{...r('b','uid2','B'),firebaseUid:'uid1'}],sid).size,0);
 assert.throws(()=>verifiedMemberDisplayNames([{...r('a','uid1','A'),schoolId:'99999'}],sid));
 console.log('PASS exact UID Staff display labels and conflicts');
}
