import assert from 'node:assert/strict';
import {assertAcademicWritesOpen} from './server-academic-write-fence.mjs';
for(const value of [{},{academicWriteFrozen:false}])assert.doesNotThrow(()=>assertAcademicWritesOpen(value));
for(const value of [null,undefined,[],{academicWriteFrozen:true},{academicWriteFrozen:null},{academicWriteFrozen:'false'},{academicWriteFrozen:0}])assert.throws(()=>assertAcademicWritesOpen(value),/maintenance/);
console.log('PASS trusted academic maintenance guard accepts only absent/false and blocks malformed flags');
