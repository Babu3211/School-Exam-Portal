import {previewInventory} from './inventory-preview.mjs';
function test(fn){
 let n=0;const ok=x=>{if(!x)throw Error("Assertion "+(n+1));n++},reject=f=>{let r=false;try{f()}catch{r=true}ok(r)};
 const schoolId="000000000",fiscalYear="2083/84",s={schoolId,fiscalYear};
 const items=[["desk","durable"],["paper","consumable"]].map(([id,type])=>({schoolId,id,type,name:id,unit:"थान",active:true}));
 const custodians=[{schoolId,id:"room",name:"कक्षा",active:true}];
 const ev=(id,itemId,kind,quantity,day,more={})=>({...s,id,itemId,kind,quantity,date:"2083-04-"+day,reference:id,description:"परीक्षण",...more});
 const events=[ev("o","desk","opening",5,"01"),ev("p","desk","purchase",10,"02",{purchasePaisa:5000000}),ev("i","desk","issue",8,"03",{custodianId:"room"}),ev("r","desk","return",2,"04",{custodianId:"room"}),ev("d","desk","dispose",1,"05",{approvalReference:"decision"}),ev("g","paper","donation",20,"02"),ev("c","paper","issue",7,"03")];
 const base={...s,asOf:"2083-04-30",items,custodians,events};
 const p=fn(base),a=p.register[0],b=p.register[1];
 ok(a.warehouseQty===8);ok(a.assignedQty===6);ok(a.totalOnHandQty===14);ok(a.custody[0].quantity===6);ok(a.disposedQty===1);ok(p.purchasePaisa===5000000);ok(b.warehouseQty===13);ok(b.consumedQty===7);ok(b.assignedQty===0);ok(!p.postingAuthorized&&!p.officialReport);
 reject(()=>fn({...base,events:[...events,events[0]]}));reject(()=>fn({...base,events:[...events,ev("x","desk","issue",99,"06",{custodianId:"room"})]}));reject(()=>fn({...base,events:[...events,ev("x","desk","return",7,"06",{custodianId:"room"})]}));reject(()=>fn({...base,events:[...events,ev("x","desk","dispose",1,"06")]}));reject(()=>fn({...base,events:[...events,ev("x","paper","return",1,"06",{custodianId:"room"})]}));reject(()=>fn({...base,events:[{...events[0],schoolId:"000000001"}]}));reject(()=>fn({...base,events:[{...events[0],date:"2083-04-02"}]}));reject(()=>fn({...base,events:[{...events[1],purchasePaisa:0}]}));reject(()=>fn({...base,events:[{...events[0],quantity:1.5}]}));reject(()=>fn({...base,events:[...events,ev("x","desk","purchase",1,"06",{reference:"p",purchasePaisa:1})]}));reject(()=>fn({...base,events:[...events,ev("x","desk","issue",1,"06",{custodianId:"missing"})]}));return n;
}
console.log('PASS '+test(previewInventory)+' stock assertions');
