// The manual's forms with nothing written in them: the same headings, fixed lines and totals, with empty lines to fill by hand.
import {emptyAccountBook} from './accounts-store.mjs';
import {emptyStock} from './accounts-stock.mjs';
import {buildReport} from './accounts-reports.mjs';
import {REGISTER_FORMS,registerTable,registerSheet,budgetForm,salaryDemandForm} from './accounts-registers.mjs';

export const DOTS='........................';
const LINES=16;
// Forms made of fixed lines, and how many empty lines go above a total inside them.
const FIXED=Object.freeze({deposit_statement:0,balance_sheet:0,bankrec:4,budget:3,npsas:0,npsas_notes:2,npsas_budget:2,npsas_activity:6});
// Forms kept one sheet for each person or article: what stands above the table.
const ABOVE=Object.freeze({advance_ledger:['पेश्की पाउनेको नाम'],deposit_personal:['धरौटी राख्ने व्यक्ति / संस्थाको नाम','मूल्य अभिवृद्धि कर / स्थायी लेखा नं.'],
 stock_nonconsumable:['जिन्सी सामानको नाम','इकाई','स्पेसिफिकेशन','जिन्सी संकेत नं.','जिन्सी खाता पाना नं.'],stock_consumable:['जिन्सी सामानको नाम','इकाई','स्पेसिफिकेशन','जिन्सी संकेत नं.','जिन्सी खाता पाना नं.']});
const wipe=r=>r&&Object.assign(r.map(c=>c&&typeof c==='object'?'':c),{section:r.section,total:r.total});
const empty=(n,width)=>Array.from({length:n},()=>Array(width).fill(''));

export function blankReport(id,book){
 const none=emptyAccountBook(),bare={...none,school:book.school,heads:book.heads,banks:id==='bankrec'?[{id:'main',name:DOTS,branch:'',accountNo:DOTS}]:book.banks,budget:id==='budget'?book.budget:{}};
 const t=buildReport(id,{book:bare,vouchers:[],stock:emptyStock(),period:'year',statements:{}});
 if(id==='budget'&&t.headers.length<10){const more=10-t.headers.length;t.headers=[...t.headers,...Array(more).fill('खर्च उपशीर्षकको नाम — ................')];t.rows=t.rows.map(r=>Object.assign([...r,...Array(more).fill('')],{section:r.section,total:r.total}));t.foot=[...t.foot,...Array(more).fill('')]}
 const width=t.headers.length;let rows=t.rows.map(wipe);
 if(id in FIXED)rows=rows.flatMap(r=>FIXED[id]&&r.some(c=>/^जम्मा( निकासा| खर्च| आम्दानी)?$/.test(c))?[...empty(FIXED[id],width),r]:[r]);
 else{const totals=rows.filter(r=>r.total);rows=[...empty(LINES,width),...totals];if(ABOVE[id])rows.unshift(Object.assign([ABOVE[id].map(x=>x+': '+DOTS).join('  '),...Array(width-1).fill('')],{section:true}))}
 return {...t,rows,foot:t.foot&&wipe(t.foot).map(c=>/%$/.test(c)?'':c),note:'',period:t.period==='पूरा आर्थिक वर्ष'&&id.endsWith('_year')||['budget','balance_sheet','trial'].includes(id)?'':'अवधि: '+DOTS};
}
export function blankRegister(id,book){
 const f=REGISTER_FORMS[id],t=id==='f1'?budgetForm({...emptyAccountBook(),heads:book.heads}):id==='f2'?salaryDemandForm({included:[]},0):registerTable(id,[]);
 const width=t.headers.length,sums=id==='f1'?wipe(t.foot):id==='f2'?['','जम्मा',...Array(width-2).fill('')]:f.cols.some(c=>c.type==='money')?['जम्मा',...Array(width-1).fill('')]:null;
 return {...t,rows:empty(LINES,width),foot:sums,note:f?.note&&f.sign?f.note:'',sign:f?.sign??t.sign};
}
// A form that prints as its own sheet or letter; null when it is a plain table.
export const blankSheet=(id,fy)=>REGISTER_FORMS[id]?.doc?registerSheet(id,[{}],0,{fy,blank:DOTS,lines:12}):null;
