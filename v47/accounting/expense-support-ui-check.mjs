import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountExpenseSupport} from './expense-support-ui.mjs';
const dom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),w=dom.window,root=w.document.querySelector('main');
let created=0,revoked=0;w.URL.createObjectURL=()=> 'blob:test-'+(++created);w.URL.revokeObjectURL=()=>revoked++;
try{
 const scope={schoolId:'000000000',fiscalYear:'2083/84'},ui=mountExpenseSupport(root,{scope,getDepositInput:()=>({accounts:[],parties:[],events:[]})}),forms=[...root.querySelectorAll('form')],links=[...root.querySelectorAll('a')];
 const fill=(i,v)=>{for(const [k,x] of Object.entries(v))forms[i].elements.namedItem(k).value=x;forms[i].dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));};
 assert.equal(forms.length,4);
 fill(0,{number:'T1',date:'2083-04-01',staffCode:'S',staffName:'Synthetic',position:'Teacher',destination:'Office',purpose:'Visit',start:'2083-04-02',end:'2083-04-03',mode:'public',advance:'100',notes:''});assert.equal(links[0].hidden,false);
 fill(1,{submittedDate:'2083-04-04',approvalReference:'A',reportReference:'R',expenseEvidence:'B',perDiemRateReference:'Rate',advance:'100',limit:'1000',budget:'1000',fromPlace:'School',fromDate:'2083-04-02',toPlace:'Office',toDate:'2083-04-03',mode:'Bus',travel:'20',days:'2',rate:'10',miscDescription:'',misc:'0',notes:''});assert.equal(links[1].hidden,false);assert.match(forms[1].textContent,/फिर्ता 60/);
 fill(2,{limit:'1000',kind:'opening',date:'2083-04-01',subject:'Office',description:'Start',reference:'1',purpose:'Sample',amount:'1000'});assert.equal(links[2].hidden,false);
 fill(3,{asOf:'2083-04-01',period:'month',amount:'0',reference:'Sample',reason:''});assert.equal(links[3].hidden,false);
 for(const link of links){link.addEventListener('click',e=>e.preventDefault());link.click();assert.match(link.download,/preview-/);}
 assert.equal(created,4);ui.invalidateDeposit();assert.equal(links[3].hidden,true);ui.reset();assert.ok(links.every(a=>a.hidden));assert.equal(revoked,4);
 console.log('PASS grouped expense and deposit DOM sample forms, exports, invalidation and reset');
}finally{dom.window.close();}
