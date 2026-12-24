import assert from 'node:assert/strict';
import {createVerifiedReads} from './verified-click-reads.mjs';
let clock=1000,server=0;const snap=path=>({ref:{path},exists:()=>true}),wrote=[];
const api={getDocFromServer:async ref=>{server++;return snap(ref.path)},setDoc:async()=>wrote.push('set'),runTransaction:async()=>wrote.push('tx'),doc:(...a)=>a};
const reads=createVerifiedReads({api,now:()=>clock}),school=snap('schools/1'),member=snap('schools/1/members/u'),get=path=>reads.api.getDocFromServer({path});
await get('schools/1');assert.equal(server,1,'nothing is shared before a verified click');
reads.grant([[school,2],[member,1]]);
assert.equal(await get('schools/1'),school);assert.equal(await get('schools/1/members/u'),member);assert.equal(await get('schools/1'),school);assert.equal(server,1);
await get('schools/1');await get('schools/1/members/u');assert.equal(server,3,'each answer is used a set number of times');
await get('schools/2');assert.equal(server,4,'another school is always read');
reads.grant([[school,2],[member,1]]);clock+=5000;await get('schools/1');assert.equal(server,5,'an old answer is not used');
for(const write of ['setDoc','runTransaction']){const n=server;reads.grant([[school,2]]);await reads.api[write]();await get('schools/1');assert.equal(server,n+1,'after '+write+' the server is asked again')}
assert.deepEqual(wrote,['set','tx']);
reads.grant([[school,2]]);reads.clear();const before=server;await get('schools/1');assert.equal(server,before+1);
reads.grant([[undefined,2]]);assert.equal(reads.api.doc,api.doc);
let writes=0;const told=createVerifiedReads({api,onWrite:()=>{writes++}});await told.api.getDocFromServer({path:'schools/1'});assert.equal(writes,0);await told.api.setDoc();assert.equal(writes,1,'a write is reported');
console.log('PASS a verified menu click shares its two reads with the opened page only');
