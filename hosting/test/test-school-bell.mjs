import assert from 'node:assert/strict';
import {createSchoolBell} from '../school-bell.mjs';
import {validateBellSchedule} from '../../v47/school-bell-contract.mjs';
const sid='100000001', other='100000002', owner='owner', teacher='teacher', outsider='outsider';
const school=s=>({id:s,active:true}),member=(s,uid,role='school_admin')=>({schoolId:s,uid,role,active:true});
const records=new Map([
 ['schools/'+sid,school(sid)],['schools/'+other,school(other)],
 ['schools/'+sid+'/members/'+owner,member(sid,owner)],
 ['schools/'+sid+'/members/'+teacher,member(sid,teacher,'teacher')],
 ['schools/'+other+'/members/'+outsider,member(other,outsider)]
]);
const writes=[];
const storage={transaction:async (_readOnly,fn)=>fn({
 read:async paths=>new Map(paths.map(p=>[p,records.has(p)?{data:structuredClone(records.get(p))}:null])),
 write:async values=>{for(const [p,d] of values){assert.match(p,/^schools\/\d+\/school_bell_private\/controller$/);writes.push(p);records.set(p,structuredClone(d))}}
})};
let tick=1700000000000,serial=0;
const bell=createSchoolBell({storage,now:()=>tick,random:()=> (++serial).toString(16).padStart(64,'0')});
const call=(op,body={},uid=owner,schoolId=sid)=>bell['bell:'+op]({body:{schoolId,...body},user:async()=>uid?{uid}:null});
const fail=(p,code)=>assert.rejects(p,e=>e.code===code);
const row={label:'First period',time:'10:15',seconds:5,sound:'classic',days:[0,1,2,3,4,5]};
const schedule={enabled:true,entries:[row],holidays:['2027-01-15']};
assert.throws(()=>validateBellSchedule({...schedule,entries:[row,row]}),/share/);
assert.throws(()=>validateBellSchedule({...schedule,holidays:['2027-02-30']}),/valid Gregorian/);
assert.throws(()=>validateBellSchedule({...schedule,entries:[{...row,seconds:31}]}),/Check/);
assert.throws(()=>validateBellSchedule({...schedule,entries:[]}),/at least/);
assert.deepEqual(validateBellSchedule(schedule),schedule);
let v=await call('get');assert.equal(v.revision,0);assert.equal(v.schedule.enabled,false);assert.equal(v.paired,false);assert.equal(writes.length,0);
for(const uid of [teacher,outsider,null])await fail(call('get',{},uid),'permission-denied');
await fail(call('save',{revision:0,schedule},owner,other),'permission-denied');
await fail(call('pair',{revision:0},teacher),'permission-denied');
assert.equal(writes.length,0);
v=await call('save',{revision:0,schedule});assert.equal(v.revision,1);assert.deepEqual(v.schedule,schedule);
await fail(call('save',{revision:0,schedule}),'aborted');
await fail(call('save',{revision:1,schedule:{...schedule,entries:[row,row]}}),'invalid-argument');
v=await call('pair',{revision:1});const token=v.pairingCode;assert.match(token,/^[0-9a-f]{64}$/);assert.equal(v.revision,2);assert.equal(v.online,false);
const stored=records.get('schools/'+sid+'/school_bell_private/controller');assert.notEqual(stored.deviceHash,token);assert(!JSON.stringify(await call('get')).includes(stored.deviceHash));
await fail(call('poll',{deviceToken:token},null,other),'permission-denied');
await fail(call('poll',{deviceToken:'f'.repeat(64)},null),'permission-denied');
await fail(call('command',{command:{kind:'ring',seconds:5,sound:'classic'}}),'unavailable');
v=await call('poll',{deviceToken:token},null);assert.deepEqual(v.schedule,schedule);assert.equal(v.command,null);
v=await call('get');assert.equal(v.online,true);assert.equal(v.appliedRevision,null);
await call('poll',{deviceToken:token,appliedRevision:2},null);assert.equal((await call('get')).appliedRevision,2);
await fail(call('command',{command:{kind:'ring',seconds:100,sound:'classic'}}),'invalid-argument');
v=await call('command',{command:{kind:'ring',seconds:3,sound:'classic'}});const first=v.command;
await fail(call('command',{command:{kind:'ring',seconds:3,sound:'classic'}}),'aborted');
assert.equal((await call('poll',{deviceToken:token},null)).command.id,first.id);
await call('poll',{deviceToken:token,ack:{id:first.id,status:'started'}},null);
assert.equal((await call('poll',{deviceToken:token},null)).command,null);
assert.equal((await call('get')).ack.status,'started');
v=await call('command',{command:{kind:'ring',seconds:3,sound:'classic'}});
tick+=26000;assert.equal((await call('poll',{deviceToken:token},null)).command,null);
v=await call('command',{command:{kind:'ring',seconds:3,sound:'classic'}});v=await call('command',{command:{kind:'stop'}});assert.equal((await call('poll',{deviceToken:token},null)).command.kind,'stop');
tick+=70000;assert.equal((await call('get')).online,false);
await fail(call('command',{command:{kind:'stop'}}),'unavailable');
v=await call('pair',{revision:2});const replacement=v.pairingCode;assert.notEqual(replacement,token);
await fail(call('poll',{deviceToken:token},null),'permission-denied');
v=await call('poll',{deviceToken:replacement},null);assert.equal(v.command,null);
records.set('schools/'+sid,{id:sid,active:false});await fail(call('poll',{deviceToken:replacement},null),'permission-denied');await fail(call('get'),'permission-denied');
records.set('schools/'+sid,school(sid));
// An opted-in voice schedule is compatible with previously installed players.
const voiceSchedule={...schedule,entries:[{...row,sound:'voice-period1'}]};
v=await call('save',{revision:3,schedule:voiceSchedule});assert.equal(v.revision,4);
v=await call('poll',{deviceToken:replacement},null);assert.equal(v.schedule.entries[0].sound,'classic');assert.equal((await call('get')).schedule.entries[0].sound,'voice-period1');
await fail(call('command',{command:{kind:'ring',seconds:5,sound:'voice-period1'}}),'unavailable');
v=await call('poll',{deviceToken:replacement,voicePack:1,probe:true},null);assert.equal(v.schedule.entries[0].sound,'voice-period1');assert.equal((await call('get')).voicePack,0);
v=await call('poll',{deviceToken:replacement,voicePack:1},null);assert.equal((await call('get')).voicePack,1);
v=await call('command',{command:{kind:'ring',seconds:1,sound:'voice-period1'}});assert.equal(v.command.sound,'voice-period1');
assert.equal((await call('poll',{deviceToken:replacement,voicePack:1},null)).command.sound,'voice-period1');
// Both V1 and V2 remain functional. The admin can distinguish an old voice pack.
v=await call('poll',{deviceToken:replacement,voicePack:2,probe:true},null);assert.equal(v.schedule.entries[0].sound,'voice-period1');assert.equal((await call('get')).voicePack,1);
v=await call('poll',{deviceToken:replacement,voicePack:2},null);assert.equal(v.schedule.entries[0].sound,'voice-period1');assert.equal(v.command.sound,'voice-period1');assert.equal((await call('get')).voicePack,2);
assert.equal((await call('get')).revision,4);

assert.equal((await call('poll',{deviceToken:replacement},null)).command.sound,'classic');
v=await call('revoke',{revision:4});assert.equal(v.paired,false);assert.equal(v.schedule.enabled,false);await fail(call('poll',{deviceToken:replacement},null),'permission-denied');
assert.deepEqual(records.get('schools/'+other),school(other));assert.equal(records.has('schools/'+other+'/school_bell_private/controller'),false);
console.log('School Bell: schedule validation, school isolation, roles, pairing, revocation, stale commands, revision and heartbeat tests passed.');
