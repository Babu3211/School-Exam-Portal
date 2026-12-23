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
{
 const {memberDisplayNames,memberAccountLabel,readMemberDisplayNames}=await import('./teacher-staff-link.mjs');
 const sid='300160003',staff=[{id:'a',schoolId:sid,authUid:'uid-linked',nameEn:'Linked Staff'},{id:'b',schoolId:sid,name:'सीता राई',nameEn:'Sita Rai'},{id:'c',schoolId:sid,name:'गीता थापा'}];
 const role=(id,x)=>({id,uid:id,schoolId:sid,...x}),names=memberDisplayNames(staff,[
  role('uid-linked',{displayName:'Old Name'}),role('uid-b',{staffDocId:'b',displayName:'Old Spelling'}),role('uid-c',{staffDocId:'c'}),
  role('uid-gone',{staffDocId:'gone',displayName:' Ram Karki '}),role('uid-mail',{email:'t@example.invalid'}),role('uid-none',{}),
  role('uid-other-staff',{staffDocId:'a',displayName:'Own Name'}),{...role('uid-foreign',{displayName:'X'}),schoolId:'99999'},{...role('uid-mixed',{displayName:'X'}),uid:'other'}],sid);
 assert.deepEqual(Object.fromEntries(names),{'uid-linked':'Linked Staff','uid-b':'Sita Rai','uid-c':'गीता थापा','uid-gone':'Ram Karki','uid-mail':'t@example.invalid','uid-other-staff':'Own Name'});
 assert.equal(memberAccountLabel(names,'uid-b'),'Sita Rai');assert.equal(memberAccountLabel(names,'uid-unknown'),'नाम नजोडिएको खाता (…nknown)');
 assert.equal(memberAccountLabel(new Map([['aaaaaa1','Same'],['bbbbbb2','Same']]),'aaaaaa1'),'Same (…aaaaa1)');
 // Refused or missing role records must not hide the names Staff links already give.
 const snapshot=rows=>({docs:rows.map(({id,...d})=>({id,data:()=>d}))}),api={doc:()=>({}),collection:(_,...p)=>p.join('/'),query:(path,...c)=>path,limit:()=>0,orderBy:()=>0,startAfter:()=>0,getDocs:async path=>{if(path.endsWith('/staff'))return snapshot(staff);throw Error('denied')}};
 const read=await readMemberDisplayNames({db:{},api,actor:{uid:'admin-1',role:'school_admin',active:true,schoolId:sid},schoolId:sid,assertCurrent(){}});
 assert.deepEqual([...read.names],[['uid-linked','Linked Staff']]);assert.deepEqual([...read.staffNames],[...read.names]);
 console.log('PASS names of accounts moved from V46 come from their own role record');
}
