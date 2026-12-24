// A ledger names a student by S.N., name and one number: the symbol number, or the roll number without one.
import assert from 'node:assert/strict';
import {v46LedgerIdentity,v46StudentIdentity} from './v46-ledger-layout.mjs';
import {wallResultRows} from './report-print.mjs';
assert.deepEqual(v46LedgerIdentity(),['S.N.','Student Name','Roll / Symbol No.']);
const st={nameEnglish:'A B',rollNo:7,fatherName:'F',motherName:'M',dob:'2070-01-01'};
assert.deepEqual(v46StudentIdentity(st,0),[1,'A B','7']);assert.deepEqual(v46StudentIdentity({...st,symbolNo:'0012A'},4),[5,'A B','0012A']);
assert.deepEqual(wallResultRows({students:[{id:'x',...st}],summary:{rows:[]}}).map(r=>[r.name,r.roll,r.symbol]),[['A B','7',false]]);
console.log('PASS ledger columns: S.N., name, roll or symbol; no parents, birth date or school columns');
