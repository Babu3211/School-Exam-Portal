import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classOutcomePatch,classThemePatch} from './primary-assessment-class-entry.mjs';
const d='2083-08-10',old={ratings:'2_4',date:'2083-08-08',rowDates:'2083-08-082083-08-092083-08-10',remarks:'one\n\nthree',revision:7};
const input={saved:old,slotCount:3,index:1,binary:false,values:'3',date:d,defaultDate:d};
assert.deepEqual(classOutcomePatch(input),{ratings:'234',date:old.date,rowDates:'2083-08-082083-08-102083-08-10',remarks:old.remarks,expectedRevision:7});
assert.equal(classOutcomePatch({...input,values:'_'}),null);
assert.equal(classOutcomePatch({...input,index:0,values:'2',date:'2083-08-08'}),null);
assert.throws(()=>classOutcomePatch({...input,index:0,values:'_'}),/does not erase/);
assert.throws(()=>classOutcomePatch({...input,date:'2083-99-99'}),/date/);
assert.deepEqual(classOutcomePatch({...input,saved:null}),{ratings:'_3_',date:d,rowDates:d.repeat(3),expectedRevision:0});
const binary={saved:{ratings:'10__0011',date:d,revision:4},slotCount:2,index:0,binary:true,values:'1001',date:d,defaultDate:d};
assert.equal(classOutcomePatch(binary).ratings,'10010011');
assert.throws(()=>classOutcomePatch({...binary,values:'_001'}),/does not erase/);
assert.equal(classOutcomePatch({...binary,saved:null,values:'____'}),null);
const html=readFileSync(new URL('./primary-assessment.html',import.meta.url),'utf8');
assert.match(html,/id="teacherEntryMode"><option value="class">All Students/);
assert.deepEqual(classThemePatch({saved:old,slotCount:3,binary:false,defaultDate:d,entries:[{index:0,values:'2',date:'2083-08-08'},{index:1,values:'3',date:d},{index:2,values:'4',date:'2083-08-10'}]}),{ratings:'234',date:old.date,rowDates:'2083-08-082083-08-102083-08-10',remarks:old.remarks,expectedRevision:7});
assert.equal(classThemePatch({saved:null,slotCount:2,binary:false,defaultDate:d,entries:[{index:0,values:'_',date:d},{index:1,values:'_',date:d}]}),null);
assert.deepEqual(classThemePatch({saved:null,slotCount:2,binary:false,defaultDate:d,entries:[{index:0,values:'2',date:d},{index:1,values:'4',date:'2083-08-11'}]}),{ratings:'24',date:d,rowDates:'2083-08-102083-08-11',expectedRevision:0});
assert.match(html,/id="teacherMatrixArea" hidden/);
assert.match(html,/id="teacherMatrixSave" type="button" disabled/);
console.log('PASS class outcome patch: preserve all unrelated ratings, dates, remarks, revision and binary zero; blank rows never write');

// A newly rated outcome uses today's selected default, not a placeholder date inherited from a different outcome.
assert.equal(classOutcomePatch({...input,date:'',defaultDate:'2083-08-12'}).rowDates,'2083-08-082083-08-122083-08-10');
assert.equal(classOutcomePatch({...input,index:0,values:'2',date:'',defaultDate:'2083-08-12'}),null);
