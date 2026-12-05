import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountProcurement} from './procurement-ui.mjs';
const dom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),w=dom.window,root=w.document.querySelector('main');
let n=0;w.URL.createObjectURL=()=> 'blob:test-'+(++n);w.URL.revokeObjectURL=()=>{};
try{
 const scope={schoolId:'000000000',fiscalYear:'2083/84'},date='2083-04-01',projection={...scope,asOf:date,previewOnly:true,postingAuthorized:false,register:[{itemId:'desk',name:'Desk',unit:'Each',type:'durable',totalOnHandQty:5}]};
 const ui=mountProcurement(root,{scope,getStock:()=>projection}),f=[...root.querySelectorAll('form')],a=[...root.querySelectorAll('a')];
 const fill=(i,v)=>{for(const [k,x] of Object.entries(v))f[i].elements.namedItem(k).value=x;f[i].dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));};
 fill(0,{id:'R',date,item:'Desk',unit:'Each',quantity:'5',requester:'Synthetic',use:'Class'});
 fill(1,{id:'O',date,requestId:'R',supplier:'Synthetic',quantity:'4',unitPrice:'10',approvalReference:'A',budgetReference:'B'});
 fill(2,{id:'D',date,orderId:'O',quantity:'3',condition:'Good',billReference:'Bill',receiver:'Synthetic'});
 fill(3,{inspectionDate:date,inspector:'Synthetic',assignmentReference:'A',itemId:'desk',physicalQty:'4',condition:'Good',remarks:'One missing'});
 assert.ok(a.every(x=>!x.hidden));for(const x of a){x.addEventListener('click',e=>e.preventDefault());x.click();assert.match(x.download,/preview-/);}assert.equal(n,4);
 ui.invalidateStock();assert.equal(a[3].hidden,true);ui.reset();assert.ok(a.every(x=>x.hidden));console.log('PASS grouped procurement and inspection DOM and Excel controls');
}finally{dom.window.close();}
