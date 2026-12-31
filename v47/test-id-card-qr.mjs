// QR generation and layout regression test for V47 ID cards.
import assert from 'node:assert/strict';
import {idCardQrSvg} from './id-card-qr.mjs';
import {designsFor,idCardHtml} from './id-card-designs.mjs';

const student={id:'student-record-01',name:'विद्यार्थी परीक्षण',serial:'SMSS-2083-001',klass:'१० (A)',roll:'१',grade:'१० (A), रोल नं. १'};
const teacher={id:'staff-record-01',name:'शिक्षक परीक्षण',serial:'T-001',position:'माध्यमिक शिक्षक',subject:'गणित',working:true};
const school={name:'महादेवस्थान माध्यमिक विद्यालय',address:'धुनिवेशी-५, धादिङ',phone:'',email:''};
const qr=idCardQrSvg({'TYPE':'STUDENT','SCHOOL':school.name,'SCHOOL ID':'school-test','NAME':student.name,'ID':student.serial,'CLASS':student.klass,'ROLL':student.roll,'YEAR':'2083','VALID':'2083-12-30'});
assert.match(qr,/^<svg[\s>]/);
assert.match(qr,/<path[\s>]/);
assert.ok(qr.length>1000,'QR SVG should contain a generated matrix');
for(const d of designsFor(false)){
 const html=idCardHtml({design:d.id,person:student,school,valid:'२०८३-१२-३०',language:'ne',schoolId:'school-test',academicYear:'2083'});
 assert.match(html,/class="wallet-qr"/,d.id+' student QR wrapper');
 assert.match(html,/<svg[\s>]/,d.id+' student QR SVG');
}
for(const d of designsFor(true)){
 const html=idCardHtml({design:d.id,person:teacher,school,valid:'२०८३-१२-३०',language:'ne',teacher:true,schoolId:'school-test',academicYear:'2083'});
 assert.match(html,/class="wallet-qr"/,d.id+' teacher QR wrapper');
 assert.match(html,/<svg[\s>]/,d.id+' teacher QR SVG');
}
console.log('PASS: offline UTF-8 QR generation and all '+designsFor(false).length+' student / '+designsFor(true).length+' teacher ID card layouts.');
