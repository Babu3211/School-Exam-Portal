import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {epfFile,citFile,tdsFile,bsDate,periodLastDate} from './fund-files.mjs';
import {calculateBook} from './salary-calc.mjs';
import {emptyBook,cleanBook,cleanStaff} from './salary-book-store.mjs';
const person=(name,o)=>cleanStaff({name,nameEn:name,rank:'मा. शि. तृ.',scale:48058,gradeRate:1602,gradeCount:3,epfPercent:20,bima:'Yes',bimaCard:'12KBI',appType:'स्थायी',epfNo:'564364',citNo:'001KBBC',citVal:5,citType:'percent',pan:'१२३४५६७८९',...o});
const book=cleanBook({...emptyBook('२०८३/०८४'),staff:[person('RAM THAPA'),person('SITA RAI',{epfNo:'679031',pan:'012345678',gender:'महिला'}),person('HARI KC',{appType:'करार',epfPercent:0,citVal:0,bima:'No'})]});
book.settings.epfOffice='4300107';assert.equal(cleanBook(book).settings.epfOffice,'4300107');assert.equal('epfOffice' in cleanBook(emptyBook()).settings,false);
const c=calculateBook(book),rows=c.included,at={fyKey:'2083-84',fromMonth:4,toMonth:6,schoolName:'TEST SCHOOL',officeCode:'४३००१०७',depositDate:'२०८३/०७/०५'};
// Dates: only days that exist; Mangsir and Magh 2083 have 29 days.
assert.deepEqual([bsDate('2083/9/5'),bsDate('२०८३.०८.३०'),bsDate('2083-13-01'),bsDate('आज'),bsDate('2082-04-32')],['2083-09-05','','','','2082-04-32']);
assert.deepEqual([6,8,10,2].map(m=>periodLastDate('2083-84',m)),['2083-06-30','2083-08-29','2083-10-29','2084-02-30']);
// Provident fund: cells B6 to B10, heading in row 15, people from row 16, PF number in column D.
const epf=epfFile(rows,at);assert.deepEqual(epf.problems,[]);
assert.deepEqual(epf.grid.slice(5,10).map(r=>r[1]),[4300107,c.totals.epfPeriod,8304,8306,20830705]);
assert.deepEqual(epf.grid[14],['Sno','Designation','Name','PF Number','','Total Fund Deducted','PF Deducted from Employee','PF Contribution by Employeer']);
assert.deepEqual([epf.grid[3][0],epf.grid[4][0]],['Phone No','Email Id']);assert.deepEqual(epf.grid[13],['A','B','C16','D16','E','F16','G','H']);assert.equal(epf.grid[15][3],564364);assert.equal(epf.grid[15][1],'Teacher');assert.equal(epf.count,2);for(const r of epf.grid.slice(15))assert.equal(Math.round((r[6]+r[7])*100),Math.round(r[5]*100));
assert.equal(epfFile(rows,{...at,fromMonth:1,toMonth:3}).grid[7][1],8401);
const bad=epfFile([{...rows[0],epfNo:''},rows[1],{...rows[1],nameEn:'TWIN'}],{...at,officeCode:'12',depositDate:'x'});assert.match(bad.problems.join(' '),/७ अङ्क.*दाखिला मिति.*RAM THAPA.*दोहोरिएका: TWIN/);
// A relief teacher who saves 10% of the own pay: nothing is added, and the whole deposit is the employee's.
const own=calculateBook(cleanBook({...book,staff:[person('MAYA RAI',{appType:'राहत',epfPercent:10,bima:'No',citVal:0})]})).included,ownFile=epfFile(own,at);
assert.equal(own[0].epfAdd,0);assert.equal(own[0].epfDedMonthly,Math.round(own[0].gradeInclusiveBasic*10)/100);assert.deepEqual(ownFile.grid[15].slice(5),[own[0].epfPeriod,own[0].epfPeriod,0]);
// CIT and teacher insurance share the Trust's template.
const cit=citFile(rows,'cit'),ins=citFile(rows,'insurance');
assert.deepEqual(cit.grid[0],['AC_NO','OLD_AC_NO','EMP_SERIAL_NO','AMOUNT','CUSTOMER_NAME']);assert.deepEqual([cit.count,cit.total,ins.total,ins.grid[1][0]],[2,c.totals.citPeriod,c.totals.insPeriod,'12KBI']);
assert.match(citFile([{...rows[0],citNo:''}],'cit').problems[0],/RAM THAPA/);
// Inland Revenue: PAN as a number, unless it starts with 0; an unusable PAN is left out and named.
const tds=tdsFile(rows,{date:'2083-06-30'});assert.deepEqual(tds.problems,[]);
{const twin=citFile([{...rows[0],citNo:' 001 kbb२ '},{...rows[1],citNo:'001KBB2'}],'cit');assert.equal(twin.grid[1][0],'001KBB2');assert.match(twin.problems.join(' '),/दोहोरिएका: SITA RAI/)}
assert.deepEqual(tds.grid[1],[123456789,'RAM THAPA','2083.06.30','BS',rows[0].taxableGross,rows[0].taxAmount,33]);assert.equal(tds.grid[2][0],'012345678');assert.equal(tds.total,c.totals.taxAmount);
const pans=tdsFile([{...rows[0],pan:''},{...rows[1],pan:'12'}],{date:'2083-08-30'});assert.equal(pans.grid[2][0],'');assert.match(pans.problems.join(' '),/भुक्तानी मिति.*नभएका: RAM THAPA.*९ अङ्कको नभएका: SITA RAI/);
// Above Rs 10 lakh a year too: one line a person, type 33; nobody without tax is listed.
const high=calculateBook(cleanBook({...book,staff:[person('GITA MAGAR',{scale:62466,gradeRate:2082,gradeCount:12,mahangi:5000}),person('SSF ONE',{appType:'निजी स्रोत',bima:'No',epfPercent:0,ssf:'Yes',ssfNo:'1',scale:20000,gradeCount:0,citVal:0})]})).included,split=tdsFile(high,{date:'2083-06-30'});
assert.equal(split.count,1);assert.deepEqual(split.grid.slice(1).map(r=>r.slice(4)),[[high[0].taxableGross,high[0].taxAmount,33]]);assert.ok(high[0].taxAmount>high[0].taxableGross*.01);
// Real .xls (compound file) and .xlsx (zip) bytes.
for(const [name,f] of Object.entries({epf,cit,ins,tds})){const b=Buffer.from(await f.blob().arrayBuffer());assert.equal(b.subarray(0,4).toString('hex'),f.extension==='xls'?'d0cf11e0':'504b0304');if(process.env.FUND_FILES_OUT)writeFileSync(process.env.FUND_FILES_OUT+'/'+name+'.'+f.extension,b)}
const page=readFileSync(new URL('./salary.html',import.meta.url),'utf8');for(const k of ['epf','insurance','cit','tds'])for(const id of ['File','Problems','Host'])assert.ok(page.includes('id="'+k+id+'"'));
console.log('PASS upload files: EPF, CIT, teacher insurance and IRD layouts, dates, missing numbers');
