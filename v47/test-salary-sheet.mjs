import assert from 'node:assert/strict';
import {SHEET_COLUMNS,cleanSheet,defaultKeys,sheetKeys,sheetSigns,emptyColumns,hiddenAmounts,sheetTable,signsHtml,sheetExcel} from './salary-sheet.mjs';
import {calculateBook,money} from './salary-calc.mjs';
import {emptyBook,cleanBook,cleanStaff} from './salary-book-store.mjs';

const person=(name,o)=>cleanStaff({name,rank:'मा. शि. तृ.',scale:48058,gradeRate:1602,gradeCount:3,epfPercent:20,bima:'Yes',appType:'स्थायी',account:'0012',...o});
const book=cleanBook({...emptyBook('२०८३/०८४'),staff:[person('राम <थापा>',{ht:2500,incentive:4805.8}),person('सीता राई',{advanceDed:100})]}),c=calculateBook(book),rows=c.included;
// The usual sheet: every column of the earlier system in its order, with the same totals as the calculation.
const html=sheetTable(rows,undefined,'festival'),cells=h=>[...h.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map(m=>m[1]);
assert.deepEqual(cells(html.split('</thead>')[0]),['क्र.सं.','नाम थर','दर्जा','तलब स्केल','ग्रेड','ग्रेड रकम','जम्मा','थप रकम','महँगी','प्र.अ.','स्थानीय','प्रोत्साहन','मासिक कुल','१ महिना कट्टी','अवधि कट्टी','चाडपर्व','कर सहित','सा.सु. कर','पेश्की','खुद पाउने','हस्ताक्षर','क.सं.को.','बिमा','प्रोत्साहन','क.सं.को.','ना.ल.को','बिमा','क.सं.को.','ना.ल.को','बिमा','जम्मा']);
const foot=html.split('<tfoot>')[1];assert.ok(foot.includes('colspan="14"'));for(const k of ['epfPeriod','periodTotalDed','festivalAllowance','taxableGross','taxAmount','advanceDed','netPayable'])assert.ok(foot.includes(money(c.totals[k])),k);
assert.ok(html.includes('राम &lt;थापा&gt;')&&sheetTable(rows,undefined,'dress').includes('>पोशाक<'));
assert.deepEqual(sheetExcel(rows).headers,['SN','नाम','दर्जा','तलब स्केल','ग्रेड','ग्रेड रकम','जम्मा','क.सं.को थप','बिमा थप','प्रोत्साहन थप','महँगी','प्र.अ.','स्थानीय','प्रोत्साहन भत्ता','मासिक कुल','क.सं.को (१ महिना)','ना.ल.को (१ महिना)','बिमा (१ महिना)','क.सं.को अवधि','ना.ल.को अवधि','बिमा अवधि','जम्मा कट्टी','चाडपर्व/पोशाक','कर सहित','सा.सु. कर','पेश्की','खुद']);
// Every choice of columns gives rows and headings of the same width, and the net amount always stays.
const width=h=>[...h.matchAll(/<t[dh]((?: [^>]*)?)>/g)].reduce((a,m)=>a+Number(/colspan="(\d+)"/.exec(m[1])?.[1]??1),0);
for(let i=0;i<300;i++){const sheet=cleanSheet({columns:SHEET_COLUMNS.filter(()=>Math.random()<.5).map(x=>x.k)}),t=sheetTable(rows,sheet),n=sheetKeys(sheet).length+2;
 assert.ok(t.includes('खुद पाउने'));assert.equal(width(t.split('</thead>')[0].split('</tr>')[0]),n);assert.equal(width(t.split('<tbody>')[1].split('</tr>')[0]),n);assert.equal(width(t.split('<tfoot>')[1]),n);
 const e=sheetExcel(rows,sheet);assert.ok(e.rows.every(r=>r.length===e.headers.length))}
// Hiding a column that holds money is reported; one that is empty for everybody is found.
const without=cleanSheet({columns:defaultKeys().filter(k=>k!=='advanceDed')});assert.deepEqual(hiddenAmounts(rows,without).map(x=>x.k),['advanceDed']);assert.deepEqual(hiddenAmounts(rows),[]);
assert.deepEqual(emptyColumns(rows),['local','citDedMonthly','citPeriod']);
// The usual sheet is not stored; a choice is kept with the book, and signs are written safely.
assert.equal(cleanSheet({columns:defaultKeys(),signs:['तयार गर्ने','लेखापाल','प्रधानाध्यापक','']}),null);assert.equal(book.settings.sheet,undefined);
const kept=cleanBook({...book,settings:{...book.settings,sheet:{columns:['scale','nonsense'],signs:['<b>','अध्यक्ष']}}}).settings.sheet;assert.deepEqual(kept,{columns:['scale','netPayable'],signs:['<b>','अध्यक्ष']});
assert.ok(signsHtml(kept).includes('&lt;b&gt;')&&sheetSigns().length===3);
console.log('PASS salary sheet: usual columns and totals, chosen columns, signatures, Excel');
