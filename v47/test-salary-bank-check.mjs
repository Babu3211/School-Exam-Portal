import assert from 'node:assert/strict';
import {readBankSheetRows,compareBankRows} from './salary-bank-check.mjs';

const people=Array.from({length:19},(_,i)=>({id:'synthetic-'+i,name:'परीक्षण '+(i+1),nameEn:'Synthetic '+(i+1),account:'00000000000000'+String(i).padStart(2,'0')}));
const rows=[['परीक्षण तलब पत्र'],[''],['','क्र.स','शिक्षक कर्मचारीको नाम','','खाता न','जम्मा रकम रु']];
for(let i=0;i<19;i++)rows.push(['',i+1,people[i].name,'',people[i].account,'']);
rows.push(['','जम्मा','','','',100],['','अक्षरेपी रु','','','','']);
const parsed=readBankSheetRows(rows);
assert.equal(parsed.entries.length,19);
assert.equal(parsed.accountColumn,5);
assert.ok(compareBankRows(parsed.entries,people).every(x=>x.status==='MATCHED'));
const entries=parsed.entries.map(x=>({...x}));
entries[0].account='0000000000000001'; // one last-digit difference
entries[1].account='000000000000001'; // leading zero missing
entries[2].account='०००००००००००००००२';
entries[3].account='';
entries[4].name='Different name';
entries[5].account='1.23E+15';
const result=compareBankRows(entries,people);
assert.deepEqual(result.slice(0,6).map(x=>x.status),['NOT MATCHED','NOT MATCHED','MATCHED','SHEET ACCOUNT EMPTY','NAME NOT FOUND','CHECK FORMAT']);
assert.ok(!JSON.stringify(result).includes(people[0].account));
assert.equal(compareBankRows(entries,people,new Map([[entries[4].row,people[4].id]]))[4].status,'MATCHED');
assert.deepEqual(compareBankRows(entries,people,new Map([[entries[4].row,people[0].id]])).filter(x=>x.status==='DUPLICATE PERSON').length,2);
assert.equal(compareBankRows([entries[0]],[{...people[0],account:''}])[0].status,'PORTAL ACCOUNT EMPTY');
assert.equal(compareBankRows([entries[0]],[people[0],{...people[0],id:'synthetic-duplicate'}])[0].status,'AMBIGUOUS NAME');
assert.equal(compareBankRows([{row:1,name:'  SYNTHETIC   1 ',account:people[0].account}],people)[0].status,'MATCHED');
assert.throws(()=>readBankSheetRows([['name','salary']]),/शीर्षक/);
console.log('PASS 19 synthetic bank accounts, exact digits, missing/invalid values, name ambiguity and manual selection');

