import {reconcileBankPreview} from './bank-reconciliation-preview.mjs';
function test(fn){
 let n=0;const ok=x=>{if(!x)throw Error("Assertion "+(n+1));n++};const reject=f=>{let r=false;try{f()}catch{r=true}ok(r)};
 const schoolId="000000000",fiscalYear="2083/84",s={schoolId,fiscalYear};
 const item=(id,kind,amountPaisa)=>({...s,id,kind,amountPaisa,reference:"ref-"+id,bankAccountId:"bank",date:"2083-04-15",description:"नमुना"});
 const items=[item("1","depositInTransit",2000000),item("2","unpresentedCheque",1000000),item("3","bankCreditNotInBook",100000),item("4","bankDebitNotInBook",50000)];
 const base={...s,asOf:"2083-04-30",bankAccount:{schoolId,id:"bank",type:"bank",active:true},bookBalancePaisa:30000000,statementBalancePaisa:29050000,items};
 const p=fn(base);ok(p.adjustedBookPaisa===30050000);ok(p.adjustedStatementPaisa===30050000);ok(p.differencePaisa===0);ok(p.arithmeticallyMatched);ok(p.bookAdjustmentRequired);ok(!p.postingAuthorized&&!p.officialReport);
 ok(fn({...base,statementBalancePaisa:29000000}).differencePaisa===50000);ok(!fn({...base,items:[],statementBalancePaisa:30000000}).bookAdjustmentRequired);
 reject(()=>fn({...base,items:[items[0],items[0]]}));reject(()=>fn({...base,items:[items[0],{...items[1],reference:items[0].reference}]}));reject(()=>fn({...base,items:[{...items[0],schoolId:"000000001"}]}));reject(()=>fn({...base,items:[{...items[0],bankAccountId:"other"}]}));reject(()=>fn({...base,items:[{...items[0],date:"2083-05-01"}]}));reject(()=>fn({...base,items:[{...items[0],amountPaisa:-1}]}));reject(()=>fn({...base,bankAccount:{...base.bankAccount,type:"cash"}}));reject(()=>fn({...base,items:[{...items[0],kind:"unknown"}]}));reject(()=>fn({...base,items:[{...items[0],date:"2083-03-01"}]}));reject(()=>fn({...base,statementBalancePaisa:Number.MAX_SAFE_INTEGER}));return n;
}
console.log('PASS '+test(reconcileBankPreview)+' reconciliation assertions');
