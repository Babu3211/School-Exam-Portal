import assert from 'node:assert/strict';
import {CERTIFICATE_KINDS,CERTIFICATE_DESIGNS,certificateDocument,certificateMarkup,certificateWording,designSize} from './certificate-designs.mjs';
import {studentCertificateData} from './certificate-make.mjs';
const logo='data:image/png;base64,iVBORw0KGgo=',school={name:'श्री नमुना विद्यालय',address:'धादिङ-5',iemis:'300160003',logo};
const plain=w=>w.paragraphs.join(' ').replace(/<[^>]+>/g,'').replace(/\s+/g,' ');

// Every design carries the school's name and logo twice: heading and watermark.
for(const d of CERTIFICATE_DESIGNS)for(const kind of Object.keys(CERTIFICATE_KINDS))for(const lang of ['ne','en']){
 const html=certificateMarkup({design:d.id,kind,lang,school,data:{name:'क'}}),mark=html.match(/<div class="mark"[\s\S]*?<\/div>/)[0],head=html.match(/<header[\s\S]*?<\/header>/)[0];
 for(const part of [mark,head]){assert.ok(part.includes(logo),d.id);assert.ok(part.includes(school.name),d.id)}
 assert.ok(html.includes(CERTIFICATE_KINDS[kind][lang].replace('&','&amp;')));
 assert.match(certificateDocument({design:d.id,kind,lang,school,data:{}}),new RegExp('size:A4 '+(designSize(d.id)[0]===297?'landscape':'portrait')+';margin:0'));
}
// Only an embedded picture is a logo; typed text is never markup.
const unsafe=certificateMarkup({design:'table',kind:'both',lang:'en',school:{...school,name:'<i>x</i>',logo:'https://x.invalid/a.png'},data:{name:'<img src=x>',reason:'<b>r</b>'}});
assert.ok(!unsafe.includes('x.invalid')&&!unsafe.includes('<img')&&!unsafe.includes('<i>x')&&!unsafe.includes('<b>r'));

// Known facts are printed, unknown ones stay blank, and gender is never guessed.
const girl=certificateWording({kind:'both',lang:'ne',data:{name:'सीता',gender:'Female',father:'राम',mother:'गीता',className:'10',status:'passed',dob:'2067/05/12',conduct:'good'}});
assert.match(plain(girl),/श्री राम तथा श्रीमती गीता की छोरी सीता ले यस विद्यालयमा कक्षा १० उत्तीर्ण गरेको व्यहोरा/);assert.match(plain(girl),/वि\.सं\. २०६७\/०५\/१२ रहेको/);
const unknown=certificateWording({kind:'transfer',lang:'en',data:{name:'Hari'}});
assert.match(plain(unknown),/son\/daughter of Mr\./);assert.ok(unknown.paragraphs[0].includes('blank'));assert.doesNotMatch(plain(unknown),/conduct|GPA|passed/);
assert.doesNotMatch(plain(certificateWording({kind:'character',lang:'en',data:{conduct:'good'}})),/transfer/i);
assert.ok(certificateWording({kind:'character',lang:'ne',data:{}}).paragraphs[2].includes('blank'),'No conduct is written unless chosen');

// Names follow the certificate's language.
const st={name:'Sita Rai',fatherName:'Ram Rai',gender:'छात्रा',class:'9'};
assert.deepEqual([studentCertificateData(st,'ne').data.name,studentCertificateData(st,'ne').guessed,studentCertificateData(st,'en').data.name,studentCertificateData(st,'en').guessed],['सीता राई',true,'Sita Rai',false]);
assert.equal(studentCertificateData({...st,studentNameNepali:'सिता राई',fatherName:'राम राई'},'ne').guessed,false);
assert.equal(studentCertificateData({name:'सीता राई'},'en').data.name,'');assert.equal(studentCertificateData(st,'ne').data.gender,'f');
console.log('PASS certificates: eight designs with name, logo and watermark; no guessed facts');
