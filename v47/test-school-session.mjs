import assert from 'node:assert/strict';
import {resolveSchoolSession} from './school-session.mjs';
const membership={schoolId:'12345678',role:'viewer',active:true};
assert.deepEqual(resolveSchoolSession({schoolId:'12345678',membership,schoolActive:true}),{schoolId:'12345678',role:'viewer',canRead:true,canManage:false});
assert.equal(resolveSchoolSession({schoolId:'87654321',membership,schoolActive:true}).canRead,false);
assert.equal(resolveSchoolSession({schoolId:'12345678',membership,schoolActive:false}).canRead,false);
assert.equal(resolveSchoolSession({schoolId:'12345678',isSuperAdmin:true}).canManage,true);
console.log('V47 session resolution tests passed');

import {schoolRouteHint} from './school-paths.mjs';
const schoolStorage={getItem:key=>key==='smss-v47-dashboard-school'?'12345678':null};
assert.equal(schoolRouteHint('',schoolStorage),'12345678');
assert.equal(schoolRouteHint('?schoolId=87654321',schoolStorage),'87654321');
assert.equal(schoolRouteHint('?schoolId=bad',schoolStorage),'bad');
assert.equal(schoolRouteHint('?schoolId=',schoolStorage),'');
assert.equal(schoolRouteHint('',{getItem:()=> 'invalid'}),null);
assert.equal(schoolRouteHint('',{getItem:()=>{throw Error('Storage unavailable')}}),null);
assert.equal(schoolRouteHint('',null),null);
console.log('PASS same-tab school route hint; explicit scope never falls back, no authority granted');
