import {previewAdvances} from './advance-preview.mjs';
function checks(fn){
 let n=0;const ok=x=>{if(!x)throw Error("Assertion "+(n+1));n++},reject=f=>{let r=false;try{f()}catch{r=true}ok(r)};
 const schoolId="000000000",fiscalYear="2083/84",s={schoolId,fiscalYear};
 const accounts=[["adv","पेश्की","advance"],["bank","बैंक","bank"],["cash","नगद","cash"],["exp","सामग्री","expense"]].map(([id,name,type])=>({schoolId,id,name,type,active:true}));
 const parties=["p1","p2"].map(id=>({schoolId,id,name:id,type:"staff",active:true}));
 const issue={...s,id:"i",kind:"issue",partyId:"p1",date:"2083-04-10",description:"सामग्री",reference:"draft-1",advanceAccountId:"adv",expenseAccountId:"exp",cashAccountId:"bank",amountPaisa:5000000};
 const settle={...s,id:"s",kind:"settle",advanceId:"i",partyId:"p1",date:"2083-04-15",description:"फर्छ्योट",reference:"draft-2",advanceAccountId:"adv",expenseAccountId:"exp",cashAccountId:"cash",expensePaisa:3500000,refundPaisa:500000,billReference:"bill-1"};
 const base={...s,asOf:"2083-04-30",accounts,parties,events:[settle,issue]};
 const p=fn(base);ok(p.totals.issuedPaisa===5000000);ok(p.totals.outstandingPaisa===1000000);ok(p.totals.expenseSettledPaisa===3500000);ok(p.totals.refundedPaisa===500000);ok(p.byParty[0].outstandingPaisa===1000000);ok(p.vouchers[0].lines[0].accountId==="adv");ok(p.vouchers[1].lines.length===3);ok(p.vouchers.every(v=>v.totalDebitPaisa===v.totalCreditPaisa));ok(!p.postingAuthorized&&!p.officialReport);
 const full=fn({...base,events:[issue,settle,{...settle,id:"s2",date:"2083-04-16",expensePaisa:0,refundPaisa:1000000}]});ok(full.outstanding.length===0);ok(full.advances[0].status==="settled");ok(full.vouchers[2].lines.length===2);
 reject(()=>fn({...base,events:[issue,issue]}));reject(()=>fn({...base,events:[issue,{...settle,partyId:"p2"}]}));reject(()=>fn({...base,events:[issue,{...settle,expensePaisa:5000001}]}));reject(()=>fn({...base,events:[issue,{...settle,billReference:""}]}));reject(()=>fn({...base,events:[issue,{...settle,schoolId:"000000001"}]}));reject(()=>fn({...base,events:[issue,{...settle,date:"2083-04-09"}]}));reject(()=>fn({...base,events:[issue,{...settle,date:"2083-05-01"}]}));reject(()=>fn({...base,events:[issue,{...settle,expensePaisa:-1}]}));reject(()=>fn({...base,events:[issue,{...settle,cashAccountId:"adv"}]}));reject(()=>fn({...base,events:[{...issue,amountPaisa:0}]}));reject(()=>fn({...base,events:[{...issue,date:"2083-03-30"}]}));reject(()=>fn({...base,events:[settle]}));
 return n;
}
console.log('PASS '+checks(previewAdvances)+' advance assertions');
