import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalBsDate,classLabel,classOfV46Name,countStatuses,attendanceCsv,attendancePrintHtml} from './v46-attendance-page.mjs';
assert.equal(normalBsDate('२०८३-९-९'),'2083-09-09');assert.equal(normalBsDate(' 2083/9/10 '),'2083-09-10');assert.equal(normalBsDate('2083-09'),'');
assert.equal(classLabel('8'),'Class 8');assert.equal(classLabel('ECD'),'ECD');
assert.deepEqual(['Class 8','कक्षा ८','8','ecd','LKG','other'].map(classOfV46Name),['8','8','8','ECD','LKG','']);
assert.deepEqual(countStatuses(['present','absent','leave','present','']),{total:5,present:2,absent:1,leave:1});
assert.equal(attendanceCsv([['नाम','x"y'],['=1+1',2]]),'\ufeff"नाम","x""y"\r\n"\'=1+1","2"');
const html=attendancePrintHtml({school:'A<b>',address:'',title:'T',headers:['H'],rows:[['<script>']]});
assert.ok(html.includes('A&lt;b&gt;')&&html.includes('&lt;script&gt;')&&!html.includes('<script>'));
// Saving goes only through the existing services; this page never writes a record by itself.
const page=readFileSync(new URL('./v46-attendance-page.mjs',import.meta.url),'utf8');
assert.doesNotMatch(page,/setDoc|updateDoc|deleteDoc|writeBatch|runTransaction/);
console.log('PASS V46 attendance page: dates, classes, totals, CSV and print text');
