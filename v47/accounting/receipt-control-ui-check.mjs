import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountReceiptControlReview} from './receipt-control-ui.mjs';
const dom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),w=dom.window,root=w.document.querySelector('main');
let created=0,revoked=0;
w.URL.createObjectURL=()=> 'blob:receipt-'+(++created);w.URL.revokeObjectURL=()=>revoked++;w.confirm=()=>true;
try{
 const ui=mountReceiptControlReview(root,{fiscalYear:'2083/84'}),form=root.querySelector('form'),link=root.querySelector('a');
 const input=(name,value)=>{form.elements.namedItem(name).value=value;};
 const submit=()=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const fill=(kind,from,to)=>{for(const [k,v] of Object.entries({kind,bookId:'A',date:'2083-04-01',from,to,person:'Synthetic holder',reference:'Synthetic evidence'}))input(k,v);submit();};
 assert.equal(link.hidden,true);fill('receive','1','5');assert.match(root.textContent,/प्राप्त 5/);assert.equal(link.hidden,false);
 fill('handover','1','5');fill('used','1','1');fill('spoiled','2','2');assert.equal(root.querySelectorAll('tbody tr').length,4);assert.match(root.textContent,/प्रयोग 1 \| बिग्रिएको 1 \| रद्द 0 \| बाँकी 3/);
 fill('used','1','1');assert.equal(root.querySelectorAll('tbody tr').length,4);assert.match(root.querySelector('[role=status]').textContent,/मिलेन/);
 link.addEventListener('click',e=>e.preventDefault());link.click();assert.equal(created,1);assert.match(link.download,/preview-receipt-control/);
 form.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(revoked,1);assert.equal(link.hasAttribute('href'),false);
 const form4=root.querySelectorAll('a')[1];form4.addEventListener('click',e=>e.preventDefault());form4.click();assert.equal(created,2);assert.match(form4.download,/preview-form4/);ui.reset();assert.equal(revoked,2);assert.equal(form4.hasAttribute('href'),false);assert.equal(form4.hidden,true);assert.equal(root.querySelectorAll('tbody tr').length,0);assert.equal(link.hidden,true);assert.match(root.textContent,/प्राप्त 0/);
 const other=w.document.createElement('div');mountReceiptControlReview(other,{fiscalYear:'2082/83'});assert.equal(other.querySelector('form'),null);
 console.log('PASS receipt-control DOM sample entry, duplicate refusal, Excel URL, reset and fiscal-year isolation');
}finally{dom.window.close();}
