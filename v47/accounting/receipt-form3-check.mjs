import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {receiptForm3Review,receiptForm3Workbook} from './receipt-form3-review.mjs';
import {mountReceiptControlReview} from './receipt-control-ui.mjs';
const scope={schoolId:'000000000',fiscalYear:'2083/84'};
const ev=(kind,from,to,reference)=>({kind,bookId:'B',date:'2083-04-01',from,to,person:'Synthetic cashier',reference});
const events=[ev('receive',1,5,'A'),ev('handover',1,5,'B'),ev('used',1,1,'C'),ev('spoiled',2,2,'D')];
const control={...scope,events};
const line={code:'11111',heading:'Synthetic income',purpose:'Sample',amountPaisa:10000,medium:'cash',instrument:''};
const receipt={serial:1,payer:'Synthetic payer',receiverRole:'Cashier',amountWords:'',pan:'',lines:[line]};
const input={control,receipts:[receipt]};
const r=receiptForm3Review(input);assert.equal(r.forms[0].rows[0].length,7);assert.equal(r.totalPaisa,10000);assert.equal(r.officialReceiptIssued,false);assert.deepEqual(r.unlinkedUsedSerials,[]);
assert.throws(()=>receiptForm3Review({control,receipts:[receipt,receipt]}));
for(const serial of [2,3,6])assert.throws(()=>receiptForm3Review({control,receipts:[{...receipt,serial}]}));
assert.throws(()=>receiptForm3Review({control,receipts:[{...receipt,lines:[line,line]}]}));
assert.throws(()=>receiptForm3Review({control,receipts:[{...receipt,lines:[{...line,medium:'bank'}]}]}));
assert.ok(receiptForm3Workbook(input,1).blob.size>0);
const dom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080'}),w=dom.window,root=w.document.querySelector('main');let n=0;w.URL.createObjectURL=()=> 'blob:test-'+(++n);w.URL.revokeObjectURL=()=>{};
try{
 const ui=mountReceiptControlReview(root,{fiscalYear:scope.fiscalYear}),[controlForm,receiptForm]=root.querySelectorAll('form');
 for(const e of events){for(const [k,v] of Object.entries(e))controlForm.elements.namedItem(k).value=String(v);controlForm.dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));}
 const picker=receiptForm.querySelector('select');assert.deepEqual([...picker.options].map(o=>o.value),['1']);
 const fields={payer:receipt.payer,receiverRole:receipt.receiverRole,amountWords:'',pan:'',code:line.code,heading:line.heading,purpose:line.purpose,amount:'100',medium:'cash',instrument:''};
 for(const [k,v] of Object.entries(fields))receiptForm.elements.namedItem(k).value=v;
 receiptForm.dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));
 const a=receiptForm.querySelector('a');assert.equal(a.hidden,false,root.textContent);
 a.addEventListener('click',e=>e.preventDefault());a.click();assert.match(a.download,/preview-form3-1/);assert.equal(n,1);
 ui.reset();assert.equal(picker.options.length,0);assert.equal(a.hidden,true);assert.equal(a.hasAttribute('href'),false);
 console.log('PASS receipt serial linkage, spoiled exclusion, duplicate rejection, Form 3 and reset/Excel');
}finally{dom.window.close();}
