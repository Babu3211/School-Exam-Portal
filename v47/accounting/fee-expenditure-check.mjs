import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {feeRegisterReview,feeRegisterWorkbook,expenditureReview,expenditureWorkbook} from './fee-expenditure-review.mjs';
import {mountFeeExpenditure} from './fee-expenditure-ui.mjs';
const scope={schoolId:'000000000',fiscalYear:'2083/84'};
const student={id:'S',roll:'1',name:'Synthetic'},receipt={studentId:'S',month:'2083-04',reference:'R',amountPaisa:5000};
const fee={...scope,className:'9',permissionReference:'Synthetic authority',students:[student],receipts:[receipt]};
const f=feeRegisterReview(fee);assert.equal(f.headers.length,14);assert.equal(f.rows[0][5],50);assert.equal(f.feeLegalityVerified,false);
assert.throws(()=>feeRegisterReview({...fee,receipts:[receipt,receipt]}));
assert.throws(()=>feeRegisterReview({...fee,receipts:[{...receipt,month:'2083-01'}]}));
assert.throws(()=>feeRegisterReview({...fee,permissionReference:''}));
assert.throws(()=>feeRegisterReview({...fee,receipts:[{...receipt,studentId:'unknown'}]}));
assert.ok(feeRegisterWorkbook(fee).blob.size>0);
const line={code:'21111',name:'Synthetic heading',approvedPaisa:100000,releasePaisa:50000,previousPaisa:10000,currentPaisa:20000,advancePaisa:5000,evidenceReference:'Synthetic budget ledger'};
const expense={...scope,month:'2083-05',subheading:'01',subheadingName:'Synthetic budget',lines:[line]};
const r=expenditureReview(expense);assert.equal(r.headers.length,10);assert.equal(r.items[0].gross,30000);assert.equal(r.items[0].net,25000);assert.equal(r.items[0].balance,75000);assert.equal(r.grossBalance,70000);assert.equal(r.formulaDifferencePaisa,5000);
assert.throws(()=>expenditureReview({...expense,month:'2083-04'}));
assert.throws(()=>expenditureReview({...expense,lines:[line,line]}));
assert.throws(()=>expenditureReview({...expense,lines:[{...line,advancePaisa:30001}]}));
assert.ok(expenditureWorkbook(expense).blob.size>0);
const dom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080'}),w=dom.window,root=w.document.querySelector('main');let n=0;w.URL.createObjectURL=()=> 'blob:test-'+(++n);w.URL.revokeObjectURL=()=>{};
try{
 const ui=mountFeeExpenditure(root,{scope}),forms=[...root.querySelectorAll('form')],links=[...root.querySelectorAll('a')];
 const fill=(i,v)=>{for(const [k,x] of Object.entries(v))forms[i].elements.namedItem(k).value=String(x);forms[i].dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));};
 fill(0,{className:fee.className,permissionReference:fee.permissionReference,...student});
 const {amountPaisa,...rest}=receipt;fill(1,{...rest,amountRs:'50'});
 fill(2,{month:expense.month,subheading:expense.subheading,subheadingName:expense.subheadingName,code:line.code,name:line.name,evidenceReference:line.evidenceReference,approvedRs:'1000',releaseRs:'500',previousRs:'100',currentRs:'200',advanceRs:'50'});
 assert.ok(links.every(a=>!a.hidden),root.textContent);
 for(const a of links){a.addEventListener('click',e=>e.preventDefault());a.click();assert.match(a.download,/preview-form-/);}
 assert.equal(n,2);ui.reset();assert.ok(links.every(a=>a.hidden&&!a.hasAttribute('href')));
 console.log('PASS Forms 8 and 14 arithmetic, formula conflict, synthetic receipt and DOM/XLSX controls');
}finally{dom.window.close();}
