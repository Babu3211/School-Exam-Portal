import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WATERMARK,CERTIFICATE_KINDS,CERTIFICATE_DESIGNS,certificateDocument,certificateMarkup,certificateWording,designSize} from './certificate-designs.mjs';
import {studentCertificateData} from './certificate-make.mjs';
const logo='data:image/png;base64,iVBORw0KGgo=',school={name:'Namuna Secondary School',address:'Dhading-5',iemis:'300160003',logo};
const plain=w=>w.paragraphs.join(' ').replace(/<[^>]+>/g,'').replace(/\s+/g,' ');

// Every design, the earlier V47 one first, has the school's name and logo in the heading and the Grade Sheet's name watermark.
assert.ok(readFileSync(new URL('./iemis-grade-sheet-print-preview.mjs',import.meta.url),'utf8').includes(WATERMARK),'Same watermark as the Grade Sheet');
assert.equal(CERTIFICATE_DESIGNS[0].id,'original');assert.equal(CERTIFICATE_DESIGNS.length,9);
for(const d of CERTIFICATE_DESIGNS)for(const kind of Object.keys(CERTIFICATE_KINDS)){
 const html=certificateMarkup({design:d.id,kind,school,data:{name:'A'}}),at=html.indexOf('<header'),mark=html.slice(0,at),head=html.slice(at,html.indexOf('</header>'));
 assert.ok(head.includes(logo)&&head.includes(school.name),d.id);assert.equal(mark.split(school.name).length-1,960,d.id);
 assert.ok(html.includes(CERTIFICATE_KINDS[kind].replace('&','&amp;')));assert.doesNotMatch(html,/[\u0900-\u097f]/,'English only');
 assert.match(certificateDocument({design:d.id,kind,school,data:{}}),new RegExp('size:A4 '+(designSize(d.id)[0]===297?'landscape':'portrait')+';margin:0'));
}
// Only an embedded picture is a logo; typed text is never markup.
const unsafe=certificateMarkup({design:'table',kind:'both',school:{...school,name:'<i>x</i>',logo:'https://x.invalid/a.png'},data:{name:'<img src=x>',reason:'<b>r</b>'}});
assert.ok(!unsafe.includes('x.invalid')&&!unsafe.includes('<img')&&!unsafe.includes('<i>x')&&!unsafe.includes('<b>r'));

// Known facts are printed, unknown ones stay blank, and gender is never guessed.
const girl=plain(certificateWording({kind:'both',data:{name:'Sita',gender:'Female',father:'Ram',mother:'Gita',className:'10',status:'passed',dob:'2067/05/12',conduct:'good'}}));
assert.match(girl,/Sita, daughter of Mr\. Ram and Mrs\. Gita, .* passed Class 10\. .*her date of birth is 2067\/05\/12 B\.S\. .*her conduct was good\./);
const unknown=certificateWording({kind:'transfer',data:{name:'Hari'}});
assert.match(plain(unknown),/son\/daughter of Mr\./);assert.ok(unknown.paragraphs[0].includes('blank'));assert.doesNotMatch(plain(unknown),/conduct|GPA|passed/);
assert.doesNotMatch(plain(certificateWording({kind:'character',data:{conduct:'good'}})),/transfer/i);
assert.ok(certificateWording({kind:'character',data:{}}).paragraphs[2].includes('blank'),'No conduct is written unless chosen');

// Details held only in Nepali are reported, not spelled by guess.
const st=studentCertificateData({studentNameNepali:'सीता राई',name:'Sita Rai',fatherName:'राम राई',gender:'छात्रा',class:'9',dob:'२०६७/०५/१२'});
assert.deepEqual([st.data.name,st.data.father,st.data.gender,st.data.dob,st.nepali],['Sita Rai','','f','2067/05/12',['बाबुको नाम']]);
console.log('PASS certificates: nine English designs with name, logo and the Grade Sheet watermark; no guessed facts');
