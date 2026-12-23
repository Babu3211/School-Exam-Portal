import assert from 'node:assert/strict';
import {letterHtml,letterDocx,pagesPdf,schoolLines,LETTER_COLUMNS} from './bank-letter.mjs';
import {bsToday} from './bs-today.mjs';
import {todayAssessmentDate2083} from './assessment-date-2083.mjs';
import {emptyBook,cleanBook} from './salary-book-store.mjs';

const school={name:'परीक्षण विद्यालय',nameEn:'Test & School',address:'काठमाडौं',addressEn:'Kathmandu',estd:'२०४६',principal:'राम',accountOfficer:'सीता'};
const letter={school,refNo:'२०८३/०८४',dispatchNo:'५',date:'२०८३/०६/३०',bankName:'परीक्षण <बैंक>',bankPlace:'शाखा',period:'साउन',cheque:'77',schoolCode:'11111111',total:'100.00',words:'एक सय',rows:[[1,'राम थापा','0012','100.00','']]};
assert.deepEqual(schoolLines(school).map(([k])=>k),['nameEn','name','addressEn','address']);
// The same text in both fields is written once; an empty field leaves no empty line.
assert.deepEqual(schoolLines({name:'A',nameEn:'A',address:'',addressEn:'B'}),[['nameEn','A'],['addressEn','B']]);
assert.equal(cleanBook({...emptyBook('२०८३/०८४'),school}).school.addressEn,'Kathmandu');assert.equal(cleanBook({...emptyBook('२०८३/०८४'),school}).school.estd,'२०४६');

const html=letterHtml(letter,'data:image/png;base64,AA==');for(const v of ['src="data:image/png;base64,AA=="','Estd. 2046 B.S.','School Code: 11111111','चेक नं. <b>77</b>','अक्षरेपी रु. एक सय'])assert.ok(html.includes(v),v);
assert.ok(!letterHtml(letter).includes('<img')&&html.includes('परीक्षण &lt;बैंक&gt;')&&html.includes('0012')&&!html.includes('undefined'));

const logo={bytes:Uint8Array.of(0x89,0x50,0x4e,0x47,0xff,0xfe),width:200,height:100};
for(const l of [logo,null]){
 const blob=letterDocx(letter,l),bytes=Buffer.from(await blob.arrayBuffer()),files={};
 for(let at=0;bytes.readUInt32LE(at)===0x04034b50;){const size=bytes.readUInt32LE(at+18),n=bytes.readUInt16LE(at+26),name=bytes.toString('utf8',at+30,at+30+n);files[name]=bytes.subarray(at+30+n,at+30+n+size);at+=30+n+size}
 assert.equal(blob.type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 const doc=files['word/document.xml'].toString();
 for(const v of ['परीक्षण विद्यालय','Test &amp; School','काठमाडौं','Kathmandu','परीक्षण &lt;बैंक&gt;','0012',...LETTER_COLUMNS])assert.ok(doc.includes(v),v);
 // The picture goes in byte for byte; without a logo nothing refers to one.
 assert.equal(!!files['word/media/logo.png'],!!l);assert.equal(doc.includes('r:embed'),!!l);if(l)assert.deepEqual([...files['word/media/logo.png']],[...logo.bytes]);
}
const page={blob:new Blob([Uint8Array.of(0xff,0xd8,0xff,0xd9)]),width:10,height:14},pdf=Buffer.from(await (await pagesPdf([page,page])).arrayBuffer()).toString('latin1');
assert.ok(pdf.startsWith('%PDF-1.4')&&pdf.includes('/Count 2>>')&&pdf.endsWith('%%EOF\n'));
const xref=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(xref,xref+4),'xref');
for(const [i,o] of [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].entries())assert.ok(pdf.slice(Number(o[1])).startsWith((i+1)+' 0 obj'));
// Today in Nepal, in Bikram Sambat; the day changes at midnight in Kathmandu, and no year is guessed.
for(const [at,want] of [['2026-04-14T06:00:00Z','2083/01/01'],['2026-12-23T14:00:00Z','2083/09/08'],['2026-12-23T18:20:00Z','2083/09/09'],['2027-04-14T06:00:00Z','2084/01/01'],['2026-04-01T06:00:00Z',''],['2040-01-01T06:00:00Z','']])assert.equal(bsToday(new Date(at)),want,at);
for(let d=0;d<365;d++){const now=new Date(Date.UTC(2026,3,14+d,6));assert.equal(bsToday(now).replaceAll('/','-'),todayAssessmentDate2083(now))}
console.log('PASS bank letter: both languages, Word with logo, PDF');
