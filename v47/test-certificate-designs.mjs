import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WATERMARK,CERTIFICATE_KINDS,CERTIFICATE_DESIGNS,certificateDocument,certificateMarkup,certificateWording,designSize} from './certificate-designs.mjs';
import {studentCertificateData} from './certificate-make.mjs';
const logo='data:image/png;base64,iVBORw0KGgo=',school={name:'Namuna Secondary School',address:'Dhading-5',iemis:'300160003',logo};
const plain=w=>w.paragraphs.join(' ').replace(/<[^>]+>/g,'').replace(/\s+/g,' ');

// Every design, the school's Excel form first and the earlier V47 one kept, has the school's name and logo in the heading and the Grade Sheet's name watermark.
assert.ok(readFileSync(new URL('./iemis-grade-sheet-print-preview.mjs',import.meta.url),'utf8').includes(WATERMARK),'Same watermark as the Grade Sheet');
assert.deepEqual(CERTIFICATE_DESIGNS.slice(0,2).map(d=>d.id),['excel','original']);assert.equal(CERTIFICATE_DESIGNS.length,10);
for(const d of CERTIFICATE_DESIGNS)for(const kind of Object.keys(CERTIFICATE_KINDS)){
 const html=certificateMarkup({design:d.id,kind,school,data:{name:'A'}}),at=html.indexOf('<header'),mark=html.slice(0,at),head=html.slice(at,html.indexOf('</header>'));
 assert.ok(head.includes(logo)&&head.includes(school.name),d.id);assert.equal(mark.split(school.name).length-1,960,d.id);
 assert.ok(html.includes(CERTIFICATE_KINDS[kind].replace('&','&amp;')));assert.doesNotMatch(html,/[\u0900-\u097f]/,'English only');
 assert.match(certificateDocument({design:d.id,kind,school,data:{}}),new RegExp('size:A4 '+(designSize(d.id)[0]===297?'landscape':'portrait')+';margin:0'));
}
// Only an embedded picture is a logo; typed text is never markup.
const unsafe=certificateMarkup({design:'table',kind:'both',school:{...school,name:'<i>x</i>',logo:'https://x.invalid/a.png'},data:{name:'<img src=x>',exam:'<b>r</b>'}});
assert.ok(!unsafe.includes('x.invalid')&&!unsafe.includes('<img')&&!unsafe.includes('<i>x')&&!unsafe.includes('<b>r'));

// The wording is that of the CHARACTER sheet in the school's Excel file.
const full={name:'Sita Rai',gender:'Female',father:'Mr. Ram Rai',mother:'Gita Rai',address:'Dhading',className:'7',exam:'Annual Examination',year:'2080',yearAD:'2023',gpa:'3.2',dob:'2067/05/12',conduct:'satisfactory'};
const EXCEL='This is to certify that Miss Sita Rai daughter of Mr. Ram Rai and Mrs. Gita Rai a resident of Dhading was a bona fide student of this school. She has passed the Annual Examination of Grade 7 in the year of 2080 BS (2023 AD) with 3.2 GPA. Her conduct while at this school was satisfactory. Personally we know nothing against her moral character. Her date of birth according to the school record is: 2067/05/12 BS We wish her bright future.';
for(const kind of Object.keys(CERTIFICATE_KINDS))assert.equal(plain(certificateWording({kind,data:full})),EXCEL);
assert.match(plain(certificateWording({kind:'both',data:{...full,gender:'m'}})),/Mr\. Sita Rai son of .* He has passed .* His conduct .* against his moral .* We wish his bright future\./);
assert.deepEqual(certificateWording({kind:'both',data:full}).ids.map(x=>x[0]),['Registration No.','Symbol No.','Date of Issue']);
// Unknown facts stay blank, gender is never guessed, and a student who has not passed is not said to have.
const unknown=certificateWording({kind:'transfer',data:{name:'Hari'}});
assert.match(plain(unknown),/Mr\.\/Miss Hari son\/daughter of Mr\./);assert.equal(unknown.paragraphs.join('').split('blank').length-1,9);
const studying=plain(certificateWording({kind:'both',data:{...full,status:'studied'}}));assert.match(studying,/She was studying in Grade 7 in the year of 2080 BS/);assert.doesNotMatch(studying,/passed|GPA/);

// Details held only in Nepali are reported, not spelled by guess.
const st=studentCertificateData({studentNameNepali:'सीता राई',name:'Sita Rai',fatherName:'राम राई',gender:'छात्रा',class:'9',dob:'२०६७/०५/१२',nebRegNo:'८१२'});
assert.deepEqual([st.data.name,st.data.father,st.data.gender,st.data.dob,st.data.registration,st.nepali],['Sita Rai','','f','2067/05/12','812',['बाबुको नाम']]);
console.log('PASS certificates: ten English designs in the Excel wording, with name, logo and the Grade Sheet watermark; no guessed facts');
