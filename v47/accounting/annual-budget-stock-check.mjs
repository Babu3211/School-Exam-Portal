import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {annualBudgetReview,annualBudgetWorkbook,stockRegisterReview,stockRegisterWorkbook} from './annual-budget-stock-review.mjs';
import {mountAnnualBudget,mountStockRegisters} from './annual-budget-stock-ui.mjs';
import {previewInventory} from './inventory-preview.mjs';
const scope={schoolId:'000000000',fiscalYear:'2083/84'},date='2083-04-01';
const income={kind:'income',code:'11111',name:'Synthetic income',priorPaisa:1000,revisedPaisa:2000,approvedPaisa:3000,remarks:''};
const expense={kind:'expense',code:'21111',name:'Synthetic expense',priorPaisa:1000,revisedPaisa:1000,approvedPaisa:2500,remarks:''};
const input={...scope,lines:[income,expense]};
const b=annualBudgetReview(input);assert.equal(b.headers.length,11);assert.equal(b.rows[0][0],'11111');assert.equal(b.rows[0][5],'21111');assert.equal(b.surplusPaisa,500);assert.equal(b.exportReady,true);assert.ok(annualBudgetWorkbook(input).blob.size>0);
assert.throws(()=>annualBudgetReview({...scope,lines:[income,income]}));
assert.throws(()=>annualBudgetWorkbook({...scope,lines:[income,{...expense,approvedPaisa:4000}]}));
assert.throws(()=>annualBudgetWorkbook({...scope,lines:[income]}));
assert.throws(()=>annualBudgetReview({...scope,lines:[{...income,approvedPaisa:-1}]}));
const items=[{id:'desk',name:'Desk',unit:'each',type:'durable',schoolId:scope.schoolId,active:true},{id:'paper',name:'Paper',unit:'each',type:'consumable',schoolId:scope.schoolId,active:true}];
const custodian={id:'room',name:'Synthetic room',schoolId:scope.schoolId,active:true};
const event=(id,itemId,kind,quantity,extra={})=>({...scope,id,date,itemId,kind,quantity,reference:id,description:'Synthetic',...extra});
let projection=previewInventory({...scope,asOf:date,items,custodians:[custodian],events:[event('a','desk','opening',5),event('b','paper','opening',10),event('c','desk','issue',2,{custodianId:'room'}),event('d','paper','issue',3),event('e','desk','return',1,{custodianId:'room'})]});
const stock=form=>({...scope,projection,form});
const s=stockRegisterReview(stock(36));assert.equal(s.rows[0][10],5);assert.equal(s.rows[1][10],7);assert.equal(s.rows[0][11],'');assert.equal(s.yearClosed,false);
assert.equal(stockRegisterReview(stock(32)).rows.length,3);assert.equal(stockRegisterReview(stock(33)).rows.length,2);
assert.throws(()=>stockRegisterReview({...stock(36),schoolId:'111111111'}));
assert.throws(()=>stockRegisterReview({...stock(36),projection:{...projection,register:[{...projection.register[0],totalOnHandQty:9}]}}));
for(const form of [32,33,36])assert.ok(stockRegisterWorkbook(stock(form)).blob.size>0);
const dom=new JSDOM('<main id="budget"></main><main id="stock"></main>',{url:'http://127.0.0.1:8080'}),w=dom.window,d=w.document;let n=0;w.URL.createObjectURL=()=> 'blob:test-'+(++n);w.URL.revokeObjectURL=()=>{};
try{
 const br=d.querySelector('#budget'),sr=d.querySelector('#stock'),bu=mountAnnualBudget(br,{scope}),su=mountStockRegisters(sr,{scope,getStock:()=>projection});
 const f=br.querySelector('form'),ba=br.querySelector('a'),sa=sr.querySelector('a');
 const fill=(l)=>{for(const k of ['kind','code','name','remarks'])f.elements.namedItem(k).value=l[k];for(const k of ['prior','revised','approved'])f.elements.namedItem(k).value=String(l[k+'Paisa']/100);f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));};
 fill(income);assert.equal(ba.hidden,true);fill(expense);assert.equal(ba.hidden,false,br.textContent);
 const picker=f.elements.namedItem('edit');picker.value='expense:21111';picker.dispatchEvent(new w.Event('change',{bubbles:true}));fill({...expense,approvedPaisa:4000});assert.equal(ba.hidden,true);
 picker.value='expense:21111';picker.dispatchEvent(new w.Event('change',{bubbles:true}));fill(expense);assert.equal(ba.hidden,false);
 sr.querySelector('button').click();assert.equal(sa.hidden,false,sr.textContent);
 for(const a of [ba,sa]){a.addEventListener('click',e=>e.preventDefault());a.click();assert.match(a.download,/preview-form-/);}
 su.invalidateStock();assert.equal(sa.hidden,true);bu.reset();assert.equal(ba.hidden,true);assert.equal(n,2);
 console.log('PASS Form 1 eleven columns, deficit and duplicate controls, stock register reconciliation, DOM and XLSX');
}finally{dom.window.close();}
