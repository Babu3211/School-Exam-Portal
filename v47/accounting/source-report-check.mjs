import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {sourceReportReview,sourceReportWorkbook} from './source-report-review.mjs';
import {mountSourceReports} from './source-report-ui.mjs';
const scope={schoolId:'000000000',fiscalYear:'2083/84'};
const e=(draftId,date,debitPaisa,creditPaisa)=>({draftId,date,debitPaisa,creditPaisa});
const account=(accountId,name,type,entries)=>({accountId,name,type,entries,openingDebitPaisa:0,openingCreditPaisa:0,closingDebitPaisa:entries.reduce((n,e)=>n+e.debitPaisa,0),closingCreditPaisa:entries.reduce((n,e)=>n+e.creditPaisa,0)});
const projection={...scope,asOf:'2083-05-15',previewOnly:true,officialReport:false,postingAuthorized:false,ledger:[account('grant','Grant','income',[e('v1','2083-04-01',0,10000)]),account('salary','Salary','expense',[e('v2','2083-05-15',6000,0)])],summary:{incomePaisa:10000,expensePaisa:6000}};
const a={accountId:'grant',draftId:'v1',economicCode:'11111',fundingSource:'Synthetic federal',amountPaisa:4000,evidenceReference:'Test A'},b={...a,fundingSource:'Synthetic local',amountPaisa:6000},c={...a,accountId:'salary',draftId:'v2',economicCode:'21111',amountPaisa:6000};
const input={projection,allocations:[a,b,c],from:'2083-04',to:'2083-05'};
const r=sourceReportReview(input);assert.equal(r.complete,true);assert.deepEqual(r.totals,{income:10000,expense:6000,unallocatedIncome:0,unallocatedExpense:0});assert.equal(r.rows.length,3);
assert.throws(()=>sourceReportWorkbook({...input,allocations:[a]}));assert.throws(()=>sourceReportReview({...input,allocations:[a,a]}));assert.throws(()=>sourceReportReview({...input,allocations:[a,{...b,amountPaisa:6001}]}));assert.throws(()=>sourceReportReview({...input,allocations:[{...a,draftId:'missing'}]}));assert.throws(()=>sourceReportReview({...input,projection:{...projection,summary:{...projection.summary,incomePaisa:1}}}));
assert.ok(sourceReportWorkbook(input).blob.size>0);assert.ok(sourceReportWorkbook({...input,to:'2083-04'}).blob.size>0);
const dom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),w=dom.window,root=w.document.querySelector('main');let created=0;w.URL.createObjectURL=()=> 'blob:test-'+(++created);w.URL.revokeObjectURL=()=>{};
try{
 const ui=mountSourceReports(root,{scope,getProjection:()=>projection}),f=root.querySelector('form'),link=root.querySelector('a'),picker=f.querySelector('select');
 [...root.querySelectorAll('button')].find(b=>b.textContent==='विवरण हेर्नुहोस्').click();
 assert.equal(link.hidden,true);
 for(const v of [a,b,c]){picker.value=JSON.stringify([v.accountId,v.draftId]);for(const k of ['economicCode','fundingSource','evidenceReference'])f.elements.namedItem(k).value=v[k];f.elements.namedItem('amount').value=String(v.amountPaisa/100);f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));}
 assert.equal(link.hidden,false,root.textContent);link.addEventListener('click',e=>e.preventDefault());link.click();assert.equal(created,1);assert.equal(link.download,'preview-source-report.xlsx');
 ui.invalidate();assert.equal(link.hidden,true);assert.equal(link.hasAttribute('href'),false);assert.equal(picker.options.length,0);
 console.log('PASS source allocations, monthly/period totals, missing evidence, DOM and workbook');
}finally{dom.window.close();}
